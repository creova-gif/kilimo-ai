-- Tables the app already writes to but no migration created:
--   tasks             (hooks/useTasks.ts, lib/offline.ts)
--   offline_sync_logs (hooks/useSyncEngine.ts)
-- Both are per-user. user_id defaults to the caller so clients never send it,
-- and every policy pins rows to auth.uid().

create table if not exists public.tasks (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title         text not null,
  title_sw      text,
  description   text,
  category      text not null default 'general',
  priority      text not null default 'medium'
    check (priority in ('low', 'medium', 'high', 'critical')),
  status        text not null default 'pending'
    check (status in ('pending', 'in_progress', 'done', 'cancelled')),
  due_date      timestamptz,
  completed_at  timestamptz,
  xp_reward     integer not null default 0 check (xp_reward >= 0),
  farm_block    text,
  coop_id       text,
  synced_offline boolean not null default false,
  assigned_role text check (assigned_role in ('vet', 'mechanic', 'employee')),
  created_at    timestamptz not null default now()
);

create index if not exists tasks_user_due_idx on public.tasks (user_id, due_date);

create table if not exists public.offline_sync_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  sync_id    text not null,
  event_type text not null,
  payload    jsonb,
  created_at timestamptz not null default now()
);

create index if not exists offline_sync_logs_user_idx on public.offline_sync_logs (user_id, created_at desc);

alter table public.tasks enable row level security;
alter table public.offline_sync_logs enable row level security;

drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated using (auth.uid() = user_id);

drop policy if exists "offline_sync_logs_select_own" on public.offline_sync_logs;
create policy "offline_sync_logs_select_own" on public.offline_sync_logs
  for select to authenticated using (auth.uid() = user_id);
drop policy if exists "offline_sync_logs_insert_own" on public.offline_sync_logs;
create policy "offline_sync_logs_insert_own" on public.offline_sync_logs
  for insert to authenticated with check (auth.uid() = user_id);

revoke all on table public.tasks from anon;
revoke all on table public.offline_sync_logs from anon;
