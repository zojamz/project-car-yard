alter table public.parts_requests add column if not exists request_id text;
create unique index if not exists parts_requests_request_id_uidx on public.parts_requests (request_id);
