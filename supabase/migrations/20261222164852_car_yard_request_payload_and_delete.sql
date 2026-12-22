grant delete on public.parts_requests to authenticated;
drop policy if exists "admins delete requests" on public.parts_requests;
create policy "admins delete requests" on public.parts_requests
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
