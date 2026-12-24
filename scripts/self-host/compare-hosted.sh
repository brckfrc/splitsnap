#!/usr/bin/env bash
# Compares hosted and self-hosted: rows, money totals, policies, grants, functions, triggers, live sync tables.
#   SPLITSNAP_SSH=<ssh host> scripts/self-host/compare-hosted.sh <project-ref> [--data]
# --data compares rows and totals only (after freeze-hosted.sql the grants differ on purpose).
set -euo pipefail
host="${SPLITSNAP_SSH:?ssh host of the self-hosted server}"; ref="${1:?project ref}"
cd "$(dirname "$0")/../.."
q=scripts/self-host/counts.sql
hosted="$(supabase db query --remote="$ref" --read-only -o json -f "$q" 2>/dev/null </dev/null \
  | python3 -I -c 'import json,sys; s=sys.stdin.read(); print("\n".join(r["line"] for r in json.JSONDecoder().raw_decode(s[s.index("{"):])[0]["rows"]))' | LC_ALL=C sort)"
self="$(ssh "$host" 'docker exec -i supabase-db psql -U supabase_admin -d postgres -qAt' <"$q" | LC_ALL=C sort)"
if [ "${2:-}" = --data ]; then hosted="$(grep -E '^(rows|sum) ' <<<"$hosted")"; self="$(grep -E '^(rows|sum) ' <<<"$self")"; fi
[ -n "$hosted" ] && [ -n "$self" ] || { echo "FAILED: one side returned nothing" >&2; exit 1; }
if diff <(echo "$hosted") <(echo "$self"); then echo "SAME: $(echo "$hosted" | wc -l | tr -d ' ') lines"
else echo "DIFFERENT (< hosted, > self-hosted)" >&2; exit 1; fi
