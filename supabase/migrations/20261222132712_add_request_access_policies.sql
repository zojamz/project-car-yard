create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admin_users enable row level security;
grant select on public.admin_users to authenticated;
drop policy if exists "admins see own access row" on public.admin_users;
create policy "admins see own access row" on public.admin_users
  for select to authenticated using (user_id = (select auth.uid()));

alter table public.parts_requests enable row level security;
grant insert on public.parts_requests to anon, authenticated;
grant select, update, delete on public.parts_requests to authenticated;
drop policy if exists "public submits demo requests" on public.parts_requests;
create policy "public submits demo requests" on public.parts_requests
  for insert to anon, authenticated with check (demo = true and status = 'New');
drop policy if exists "admins view requests" on public.parts_requests;
create policy "admins view requests" on public.parts_requests
  for select to authenticated using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
drop policy if exists "admins update requests" on public.parts_requests;
create policy "admins update requests" on public.parts_requests
  for update to authenticated
  using (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admin_users a where a.user_id = (select auth.uid())));
