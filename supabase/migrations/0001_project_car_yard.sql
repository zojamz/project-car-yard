-- Project Car Yard — initial schema (Supabase mode)
-- The bundled Node server (server.js) runs the same domain against a local
-- JSON store when Supabase env vars are absent; this migration mirrors that
-- shape for hosted deployments. See PROVIDER_SETUP.md.
-- Secrets never belong in client code: the publishable key is safe to expose,
-- service-role/admin checks happen server-side via public.admin_users.

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.requests (
  id text primary key,
  type text not null check (type in ('car-purchase', 'parts-order', 'quote', 'inquiry', 'vin-upload')),
  status text not null default 'New' check (status in ('New', 'Reviewed', 'Approved', 'In Workshop', 'Dispatched', 'Completed', 'Cancelled')),
  customer_name text not null,
  phone text not null,
  email text default '',
  notes text default '',
  vin text default '',
  attachment_path text default '',
  total numeric not null default 0,
  vehicle jsonb,
  customization jsonb,
  items jsonb not null default '[]'::jsonb,
  admin_notes text default '',
  created_at timestamptz not null default now()
);

create table if not exists public.shortlists (
  guest_id text primary key,
  user_id uuid references auth.users (id) on delete cascade,
  items jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.yard_state (
  id int primary key default 1 check (id = 1),
  revision int not null default 1,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.yard_state (id) values (1) on conflict (id) do nothing;

create table if not exists public.notifications (
  id text primary key,
  request_id text references public.requests (id) on delete cascade,
  type text,
  customer_name text,
  phone text,
  channel text,
  delivered boolean not null default false,
  status int,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.requests enable row level security;
alter table public.shortlists enable row level security;
alter table public.yard_state enable row level security;
alter table public.notifications enable row level security;

-- Guests may create requests and manage only their own shortlist row.
create policy "guests create requests" on public.requests
  for insert with check (true);
create policy "owners read own shortlist" on public.shortlists
  for select using (user_id = auth.uid() or guest_id = (auth.jwt() ->> 'guest_id'));
create policy "owners write own shortlist" on public.shortlists
  for insert with check (user_id = auth.uid() or guest_id = (auth.jwt() ->> 'guest_id'));
create policy "owners update own shortlist" on public.shortlists
  for update using (user_id = auth.uid() or guest_id = (auth.jwt() ->> 'guest_id'));

-- Admins (rows in public.admin_users) get full console access. The Node
-- server performs the same check on every /api/admin/* call.
create policy "admins manage requests" on public.requests
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "admins manage yard state" on public.yard_state
  for all using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()))
  with check (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));
create policy "admins read notifications" on public.notifications
  for select using (exists (select 1 from public.admin_users a where a.user_id = auth.uid()));

-- Private logbook bucket: create in the Supabase dashboard/storage API:
--   insert into storage.buckets (id, name, public) values ('logbook-uploads', 'logbook-uploads', false);
-- Limit 10 MB, PDF/JPEG/PNG/WebP only; admins receive 5-minute signed URLs.
