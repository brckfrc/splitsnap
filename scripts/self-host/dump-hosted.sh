#!/usr/bin/env bash
# Dumps the hosted Supabase project (read-only) into a new private folder outside the repo.
#   scripts/self-host/dump-hosted.sh <project-ref> <new-folder>
# The output holds password hashes and refresh tokens: never commit or share it.
set -euo pipefail
umask 077
ref="${1:?project ref}"; out="${2:?new folder}"
[ ! -e "$out" ] || { echo "$out already exists, choose a new folder" >&2; exit 1; }
mkdir -p "$out/logs"; out="$(cd "$out" && pwd)"
cd "$(dirname "$0")/../.."

dump() { # name, then dump flags; retries, the CLI sometimes loses its login for a moment
  local name="$1"; shift
  for try in 1 2 3; do
    if supabase db dump --remote="$ref" "$@" -f "$out/$name.sql" >"$out/logs/$name.log" 2>&1 </dev/null \
       && [ -s "$out/$name.sql" ]; then
      echo "ok  $name ($(wc -c <"$out/$name.sql" | tr -d ' ') bytes)"; return
    fi
    sleep 3
  done
  echo "FAILED $name, see $out/logs/$name.log" >&2; exit 1
}
dump roles --role-only
dump schema
dump data --data-only --use-copy
dump history-schema --schema supabase_migrations
dump history-data --data-only --use-copy --schema supabase_migrations
# `db dump` leaves some of our objects out: a trigger on auth.users, the storage policies, event triggers.
dump managed --schema auth,storage
{
  grep -E '^CREATE OR REPLACE TRIGGER "on_auth_user_created"' "$out/managed.sql"
  grep -E '^CREATE POLICY "[a-z_]+" ON "storage"\."objects"' "$out/managed.sql"
  supabase db query --remote="$ref" --read-only -o json "
    select format('create event trigger %I on %s%s execute function %s;', evtname, evtevent,
                  coalesce(' when tag in (' || (select string_agg(quote_literal(t), ', ') from unnest(evttags) t) || ')', ''),
                  'public.' || quote_ident(p.proname) || '()') as line
    from pg_event_trigger e join pg_proc p on p.oid = e.evtfoid
    where p.pronamespace = 'public'::regnamespace" 2>/dev/null </dev/null \
    | python3 -I -c 'import json,sys; s=sys.stdin.read(); [print(r["line"]) for r in json.JSONDecoder().raw_decode(s[s.index("{"):])[0]["rows"]]'
} >"$out/custom.sql"
[ "$(grep -c . "$out/custom.sql")" -eq 4 ] || { echo "FAILED custom: expected 1 trigger, 2 policies, 1 event trigger" >&2; exit 1; }

mkdir "$out/receipts"
supabase storage cp -r -j 4 ss:///receipts "$out/receipts" --remote="$ref" --experimental >"$out/logs/receipts.log" 2>&1 </dev/null
echo "ok  receipts ($(find "$out/receipts" -type f | wc -l | tr -d ' ') files)"
