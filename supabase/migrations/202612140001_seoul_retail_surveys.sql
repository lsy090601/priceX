-- Public survey rounds only. A failed import cannot replace part of a published round.
create table public.seoul_retail_surveys (
  through date primary key,
  stores jsonb not null check (jsonb_typeof(stores) = 'array'),
  products jsonb not null check (jsonb_typeof(products) = 'object')
);
alter table public.seoul_retail_surveys enable row level security;
revoke all on public.seoul_retail_surveys from anon, authenticated;
grant select on public.seoul_retail_surveys to anon, authenticated;
grant select, insert, update on public.seoul_retail_surveys to service_role;
create policy seoul_public_read on public.seoul_retail_surveys
  for select to anon, authenticated using (true);
