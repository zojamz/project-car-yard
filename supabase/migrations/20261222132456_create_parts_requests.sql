create table if not exists public.parts_requests (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  name text not null check (char_length(name) between 1 and 100),
  contact text not null check (char_length(contact) between 1 and 160),
  vehicle text not null check (char_length(vehicle) between 1 and 160),
  vin text check (vin is null or char_length(vin) <= 32),
  part text not null check (char_length(part) between 1 and 180),
  notes text check (notes is null or char_length(notes) <= 1200),
  status text not null default 'New' check (status in ('New','Reviewed','Approved','In Workshop','Dispatched','Completed')),
  demo boolean not null default true check (demo),
  created_at timestamptz not null default now()
);
create index if not exists parts_requests_created_at_idx on public.parts_requests (created_at desc);
