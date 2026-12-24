-- Makes the old hosted project read-only for app users: old app versions still show their
-- data, but nothing new can be written there. Undo with unfreeze-hosted.sql.
-- Run AFTER dumping the schema (the dump would carry these revokes) and BEFORE the final data dump.
begin;

-- Table writes. This also removes the column-level update grants.
revoke insert, update, delete, truncate on all tables in schema public from anon, authenticated;

-- RPCs that write are SECURITY DEFINER, so the table grants above do not stop them.
revoke execute on function
  public.create_expense_with_shares(uuid, text, text, numeric, date, uuid, text, text, jsonb, text, jsonb, jsonb),
  public.update_expense_with_shares(uuid, uuid, text, text, numeric, date, text, text, jsonb, text, jsonb, jsonb),
  public.join_group_by_invite(text),
  public.send_friend_request_by_code(text),
  public.consume_ai_quota()
from public, anon, authenticated;

-- delete-account writes the profile first, as service_role: without this it would
-- clean only the old copy and still report success.
revoke update on public.profiles from service_role;

-- No new receipts.
drop policy if exists receipts_insert on storage.objects;

-- No new accounts (password, Apple or Google).
create or replace function public.reject_signup_after_move() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'This project moved. Update the app to sign up.';
end $$;
revoke all on function public.reject_signup_after_move() from public, anon, authenticated;
create or replace trigger reject_signup_after_move before insert on auth.users
  for each row execute function public.reject_signup_after_move();

commit;
