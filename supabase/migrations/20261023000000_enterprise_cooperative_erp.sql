-- KILIMO ENTERPRISE — Agricultural ERP: Organization Tenancy, Factory Weighing Intake & Sourcing
--
-- Implements the Kenya coffee cooperative & exporter beachhead architecture:
--   - Organizations: Exporter, Cooperative, Wet Mill / Factory
--   - Role-Based Access: Clerk, Treasurer, Exporter Staff, Board Member, Admin
--   - Many-to-Many Sourcing relationships (Exporter ↔ Cooperative)
--   - High-throughput, offline-idempotent wet mill delivery intake with cryptographic receipts

-- 1. Organizations table
create table if not exists public.organizations (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  code           text unique not null,
  type           text not null check (type in ('exporter', 'cooperative', 'factory')),
  country        text not null default 'KE' check (country in ('KE', 'TZ', 'UG', 'RW')),
  region         text not null,
  parent_org_id  uuid references public.organizations (id) on delete set null,
  created_at     timestamptz not null default now()
);

-- 2. Organization Memberships (Staff roles)
create table if not exists public.organization_memberships (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  user_id          uuid not null references auth.users (id) on delete cascade,
  role             text not null check (role in ('clerk', 'treasurer', 'exporter_staff', 'board_member', 'admin')),
  is_active        boolean not null default true,
  created_at       timestamptz not null default now(),
  unique (organization_id, user_id)
);

-- 3. Exporter-Cooperative Commercial Sourcing Relationships
create table if not exists public.organization_relationships (
  id               uuid primary key default gen_random_uuid(),
  exporter_id      uuid not null references public.organizations (id) on delete cascade,
  cooperative_id  uuid not null references public.organizations (id) on delete cascade,
  status           text not null default 'active' check (status in ('active', 'suspended', 'pending')),
  created_at       timestamptz not null default now(),
  unique (exporter_id, cooperative_id)
);

-- 4. Enterprise Delivery Records (Wet Mill Intake)
create table if not exists public.enterprise_deliveries (
  id                     uuid primary key default gen_random_uuid(),
  client_id              text not null,
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  factory_id             uuid references public.organizations (id) on delete set null,
  member_number          text not null,
  farmer_name            text not null,
  farmer_phone           text not null default '',
  commodity              text not null default 'coffee',
  variety                text not null default 'Mixed (SL28/SL34)',
  grade                  text not null check (grade in ('grade_1_cherry', 'grade_2_cherry', 'buni')),
  gross_weight_kg        numeric(10,2) not null check (gross_weight_kg > 0),
  tare_weight_kg         numeric(10,2) not null default 0.00 check (tare_weight_kg >= 0),
  net_weight_kg          numeric(10,2) not null check (net_weight_kg > 0),
  unit_price_advance_kes numeric(10,2) not null default 0.00,
  total_advance_kes      numeric(12,2) not null default 0.00,
  moisture_percentage    numeric(4,1),
  clerk_user_id          uuid references auth.users (id) on delete set null,
  receipt_checksum       text not null,
  status                 text not null default 'received' check (status in ('received', 'pulped', 'milled', 'reconciled')),
  created_at             timestamptz not null default now(),
  unique (organization_id, client_id)
);

-- Indexes for performance
create index if not exists enterprise_deliveries_org_date_idx
  on public.enterprise_deliveries (organization_id, created_at desc);

create index if not exists enterprise_deliveries_member_idx
  on public.enterprise_deliveries (member_number);

-- Enable RLS
alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.organization_relationships enable row level security;
alter table public.enterprise_deliveries enable row level security;

-- Security Policies

-- Organizations: Anyone authenticated can view active organizations (for picker/onboarding)
drop policy if exists "organizations: read authenticated" on public.organizations;
create policy "organizations: read authenticated" on public.organizations
  for select using (auth.role() = 'authenticated');

-- Memberships: Staff can view memberships in their organization
drop policy if exists "memberships: read own or same org" on public.organization_memberships;
create policy "memberships: read own or same org" on public.organization_memberships
  for select using (
    auth.uid() = user_id
    or exists (
      select 1 from public.organization_memberships m
      where m.organization_id = organization_memberships.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- Relationships: Exporter staff and cooperative admins can view their linkages
drop policy if exists "relationships: read authorized" on public.organization_relationships;
create policy "relationships: read authorized" on public.organization_relationships
  for select using (
    exists (
      select 1 from public.organization_memberships m
      where (m.organization_id = organization_relationships.exporter_id or m.organization_id = organization_relationships.cooperative_id)
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- Deliveries: Co-op and factory staff can select deliveries in their organization
drop policy if exists "deliveries: select org staff" on public.enterprise_deliveries;
create policy "deliveries: select org staff" on public.enterprise_deliveries
  for select using (
    exists (
      select 1 from public.organization_memberships m
      where (m.organization_id = enterprise_deliveries.organization_id or m.organization_id = enterprise_deliveries.factory_id)
        and m.user_id = auth.uid()
        and m.is_active = true
    )
    or exists (
      -- Exporter staff can view deliveries for cooperatives they have active sourcing relations with
      select 1 from public.organization_relationships r
      join public.organization_memberships em on em.organization_id = r.exporter_id
      where r.cooperative_id = enterprise_deliveries.organization_id
        and r.status = 'active'
        and em.user_id = auth.uid()
        and em.is_active = true
    )
  );

-- Deliveries: Factory clerks and admins can insert deliveries
drop policy if exists "deliveries: insert authorized clerk" on public.enterprise_deliveries;
create policy "deliveries: insert authorized clerk" on public.enterprise_deliveries
  for insert with check (
    exists (
      select 1 from public.organization_memberships m
      where (m.organization_id = enterprise_deliveries.organization_id or m.organization_id = enterprise_deliveries.factory_id)
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );
