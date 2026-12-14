-- KILIMO AI — cooperative member (farmer) registry.
--
-- Backs the ERP intake member picker: wet-mill clerks weigh deliveries
-- against registered growers. Member numbers are unique per organization
-- so a farmer delivering to two co-ops keeps distinct identities.
--
-- Client-generated members sync via lib/enterprise/memberSync.ts; sample
-- seed members never leave the device.

create table if not exists public.co_op_members (
  id                      uuid primary key default gen_random_uuid(),
  organization_id         uuid not null references public.organizations (id) on delete cascade,
  member_number           text not null,
  full_name               text not null,
  phone                   text,
  national_id             text,
  tree_count              integer not null default 0 check (tree_count >= 0),
  primary_variety         text,
  registered_factory_id   uuid references public.organizations (id) on delete set null,
  -- Timestamp the grower consented to EUDR traceability data processing.
  -- Feeds eudr_lots.members_consented aggregates; null = consent pending.
  eudr_consent_at         timestamptz,
  status                  text not null default 'active' check (status in ('active', 'inactive')),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  unique (organization_id, member_number)
);

create index if not exists co_op_members_org_idx on public.co_op_members (organization_id);

alter table public.co_op_members enable row level security;

-- Org staff (any active membership in the org) can read the member registry.
drop policy if exists "co_op_members: read org staff" on public.co_op_members;
create policy "co_op_members: read org staff" on public.co_op_members
  for select using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = co_op_members.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- Clerks/admins/treasurers register and maintain members.
drop policy if exists "co_op_members: write authorized staff" on public.co_op_members;
create policy "co_op_members: write authorized staff" on public.co_op_members
  for insert with check (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = co_op_members.organization_id
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );

drop policy if exists "co_op_members: update authorized staff" on public.co_op_members;
create policy "co_op_members: update authorized staff" on public.co_op_members
  for update using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = co_op_members.organization_id
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );

drop policy if exists "co_op_members: delete authorized staff" on public.co_op_members;
create policy "co_op_members: delete authorized staff" on public.co_op_members
  for delete using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = co_op_members.organization_id
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );
