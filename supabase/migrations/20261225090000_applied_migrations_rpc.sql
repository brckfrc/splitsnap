-- Lets the release workflow see which migrations production has, over the public API.
--
-- Production runs on the developer's own server since 2026-12-24, so the CLI cannot ask the
-- hosted platform any more, and CI should not hold a database or SSH credential just for this.
-- What it returns is not a secret: the versions are the file names in this public repository.
--
-- Why anon, like public.warmup(): CI only has the publishable key. No parameters, read-only,
-- SECURITY DEFINER with an empty search_path, one small table.
-- supabase/tests/role_grants_test.sql pins anon's function set.

create or replace function public.applied_migrations()
returns setof text
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  return query select m.version::text from supabase_migrations.schema_migrations m order by m.version;
end;
$$;

revoke execute on function public.applied_migrations() from public;
grant execute on function public.applied_migrations() to anon;

comment on function public.applied_migrations() is
  'Versions of the applied migrations, for the release workflow (.github/workflows/release.yml).';
