alter table public.parts_requests add column if not exists payload jsonb;
create index if not exists parts_requests_payload_gin_idx on public.parts_requests using gin (payload);
