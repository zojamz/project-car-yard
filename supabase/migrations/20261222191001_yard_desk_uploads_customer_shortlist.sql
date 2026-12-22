alter table public.parts_requests
  drop constraint if exists parts_requests_status_check;
alter table public.parts_requests
  add constraint parts_requests_status_check
  check (status in ('New', 'Reviewed', 'Approved', 'In Workshop', 'Dispatched', 'Completed', 'Cancelled'));

create table if not exists public.yard_desk_state (
  state_key text primary key check (state_key = 'primary'),
  payload jsonb not null default '{}'::jsonb check (jsonb_typeof(payload) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.yard_desk_state enable row level security;
revoke all privileges on public.yard_desk_state from anon;
grant select, insert, update, delete on public.yard_desk_state to authenticated;
drop policy if exists "admins manage yard desk state" on public.yard_desk_state;
create policy "admins manage yard desk state" on public.yard_desk_state
  for all to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
insert into public.yard_desk_state (state_key, payload) values ('primary', '{}'::jsonb)
on conflict (state_key) do nothing;

create table if not exists public.customer_shortlists (
  user_id uuid primary key references auth.users(id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array' and jsonb_array_length(items) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.customer_shortlists enable row level security;
revoke all privileges on public.customer_shortlists from anon;
grant select, insert, update, delete on public.customer_shortlists to authenticated;
drop policy if exists "customers manage own shortlist" on public.customer_shortlists;
create policy "customers manage own shortlist" on public.customer_shortlists
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logbook-uploads', 'logbook-uploads', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "public upload request attachments" on storage.objects;
create policy "public upload request attachments" on storage.objects for insert to anon
with check (bucket_id = 'logbook-uploads' and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|jpeg|png|webp)$');
drop policy if exists "admins read request attachments" on storage.objects;
create policy "admins read request attachments" on storage.objects for select to authenticated
using (bucket_id = 'logbook-uploads' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
drop policy if exists "admins delete request attachments" on storage.objects;
create policy "admins delete request attachments" on storage.objects for delete to authenticated
using (bucket_id = 'logbook-uploads' and exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
