#!/usr/bin/env bash
# Applies pending migrations to production, the self-hosted database, through an SSH tunnel.
#   SPLITSNAP_SSH=<ssh host> scripts/self-host/migrate.sh          # only shows what is pending
#   SPLITSNAP_SSH=<ssh host> scripts/self-host/migrate.sh --push   # applies it, needs the developer's go-ahead
# --push first takes a fresh backup on the server, then asks for a typed confirmation.
set -euo pipefail
host="${SPLITSNAP_SSH:?ssh host of the self-hosted server}"; mode="${1:-}"
case "$mode" in ''|--push) ;; *) echo "usage: migrate.sh [--push]" >&2; exit 2 ;; esac
cd "$(dirname "$0")/../.."
port="${SPLITSNAP_DB_PORT:-15432}"

ssh -f -N -o ExitOnForwardFailure=yes -o ControlMaster=yes -o ControlPath="/tmp/splitsnap-db-$$" -L "127.0.0.1:$port:127.0.0.1:5432" "$host"
trap 'ssh -O exit -o ControlPath="/tmp/splitsnap-db-$$" "$host" 2>/dev/null || true' EXIT
pw="$(ssh "$host" "sed -n 's/^POSTGRES_PASSWORD=//p' /srv/apps/infra/supabase/.env")"
[ -n "$pw" ] || { echo "no database password on the server" >&2; exit 1; }
url="postgresql://postgres:$pw@127.0.0.1:$port/postgres"
hide() { sed "s/$pw/***/g"; }

supabase migration list --remote="$url" 2>&1 | hide
[ "$mode" = --push ] || { echo "Nothing was changed. Apply with --push."; exit 0; }

supabase db push --remote="$url" --dry-run 2>&1 | hide
read -rp "Apply these to PRODUCTION? Type 'production' to continue: " answer
[ "$answer" = production ] || { echo "stopped, nothing was changed"; exit 1; }
ssh "$host" 'sudo /usr/local/sbin/contabo-pre-backup.sh' | grep -E 'supabase |SONUC'
supabase db push --remote="$url" --yes 2>&1 | hide
supabase migration list --remote="$url" 2>&1 | hide
