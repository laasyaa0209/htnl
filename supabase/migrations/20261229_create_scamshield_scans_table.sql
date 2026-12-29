-- ScamShield AI: Threat scan history & telemetry table
create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  client_key text not null check (char_length(client_key) between 8 and 64),
  mode text not null check (mode in ('message', 'url', 'crypto')),
  snippet_preview text not null check (char_length(snippet_preview) between 1 and 240),
  score smallint not null check (score between 0 and 100),
  state text not null check (state in ('safe', 'warning', 'alert')),
  verdict text not null check (char_length(verdict) <= 120),
  signals jsonb not null default '[]'::jsonb,
  vectors jsonb not null default '{}'::jsonb,
  elapsed_ms real not null default 0 check (elapsed_ms >= 0),
  created_at timestamptz not null default now()
);

create index if not exists scans_user_created_idx
  on public.scans (user_id, created_at desc)
  where user_id is not null;

create index if not exists scans_client_created_idx
  on public.scans (client_key, created_at desc);

alter table public.scans enable row level security;

revoke all on table public.scans from anon, authenticated;
grant insert on table public.scans to anon;
grant select, insert, update, delete on table public.scans to authenticated;
grant select, insert, update, delete on table public.scans to service_role;

create policy "anon_insert_public_scans"
  on public.scans
  for insert
  to anon
  with check (user_id is null);

create policy "auth_select_own_scans"
  on public.scans
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "auth_insert_own_scans"
  on public.scans
  for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "auth_update_own_scans"
  on public.scans
  for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "auth_delete_own_scans"
  on public.scans
  for delete
  to authenticated
  using ((select auth.uid()) = user_id);
