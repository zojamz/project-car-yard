alter table public.parts_requests
  add column if not exists payload jsonb;
alter table public.parts_requests
  add column if not exists request_id text;

create index if not exists parts_requests_payload_gin_idx
  on public.parts_requests using gin (payload);
create unique index if not exists parts_requests_request_id_uidx
  on public.parts_requests (request_id);
grant delete on public.parts_requests to authenticated;
drop policy if exists "admins delete requests" on public.parts_requests;
create policy "admins delete requests" on public.parts_requests
  for delete to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
