#!/usr/bin/env bash
# Loads a dump-hosted.sh folder into the self-hosted stack. REPLACES all app data there.
#   SPLITSNAP_SSH=<ssh host> scripts/self-host/restore.sh <dump-folder>
# Everything in the database happens in one transaction: it either all lands or nothing changes.
set -euo pipefail
host="${SPLITSNAP_SSH:?ssh host of the self-hosted server}"; in="$(cd "${1:?dump folder}" && pwd)"
for f in roles schema data history-schema history-data custom; do [ -s "$in/$f.sql" ] || { echo "missing $f.sql" >&2; exit 1; }; done

{
  cat <<'SQL'
set client_min_messages = warning;
set session_replication_role = replica;
drop schema if exists supabase_migrations cascade;
drop schema if exists public cascade;
create schema public authorization pg_database_owner;
grant usage on schema public to postgres, anon, authenticated, service_role;
-- Start from empty default privileges; the dump sets the ones production has.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, service_role;
drop trigger if exists on_auth_user_created on auth.users;
do $$ declare r record; begin
  for r in select format('%I.%I', schemaname, tablename) t from pg_tables
           where (schemaname = 'auth' and tablename <> 'schema_migrations')
              or (schemaname = 'storage' and tablename <> 'migrations') loop
    execute 'truncate ' || r.t || ' cascade';
  end loop;
  for r in select policyname from pg_policies where schemaname = 'storage' and tablename = 'objects' loop
    execute format('drop policy %I on storage.objects', r.policyname);
  end loop;
end $$;
SQL
  # RESET ALL would end replica mode; \restrict is psql-only noise.
  for f in roles schema history-schema data history-data; do
    echo 'set session_replication_role = replica;'
    grep -vE '^(RESET ALL;|\\(un)?restrict )' "$in/$f.sql"; echo
  done
  echo 'set search_path = public, extensions;'
  # The event trigger's function belongs to postgres, so postgres has to create the trigger too.
  grep -v '^create event trigger' "$in/custom.sql"
  echo 'set role postgres;'; grep '^create event trigger' "$in/custom.sql"; echo 'reset role;'
  echo "notify pgrst, 'reload schema';"
} | ssh "$host" "docker exec -i supabase-db psql -U supabase_admin -d postgres -q -v ON_ERROR_STOP=1 --single-transaction -o /dev/null"
echo "ok  database"

# Receipts go through the Storage API, which writes its own file layout and metadata.
# The upload replaces the rows' owner and dates, so they are put back from the dump afterwards.
tmp="$(ssh "$host" 'mktemp -d /tmp/splitsnap-receipts.XXXXXX')"
case "$tmp" in /tmp/splitsnap-receipts.*) ;; *) echo "no temp folder on the server" >&2; exit 1 ;; esac
rsync -a "$in/receipts/" "$host:$tmp/"
ssh "$host" "WORK='$tmp' bash -s" <<'SH'
set -euo pipefail
trap 'rm -r "${WORK:?}"' EXIT
sql() { docker exec -i supabase-db psql -U supabase_admin -d postgres -qAt -v ON_ERROR_STOP=1 "$@"; }
sql -c 'create schema if not exists restore_tmp; drop table if exists restore_tmp.objects; create table restore_tmp.objects as select * from storage.objects;' </dev/null
key="$(sed -n 's/^SERVICE_ROLE_KEY=//p' /srv/apps/infra/supabase/.env)"; n=0
hdr() { printf 'Authorization: Bearer %s\napikey: %s\n' "$key" "$key"; }
cd "$WORK/receipts"
while IFS= read -r -d '' f; do
  p="${f#./}"; url="http://127.0.0.1:8000/storage/v1/object/receipts/$p"
  mime="$(sql -c "select coalesce(metadata->>'mimetype', 'image/jpeg') from restore_tmp.objects where bucket_id = 'receipts' and name = '${p//\'/\'\'}'" </dev/null)"
  code="$(curl -sS -o /dev/null -w '%{http_code}' -X POST -H @<(hdr) -H 'x-upsert: true' -H "Content-Type: ${mime:-image/jpeg}" --data-binary @"$f" "$url" </dev/null)"
  [ "$code" = 200 ] || { echo "upload failed ($code): $p" >&2; exit 1; }
  got="$(curl -sS -H @<(hdr) "$url" </dev/null | sha256sum | cut -d' ' -f1)"
  [ "$got" = "$(sha256sum "$f" | cut -d' ' -f1)" ] || { echo "content differs: $p" >&2; exit 1; }
  n=$((n + 1))
done < <(find . -type f -print0)
sql -c "set session_replication_role = replica; update storage.objects o set owner = k.owner, owner_id = k.owner_id, created_at = k.created_at, updated_at = k.updated_at from restore_tmp.objects k where k.id = o.id; drop schema restore_tmp cascade;" </dev/null 2>/dev/null
echo "ok  receipts ($n uploaded and read back)"
SH
