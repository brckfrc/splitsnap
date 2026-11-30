-- Sprint #6, last item: other users' email addresses are no longer readable.
--
-- `profiles` RLS lets a user read the profiles of people they share a group or
-- a friendship with, and the table-wide SELECT grant meant that included their
-- `email`. The client stopped asking for it in 1.2.1 (Build 17); only 1.2.0
-- (Build 13) still selected it, and its traffic was checked before this ran.
-- A user's own address comes from Supabase Auth (session.user.email), not from
-- this column, and the Edge Functions use service_role, which is not touched.
--
-- Table SELECT is replaced by SELECT on every column except `email`. A query
-- that names `email` (or `select *`) now fails with "permission denied".
-- A column added to `profiles` later is not readable until it is granted here
-- too; role_grants_test.sql pins the list so that is a deliberate choice.
-- INSERT and UPDATE stay as they were.

revoke select on public.profiles from authenticated;
grant select (id, display_name, user_invite_code, avatar_url, created_at, updated_at)
  on public.profiles to authenticated;
