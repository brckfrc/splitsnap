#!/usr/bin/env bash
# Copies the Edge Functions and mail templates of this checkout to the self-hosted server.
#   SPLITSNAP_SSH=<ssh host> scripts/self-host/deploy-backend.sh
# Secrets are not touched; a local .env is not copied. Auth caches mail templates, so it is restarted after a template change.
set -euo pipefail
host="${SPLITSNAP_SSH:?ssh host of the self-hosted server}"
cd "$(dirname "$0")/../.."
[ -z "$(git status --porcelain supabase/functions supabase/templates)" ] || { echo "uncommitted changes in supabase/, commit first" >&2; exit 1; }
rsync -a --delete --exclude=.env supabase/functions supabase/templates "$host:/srv/apps/splitsnap-backend/"
ssh "$host" 'cd /srv/apps/infra/supabase && docker compose restart functions auth >/dev/null 2>&1; docker compose ps --format "{{.Service}} {{.Status}}" functions auth'
