-- KILIMO AI — ERP operational depth: inventory, procurement,
-- production, labor. Org-scoped (cooperatives/agribusinesses), distinct
-- from the owner-scoped farmer tables in 20261203000000.
--
-- Sales & traceability are already covered by enterprise_deliveries,
-- eudr_lots and the soko_* marketplace tables — not duplicated here.
--
-- All DDL idempotent.

-- Shared membership check used by every policy below.
create or replace function public.is_org_member(_org uuid)
returns boolean
language sql stable security invoker
set search_path = public
as $$
  select exists (
    select 1 from public.organization_memberships m
    where m.organization_id = _org
      and m.user_id = auth.uid()
      and m.is_active = true
  );
$$;

-- ---------------------------------------------------------------------------
-- inventory_items — org stock catalog (inputs, harvested produce, supplies)
-- ---------------------------------------------------------------------------
create table if not exists public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  sku text,
  name text not null,
  category text not null default 'input'
    check (category in ('input','produce','supply','equipment_part','other')),
  unit text not null default 'kg',
  quantity_on_hand numeric(14,3) not null default 0 check (quantity_on_hand >= 0),
  reorder_level numeric(14,3),
  unit_cost numeric(14,2),
  currency text not null default 'KES',
  location_note text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, sku)
);
create index if not exists inventory_items_org_idx on public.inventory_items(organization_id);

alter table public.inventory_items enable row level security;
drop policy if exists "inventory_items: org read" on public.inventory_items;
create policy "inventory_items: org read" on public.inventory_items
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "inventory_items: org write" on public.inventory_items;
create policy "inventory_items: org write" on public.inventory_items
  for insert to authenticated with check (public.is_org_member(organization_id));
drop policy if exists "inventory_items: org update" on public.inventory_items;
create policy "inventory_items: org update" on public.inventory_items
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
drop policy if exists "inventory_items: org delete" on public.inventory_items;
create policy "inventory_items: org delete" on public.inventory_items
  for delete to authenticated using (public.is_org_member(organization_id));

drop trigger if exists inventory_items_touch on public.inventory_items;
create trigger inventory_items_touch before update on public.inventory_items
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- inventory_movements — append-only stock ledger (receipt/issue/adjust/sale)
-- Keeps quantity_on_hand reconcilable; never update or delete rows.
-- ---------------------------------------------------------------------------
create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  item_id uuid not null references public.inventory_items(id) on delete restrict,
  movement_type text not null
    check (movement_type in ('receipt','issue','adjustment','sale','transfer','loss')),
  quantity numeric(14,3) not null check (quantity != 0),
  unit_cost numeric(14,2),
  currency text not null default 'KES',
  reference_type text,           -- 'purchase_order' | 'production_batch' | 'delivery' | ...
  reference_id uuid,
  notes text,
  moved_by uuid references auth.users(id) on delete set null,
  moved_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_org_idx on public.inventory_movements(organization_id);
create index if not exists inventory_movements_item_idx on public.inventory_movements(item_id);
create index if not exists inventory_movements_ref_idx on public.inventory_movements(reference_type, reference_id);

alter table public.inventory_movements enable row level security;
drop policy if exists "inventory_movements: org read" on public.inventory_movements;
create policy "inventory_movements: org read" on public.inventory_movements
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "inventory_movements: org insert" on public.inventory_movements;
create policy "inventory_movements: org insert" on public.inventory_movements
  for insert to authenticated with check (public.is_org_member(organization_id));
-- No update/delete policies: the stock ledger is append-only.

-- Keep quantity_on_hand in sync with movements.
create or replace function public.apply_inventory_movement()
returns trigger language plpgsql security invoker
set search_path = public
as $$
declare
  signed_qty numeric;
begin
  signed_qty := case new.movement_type
    when 'receipt' then abs(new.quantity)
    when 'sale' then -abs(new.quantity)
    when 'issue' then -abs(new.quantity)
    when 'loss' then -abs(new.quantity)
    when 'transfer' then -abs(new.quantity)
    else new.quantity  -- adjustment may be negative or positive
  end;
  update public.inventory_items
    set quantity_on_hand = quantity_on_hand + signed_qty
    where id = new.item_id;
  return new;
end;
$$;

drop trigger if exists inventory_movements_apply on public.inventory_movements;
create trigger inventory_movements_apply after insert on public.inventory_movements
  for each row execute function public.apply_inventory_movement();

-- ---------------------------------------------------------------------------
-- purchase_orders + lines — procurement
-- ---------------------------------------------------------------------------
create table if not exists public.purchase_orders (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  po_number text not null,
  supplier_name text not null,
  status text not null default 'draft'
    check (status in ('draft','sent','approved','partially_received','received','cancelled')),
  currency text not null default 'KES',
  total_cost numeric(14,2),
  expected_at date,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, po_number)
);
create index if not exists purchase_orders_org_idx on public.purchase_orders(organization_id);

alter table public.purchase_orders enable row level security;
drop policy if exists "purchase_orders: org read" on public.purchase_orders;
create policy "purchase_orders: org read" on public.purchase_orders
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "purchase_orders: org write" on public.purchase_orders;
create policy "purchase_orders: org write" on public.purchase_orders
  for insert to authenticated with check (public.is_org_member(organization_id));
drop policy if exists "purchase_orders: org update" on public.purchase_orders;
create policy "purchase_orders: org update" on public.purchase_orders
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop trigger if exists purchase_orders_touch on public.purchase_orders;
create trigger purchase_orders_touch before update on public.purchase_orders
  for each row execute function public.touch_updated_at();

create table if not exists public.purchase_order_lines (
  id uuid primary key default gen_random_uuid(),
  purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  item_id uuid references public.inventory_items(id) on delete set null,
  description text not null,
  quantity numeric(14,3) not null check (quantity > 0),
  unit text not null default 'kg',
  unit_cost numeric(14,2),
  received_quantity numeric(14,3) not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists po_lines_po_idx on public.purchase_order_lines(purchase_order_id);
create index if not exists po_lines_org_idx on public.purchase_order_lines(organization_id);

alter table public.purchase_order_lines enable row level security;
drop policy if exists "po_lines: org read" on public.purchase_order_lines;
create policy "po_lines: org read" on public.purchase_order_lines
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "po_lines: org write" on public.purchase_order_lines;
create policy "po_lines: org write" on public.purchase_order_lines
  for insert to authenticated with check (public.is_org_member(organization_id));
drop policy if exists "po_lines: org update" on public.purchase_order_lines;
create policy "po_lines: org update" on public.purchase_order_lines
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
drop policy if exists "po_lines: org delete" on public.purchase_order_lines;
create policy "po_lines: org delete" on public.purchase_order_lines
  for delete to authenticated using (public.is_org_member(organization_id));

-- ---------------------------------------------------------------------------
-- production_batches — processing runs (drying, milling, packing)
-- ---------------------------------------------------------------------------
create table if not exists public.production_batches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  batch_code text not null,
  product_name text not null,
  input_item_id uuid references public.inventory_items(id) on delete set null,
  input_quantity numeric(14,3),
  output_item_id uuid references public.inventory_items(id) on delete set null,
  output_quantity numeric(14,3),
  unit text not null default 'kg',
  status text not null default 'planned'
    check (status in ('planned','in_progress','completed','failed','cancelled')),
  started_at timestamptz,
  completed_at timestamptz,
  operator_name text,
  notes text,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, batch_code)
);
create index if not exists production_batches_org_idx on public.production_batches(organization_id);

alter table public.production_batches enable row level security;
drop policy if exists "production_batches: org read" on public.production_batches;
create policy "production_batches: org read" on public.production_batches
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "production_batches: org write" on public.production_batches;
create policy "production_batches: org write" on public.production_batches
  for insert to authenticated with check (public.is_org_member(organization_id));
drop policy if exists "production_batches: org update" on public.production_batches;
create policy "production_batches: org update" on public.production_batches
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

drop trigger if exists production_batches_touch on public.production_batches;
create trigger production_batches_touch before update on public.production_batches
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- labor_shifts — hired/seasonal labor at org level (distinct from farmer
-- labor_records which are owner-scoped field work)
-- ---------------------------------------------------------------------------
create table if not exists public.labor_shifts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  worker_name text not null,
  role text,                        -- picker, driver, sprayer, watcher...
  task text not null,
  shift_date date not null,
  hours numeric(8,2),
  cost numeric(14,2),
  currency text not null default 'KES',
  crew text,                        -- gang/team label
  notes text,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists labor_shifts_org_idx on public.labor_shifts(organization_id);
create index if not exists labor_shifts_date_idx on public.labor_shifts(shift_date);

alter table public.labor_shifts enable row level security;
drop policy if exists "labor_shifts: org read" on public.labor_shifts;
create policy "labor_shifts: org read" on public.labor_shifts
  for select to authenticated using (public.is_org_member(organization_id));
drop policy if exists "labor_shifts: org write" on public.labor_shifts;
create policy "labor_shifts: org write" on public.labor_shifts
  for insert to authenticated with check (public.is_org_member(organization_id));
drop policy if exists "labor_shifts: org update" on public.labor_shifts;
create policy "labor_shifts: org update" on public.labor_shifts
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));
drop policy if exists "labor_shifts: org delete" on public.labor_shifts;
create policy "labor_shifts: org delete" on public.labor_shifts
  for delete to authenticated using (public.is_org_member(organization_id));
