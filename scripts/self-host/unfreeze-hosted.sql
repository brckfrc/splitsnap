-- Undoes freeze-hosted.sql (rollback of the move). Same grants as the migrations set.
begin;
drop trigger if exists reject_signup_after_move on auth.users;
drop function if exists public.reject_signup_after_move();

create policy receipts_insert on storage.objects for insert to authenticated
  with check (((bucket_id = 'receipts'::text) AND public.is_group_member((split_part(name, '/'::text, 1))::uuid)));

grant update on public.profiles to service_role;

grant execute on function
  public.create_expense_with_shares(uuid, text, text, numeric, date, uuid, text, text, jsonb, text, jsonb, jsonb),
  public.update_expense_with_shares(uuid, uuid, text, text, numeric, date, text, text, jsonb, text, jsonb, jsonb),
  public.join_group_by_invite(text),
  public.send_friend_request_by_code(text),
  public.consume_ai_quota()
to authenticated;

grant update (deleted_at) on public.expenses to authenticated;
grant update, delete on public.friend_requests to authenticated;
grant update on public.group_members to authenticated;
grant insert, update on public.groups to authenticated;
grant insert, update on public.profiles to authenticated;
grant insert on public.settlements to authenticated;
grant update (deleted_at) on public.settlements to authenticated;
commit;
