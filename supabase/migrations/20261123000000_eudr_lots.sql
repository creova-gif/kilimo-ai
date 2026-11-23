-- KILIMO AI — EUDR export lot traceability.
--
-- Backs the ERP "EUDR Sourced Lots" surface: each lot groups the plots,
-- members, and deliveries that feed one export consignment. Plot-level
-- evidence (geolocation %, consent %, deforestation checks) is stored so
-- the compliance story survives device loss and is auditable server-side.
--
-- Status lifecycle: intake → tracing → ready → shipped | blocked.
-- 'blocked' lots carry gap_reasons[] so clerks see *why* export is held.

create table if not exists public.eudr_lots (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  lot_number          text not null,
  crop_variety        text not null,
  season              text not null,
  exporter_org_id     uuid references public.organizations (id) on delete set null,
  status              text not null default 'intake'
                      check (status in ('intake', 'tracing', 'ready', 'shipped', 'blocked')),
  -- Evidence aggregates, maintained by the client as plots/deliveries sync.
  plots_total         integer not null default 0 check (plots_total >= 0),
  plots_geolocated    integer not null default 0 check (plots_geolocated >= 0),
  members_consented   integer not null default 0 check (members_consented >= 0),
  deforestation_clear boolean,
  child_labor_clear   boolean,
  gap_reasons         text[] not null default '{}',
  notes               text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (organization_id, lot_number)
);

create index if not exists eudr_lots_org_idx on public.eudr_lots (organization_id, status);

alter table public.eudr_lots enable row level security;

-- Any active org member can read lots (clerks need them at the gate).
drop policy if exists "eudr_lots: read org staff" on public.eudr_lots;
create policy "eudr_lots: read org staff" on public.eudr_lots
  for select using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = eudr_lots.organization_id
        and m.user_id = auth.uid()
        and m.is_active = true
    )
  );

-- Same write roles as the member registry.
drop policy if exists "eudr_lots: insert authorized staff" on public.eudr_lots;
create policy "eudr_lots: insert authorized staff" on public.eudr_lots
  for insert with check (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = eudr_lots.organization_id
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );

drop policy if exists "eudr_lots: update authorized staff" on public.eudr_lots;
create policy "eudr_lots: update authorized staff" on public.eudr_lots
  for update using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = eudr_lots.organization_id
        and m.user_id = auth.uid()
        and m.role in ('clerk', 'admin', 'treasurer')
        and m.is_active = true
    )
  );

drop policy if exists "eudr_lots: delete admin only" on public.eudr_lots;
create policy "eudr_lots: delete admin only" on public.eudr_lots
  for delete using (
    exists (
      select 1 from public.organization_memberships m
      where m.organization_id = eudr_lots.organization_id
        and m.user_id = auth.uid()
        and m.role = 'admin'
        and m.is_active = true
    )
  );
