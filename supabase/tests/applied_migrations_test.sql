-- The release workflow's view of the migration history (20261225090000_applied_migrations_rpc.sql).
--
-- Run against a local stack (supabase start): `npm run test:db`.

\set ON_ERROR_STOP on
\set QUIET on
\pset pager off

begin;

create or replace function pg_temp.check_true(_label text, _cond boolean)
returns void language plpgsql as $$
begin
  if _cond then raise notice 'PASS  %', _label;
  else raise notice 'FAIL  %', _label;
  end if;
end;
$$;

\set QUIET off
\echo ''
\echo '--- applied_migrations ----------------------------------------------------'

select pg_temp.check_true(
  'applied_migrations is SECURITY DEFINER with an empty search_path',
  exists (select 1 from pg_proc p
          where p.oid = 'public.applied_migrations()'::regprocedure
            and p.prosecdef
            and p.proconfig @> array['search_path=""']));

select pg_temp.check_true(
  'authenticated cannot execute applied_migrations (only the workflow needs it)',
  not has_function_privilege('authenticated', 'public.applied_migrations()', 'execute'));

create temp table expected_history as
  select version::text as version from supabase_migrations.schema_migrations;
grant select on expected_history to anon;

set local role anon;

select pg_temp.check_true(
  'anon gets the full migration history',
  (select count(*) > 0 from expected_history)
  and not exists (
    (select version from expected_history except select * from public.applied_migrations())
    union all
    (select * from public.applied_migrations() except select version from expected_history)));

do $$
begin
  perform 1 from supabase_migrations.schema_migrations limit 1;
  raise notice 'FAIL  anon cannot read the history table directly';
exception when insufficient_privilege then
  raise notice 'PASS  anon cannot read the history table directly';
end;
$$;

rollback;
