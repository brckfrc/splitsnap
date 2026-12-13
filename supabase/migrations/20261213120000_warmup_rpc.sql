-- Keep-warm probe for the production instance (docs/PERF-INVESTIGATION.md).
--
-- The free Nano instance keeps ~270 MB of its ~0.4 GB in swap, and the first
-- app request after an idle stretch has waited 12–317 s. An external monitor
-- (Uptime Kuma on Katerina) calls this every two minutes so the request path
-- the app uses (gateway → PostgREST → pooled Postgres backend → the app tables'
-- pages) stays in memory. It is also the experiment: if the first-use stalls
-- stop while swap stays the same, the stalls were swap-in.
--
-- Why anon: the monitor can only send a fixed header, and an authenticated JWT
-- expires within the hour; the service_role key on a monitoring host would
-- bypass RLS for everything. The anon (publishable) key already ships inside
-- the app. So this is the one function anon may execute, deliberately:
--   * no parameters, returns nothing, reads no row into the result;
--   * every read is LIMITed, so the cost has a fixed upper bound whatever the
--     tables grow to (and anon's own statement_timeout caps it anyway);
--   * SECURITY DEFINER with an empty search_path, so it reads the tables
--     without granting anon anything on them.
-- supabase/tests/role_grants_test.sql pins anon's function set to exactly this.

create or replace function public.warmup()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  -- Heap pages of the tables every startup reads, bounded.
  perform count(*) from (select 1 from public.groups limit 200) s;
  perform count(*) from (select 1 from public.group_members limit 500) s;
  perform count(*) from (select 1 from public.expenses limit 1000) s;
  perform count(*) from (select 1 from public.expense_shares limit 2000) s;
  perform count(*) from (select 1 from public.expense_payers limit 2000) s;
  perform count(*) from (select 1 from public.settlements limit 500) s;
  perform count(*) from (select 1 from public.profiles limit 500) s;
  -- The indexes the app's filters use (group_id, expense_id, user_id): one
  -- lookup each walks the index from its root. The nil uuid matches no row.
  perform 1 from public.expenses
    where group_id = '00000000-0000-0000-0000-000000000000' and deleted_at is null limit 1;
  perform 1 from public.expense_shares
    where expense_id = '00000000-0000-0000-0000-000000000000' limit 1;
  perform 1 from public.expense_payers
    where expense_id = '00000000-0000-0000-0000-000000000000' limit 1;
  perform 1 from public.group_members
    where user_id = '00000000-0000-0000-0000-000000000000' limit 1;
  perform 1 from public.settlements
    where group_id = '00000000-0000-0000-0000-000000000000' and deleted_at is null limit 1;
end;
$$;

revoke execute on function public.warmup() from public;
grant execute on function public.warmup() to anon;

comment on function public.warmup() is
  'Keep-warm probe called by an external monitor with the anon key. Reads bounded, returns nothing. See docs/PERF-INVESTIGATION.md.';
