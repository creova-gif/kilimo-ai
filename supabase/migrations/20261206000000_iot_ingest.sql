-- KILIMO AI — hardware-independent IoT ingestion.
--
-- iot_devices is the vendor-agnostic registry (LoRaWAN EUI, MQTT topic,
-- BLE MAC — whatever identifier the hardware exposes). device_telemetry
-- stores normalized metrics + the raw payload so no vendor schema is
-- ever required downstream.
--
-- Ingest auth: devices present their per-device ingest_key to the
-- iot-ingest edge function; the function resolves the device server-side
-- and writes with the service role. Keys are generated client-side once
-- and shown to the farmer — they are device credentials, not user auth.
--
-- All DDL idempotent.

create table if not exists public.iot_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  plot_id uuid references public.plots(id) on delete set null,
  name text not null,
  vendor text,
  model text,
  device_eui text,               -- LoRaWAN EUI / serial / MAC
  ingest_key text not null unique,
  kind text not null default 'soil_sensor'
    check (kind in ('soil_sensor','weather_station','flow_meter','livestock_tracker','sprayer_controller','other')),
  status text not null default 'active'
    check (status in ('active','maintenance','retired')),
  last_seen_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists iot_devices_owner_idx on public.iot_devices(owner_id);
create index if not exists iot_devices_org_idx on public.iot_devices(organization_id);
create index if not exists iot_devices_plot_idx on public.iot_devices(plot_id);
create index if not exists iot_devices_key_idx on public.iot_devices(ingest_key);

alter table public.iot_devices enable row level security;
drop policy if exists "iot_devices: owner all" on public.iot_devices;
create policy "iot_devices: owner all" on public.iot_devices
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop trigger if exists iot_devices_touch on public.iot_devices;
create trigger iot_devices_touch before update on public.iot_devices
  for each row execute function public.touch_updated_at();

-- Telemetry is written ONLY by the ingest edge function (service role);
-- owners read their own devices' data, org members read org devices.
create table if not exists public.device_telemetry (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null references public.iot_devices(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  organization_id uuid references public.organizations(id) on delete set null,
  plot_id uuid references public.plots(id) on delete set null,
  recorded_at timestamptz not null,
  received_at timestamptz not null default now(),
  metrics jsonb not null default '{}'::jsonb,   -- normalized: {vwc, temp_c, ec_ds_m, battery_v, ...}
  raw_payload jsonb,                            -- untouched vendor payload for replay/debug
  vendor text,
  model text,
  rssi integer,
  snr numeric(6,2),
  battery_pct numeric(5,2),
  seq integer,                                  -- device frame counter for dedupe/debug
  created_at timestamptz not null default now()
);
create index if not exists device_telemetry_device_idx on public.device_telemetry(device_id, recorded_at desc);
create index if not exists device_telemetry_owner_idx on public.device_telemetry(owner_id);
create index if not exists device_telemetry_plot_idx on public.device_telemetry(plot_id);
-- Dedupe replays: same device + seq is one uplink. NULL seqs never
-- conflict in Postgres, so devices without frame counters still ingest.
create unique index if not exists device_telemetry_dedupe_idx
  on public.device_telemetry(device_id, seq);

alter table public.device_telemetry enable row level security;
drop policy if exists "device_telemetry: owner read" on public.device_telemetry;
create policy "device_telemetry: owner read" on public.device_telemetry
  for select to authenticated using (owner_id = auth.uid());
drop policy if exists "device_telemetry: org read" on public.device_telemetry;
create policy "device_telemetry: org read" on public.device_telemetry
  for select to authenticated
  using (organization_id is not null and public.is_org_member(organization_id));
-- No insert/update/delete policies for authenticated: writes are
-- service-role only via the iot-ingest edge function.
