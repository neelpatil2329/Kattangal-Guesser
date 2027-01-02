begin;
create table if not exists public.kg_objects (
  path text primary key,
  version uuid not null,
  payload text not null,
  updated_at timestamptz not null default now()
);
alter table public.kg_objects enable row level security;
revoke all on public.kg_objects from public, anon, authenticated;
grant select, insert, update, delete on public.kg_objects to service_role;
commit;
