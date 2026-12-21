-- KILIMO AI — farm operational knowledge graph substrate.
--
-- The moat layer: links farms -> plots -> crop cycles -> inputs /
-- observations / labor / harvest outcomes so field-level history,
-- seasonal outcomes, and later regional model evaluation have real
-- data to stand on. Owner-scoped (auth.uid()); organization_id is a
-- nullable forward-link for cooperative ERP access in a later phase.
--
-- All DDL is idempotent so the file can replay against databases whose
-- history diverged (see 2026-12 backend activation notes).

-- ---------------------------------------------------------------------------
-- farms
-- ---------------------------------------------------------------------------
create table if not exists public.farms (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  name text not null,
  region text,
  country text not null default 'KE',
  latitude double precision,
  longitude double precision,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists farms_owner_idx on public.farms(owner_id);
create index if not exists farms_org_idx on public.farms(organization_id);

alter table public.farms enable row level security;
drop policy if exists "farms: owner all" on public.farms;
create policy "farms: owner all" on public.farms
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- plots (fields) — boundary stored as GeoJSON for reuse by EUDR/Sentinel-2
-- ---------------------------------------------------------------------------
create table if not exists public.plots (
  id uuid primary key default gen_random_uuid(),
  farm_id uuid not null references public.farms(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  boundary jsonb,               -- GeoJSON Polygon coordinates or null
  latitude double precision,
  longitude double precision,
  area_ha numeric(10,2),
  soil_type text,
  elevation_m numeric(8,1),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists plots_farm_idx on public.plots(farm_id);
create index if not exists plots_owner_idx on public.plots(owner_id);

alter table public.plots enable row level security;
drop policy if exists "plots: owner all" on public.plots;
create policy "plots: owner all" on public.plots
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- crop_cycles — one planting->harvest run on a plot (the "season" unit)
-- ---------------------------------------------------------------------------
create table if not exists public.crop_cycles (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references public.plots(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  crop text not null,
  variety text,
  season_label text,            -- e.g. '2026 Short Rains'
  planting_date date,
  expected_harvest_date date,
  status text not null default 'planned'
    check (status in ('planned','growing','harvested','failed','fallow')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists crop_cycles_plot_idx on public.crop_cycles(plot_id);
create index if not exists crop_cycles_owner_idx on public.crop_cycles(owner_id);
create index if not exists crop_cycles_status_idx on public.crop_cycles(status);

alter table public.crop_cycles enable row level security;
drop policy if exists "crop_cycles: owner all" on public.crop_cycles;
create policy "crop_cycles: owner all" on public.crop_cycles
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- input_applications — seeds, fertilizer, crop protection, irrigation
-- ---------------------------------------------------------------------------
create table if not exists public.input_applications (
  id uuid primary key default gen_random_uuid(),
  crop_cycle_id uuid not null references public.crop_cycles(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  input_type text not null
    check (input_type in ('seed','fertilizer','pesticide','herbicide','fungicide','irrigation','other')),
  product_name text not null,
  quantity numeric(12,3),
  unit text,                    -- kg, L, bags, seeds...
  cost numeric(14,2),
  currency text not null default 'KES',
  applied_at timestamptz not null default now(),
  method text,                  -- broadcast, foliar, fertigation...
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists input_applications_cycle_idx on public.input_applications(crop_cycle_id);
create index if not exists input_applications_owner_idx on public.input_applications(owner_id);

alter table public.input_applications enable row level security;
drop policy if exists "input_applications: owner all" on public.input_applications;
create policy "input_applications: owner all" on public.input_applications
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- field_observations — scouting: pests, disease, weeds, weather, growth stage
-- ---------------------------------------------------------------------------
create table if not exists public.field_observations (
  id uuid primary key default gen_random_uuid(),
  crop_cycle_id uuid references public.crop_cycles(id) on delete cascade,
  plot_id uuid references public.plots(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  observed_at timestamptz not null default now(),
  kind text not null
    check (kind in ('pest','disease','weed','weather','nutrient','growth_stage','note')),
  severity smallint check (severity between 1 and 5),
  notes text not null,
  latitude double precision,
  longitude double precision,
  photo_path text,              -- storage object path, not a public URL
  created_at timestamptz not null default now()
);
create index if not exists field_observations_cycle_idx on public.field_observations(crop_cycle_id);
create index if not exists field_observations_plot_idx on public.field_observations(plot_id);
create index if not exists field_observations_owner_idx on public.field_observations(owner_id);

alter table public.field_observations enable row level security;
drop policy if exists "field_observations: owner all" on public.field_observations;
create policy "field_observations: owner all" on public.field_observations
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- labor_records — who worked, on what, for how long, at what cost
-- ---------------------------------------------------------------------------
create table if not exists public.labor_records (
  id uuid primary key default gen_random_uuid(),
  crop_cycle_id uuid references public.crop_cycles(id) on delete set null,
  plot_id uuid references public.plots(id) on delete set null,
  farm_id uuid references public.farms(id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  worker_name text,
  task text not null,
  hours numeric(8,2),
  cost numeric(14,2),
  currency text not null default 'KES',
  worked_on date not null default current_date,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists labor_records_cycle_idx on public.labor_records(crop_cycle_id);
create index if not exists labor_records_farm_idx on public.labor_records(farm_id);
create index if not exists labor_records_owner_idx on public.labor_records(owner_id);

alter table public.labor_records enable row level security;
drop policy if exists "labor_records: owner all" on public.labor_records;
create policy "labor_records: owner all" on public.labor_records
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- harvest_records — the outcome half of the seasonal loop
-- ---------------------------------------------------------------------------
create table if not exists public.harvest_records (
  id uuid primary key default gen_random_uuid(),
  crop_cycle_id uuid not null references public.crop_cycles(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  harvested_at date not null,
  yield_kg numeric(12,2) not null check (yield_kg >= 0),
  quality_grade text,
  moisture_pct numeric(5,2),
  price_per_kg numeric(12,2),
  currency text,
  buyer_name text,
  notes text,
  created_at timestamptz not null default now()
);
create index if not exists harvest_records_cycle_idx on public.harvest_records(crop_cycle_id);
create index if not exists harvest_records_owner_idx on public.harvest_records(owner_id);

alter table public.harvest_records enable row level security;
drop policy if exists "harvest_records: owner all" on public.harvest_records;
create policy "harvest_records: owner all" on public.harvest_records
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- equipment_assets — owned machinery/tools; hardware-agnostic (IoT link later)
-- ---------------------------------------------------------------------------
create table if not exists public.equipment_assets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  name text not null,
  kind text not null
    check (kind in ('tractor','implements','irrigation','sprayer','pump','sensor','livestock_device','other')),
  serial_number text,
  status text not null default 'active'
    check (status in ('active','maintenance','retired')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists equipment_owner_idx on public.equipment_assets(owner_id);

alter table public.equipment_assets enable row level security;
drop policy if exists "equipment_assets: owner all" on public.equipment_assets;
create policy "equipment_assets: owner all" on public.equipment_assets
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- ---------------------------------------------------------------------------
-- weather_snapshots — per-plot daily weather for seasonal outcome analysis.
-- Populated by a sync job (CHIRPS/OpenWeather) later; schema is real now.
-- ---------------------------------------------------------------------------
create table if not exists public.weather_snapshots (
  id uuid primary key default gen_random_uuid(),
  plot_id uuid not null references public.plots(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  recorded_on date not null,
  rainfall_mm numeric(8,2),
  temp_max_c numeric(5,1),
  temp_min_c numeric(5,1),
  humidity_pct numeric(5,1),
  source text not null default 'manual',
  created_at timestamptz not null default now(),
  unique (plot_id, recorded_on, source)
);
create index if not exists weather_snapshots_plot_idx on public.weather_snapshots(plot_id);
create index if not exists weather_snapshots_owner_idx on public.weather_snapshots(owner_id);

alter table public.weather_snapshots enable row level security;
drop policy if exists "weather_snapshots: owner all" on public.weather_snapshots;
create policy "weather_snapshots: owner all" on public.weather_snapshots
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- updated_at maintenance
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['farms','plots','crop_cycles','equipment_assets']
  loop
    execute format('drop trigger if exists %I_touch on public.%I', t, t);
    execute format(
      'create trigger %I_touch before update on public.%I for each row execute function public.touch_updated_at()',
      t, t);
  end loop;
end $$;
