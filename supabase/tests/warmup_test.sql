-- The keep-warm probe (20261213120000_warmup_rpc.sql): anon may call it, it
-- returns nothing, and it gives anon no way into the tables it reads.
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
\echo '--- warmup ----------------------------------------------------------------'

select pg_temp.check_true(
  'warmup takes no arguments and returns void',
  exists (select 1 from pg_proc p
          where p.oid = 'public.warmup()'::regprocedure
            and p.prorettype = 'void'::regtype and p.pronargs = 0));

select pg_temp.check_true(
  'warmup is SECURITY DEFINER with an empty search_path',
  exists (select 1 from pg_proc p
          where p.oid = 'public.warmup()'::regprocedure
            and p.prosecdef
            and p.proconfig @> array['search_path=""']));

select pg_temp.check_true(
  'authenticated cannot execute warmup (only the monitor needs it)',
  not has_function_privilege('authenticated', 'public.warmup()', 'execute'));

-- Called the way PostgREST calls it for the anon key.
set local role anon;

do $$
begin
  perform public.warmup();
  raise notice 'PASS  anon can call warmup';
exception when others then
  raise notice 'FAIL  anon can call warmup (%: %)', sqlstate, sqlerrm;
end;
$$;

do $$
begin
  perform 1 from public.expenses limit 1;
  raise notice 'FAIL  anon still cannot read expenses directly';
exception when insufficient_privilege then
  raise notice 'PASS  anon still cannot read expenses directly';
end;
$$;

reset role;

\echo ''
rollback;
