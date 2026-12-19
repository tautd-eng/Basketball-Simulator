-- Basketball Simulator: saves kept in each player's own account.
-- Run once in Supabase → SQL Editor. Each signed-in player can only see and change their own rows.
create table if not exists public.cloud_saves (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  id         text        not null,
  name       text        not null default 'League',
  label      text        not null default '',
  data       text        not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.cloud_saves enable row level security;

drop policy if exists "own saves" on public.cloud_saves;
create policy "own saves" on public.cloud_saves
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.cloud_saves to authenticated;
