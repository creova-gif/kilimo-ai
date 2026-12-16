/**
 * Farm-operations sync — pushes owner-scoped rows to public.farms,
 * plots, crop_cycles, input_applications, field_observations,
 * labor_records, harvest_records, equipment_assets, weather_snapshots
 * (supabase/migrations/20261203000000_farm_operations.sql).
 *
 * owner_id is taken from the JWT user — the client never sends it, so
 * RLS enforces ownership server-side. Without Supabase configured or a
 * signed-in user every call returns a shaped error and the local store
 * still works offline-first.
 */

import { supabase } from '../supabase';
import type {
  Farm,
  Plot,
  CropCycle,
  InputApplication,
  FieldObservation,
  LaborRecord,
  HarvestRecord,
  EquipmentAsset,
  WeatherSnapshot,
  NewFarm,
  NewPlot,
  NewCropCycle,
  NewInputApplication,
  NewFieldObservation,
  NewLaborRecord,
  NewHarvestRecord,
} from './types';

export type SyncResult = { ok: boolean; error?: string };

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

async function insertRow<T extends { id: string }>(
  table: string,
  row: Record<string, unknown>
): Promise<SyncResult & { row?: T }> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, row: data as T };
}

// ---------------------------------------------------------------------------
// Push helpers — each generates a client UUID so offline-created records can
// be upserted idempotently once connectivity returns.
// ---------------------------------------------------------------------------

export async function pushFarm(input: NewFarm & { id?: string }): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<Farm>('farms', {
    id: input.id ?? crypto.randomUUID(),
    owner_id: owner,
    name: input.name,
    region: input.region ?? null,
    country: input.country,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    notes: input.notes ?? null,
    organization_id: input.organization_id ?? null,
  });
  return { ok, error };
}

export async function pushPlot(input: NewPlot): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<Plot>('plots', {
    id: input.id ?? crypto.randomUUID(),
    farm_id: input.farm_id,
    owner_id: owner,
    name: input.name,
    boundary: input.boundary ?? null,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    area_ha: input.area_ha ?? null,
    soil_type: input.soil_type ?? null,
    elevation_m: input.elevation_m ?? null,
    notes: input.notes ?? null,
  });
  return { ok, error };
}

export async function pushCropCycle(input: NewCropCycle & { id?: string }): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<CropCycle>('crop_cycles', {
    id: input.id ?? crypto.randomUUID(),
    plot_id: input.plot_id,
    owner_id: owner,
    crop: input.crop,
    variety: input.variety ?? null,
    season_label: input.season_label ?? null,
    planting_date: input.planting_date ?? null,
    expected_harvest_date: input.expected_harvest_date ?? null,
    status: input.status,
    notes: input.notes ?? null,
  });
  return { ok, error };
}

export async function pushInputApplication(
  input: NewInputApplication & { id?: string }
): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<InputApplication>('input_applications', {
    id: input.id ?? crypto.randomUUID(),
    crop_cycle_id: input.crop_cycle_id,
    owner_id: owner,
    input_type: input.input_type,
    product_name: input.product_name,
    quantity: input.quantity ?? null,
    unit: input.unit ?? null,
    cost: input.cost ?? null,
    currency: input.currency,
    applied_at: input.applied_at,
    method: input.method ?? null,
    notes: input.notes ?? null,
  });
  return { ok, error };
}

export async function pushObservation(
  input: NewFieldObservation & { id?: string }
): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<FieldObservation>('field_observations', {
    id: input.id ?? crypto.randomUUID(),
    crop_cycle_id: input.crop_cycle_id ?? null,
    plot_id: input.plot_id ?? null,
    owner_id: owner,
    observed_at: input.observed_at,
    kind: input.kind,
    severity: input.severity ?? null,
    notes: input.notes,
    latitude: input.latitude ?? null,
    longitude: input.longitude ?? null,
    photo_path: input.photo_path ?? null,
  });
  return { ok, error };
}

export async function pushLaborRecord(
  input: NewLaborRecord & { id?: string }
): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<LaborRecord>('labor_records', {
    id: input.id ?? crypto.randomUUID(),
    crop_cycle_id: input.crop_cycle_id ?? null,
    plot_id: input.plot_id ?? null,
    farm_id: input.farm_id ?? null,
    owner_id: owner,
    worker_name: input.worker_name ?? null,
    task: input.task,
    hours: input.hours ?? null,
    cost: input.cost ?? null,
    currency: input.currency,
    worked_on: input.worked_on,
    notes: input.notes ?? null,
  });
  return { ok, error };
}

export async function pushHarvestRecord(
  input: NewHarvestRecord & { id?: string }
): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<HarvestRecord>('harvest_records', {
    id: input.id ?? crypto.randomUUID(),
    crop_cycle_id: input.crop_cycle_id,
    owner_id: owner,
    harvested_at: input.harvested_at,
    yield_kg: input.yield_kg,
    quality_grade: input.quality_grade ?? null,
    moisture_pct: input.moisture_pct ?? null,
    price_per_kg: input.price_per_kg ?? null,
    currency: input.currency ?? null,
    buyer_name: input.buyer_name ?? null,
    notes: input.notes ?? null,
  });
  return { ok, error };
}

export async function pushEquipment(input: {
  id?: string;
  name: string;
  kind: EquipmentAsset['kind'];
  serial_number?: string | null;
  status?: EquipmentAsset['status'];
  notes?: string | null;
}): Promise<SyncResult> {
  const owner = await currentUserId();
  if (!owner) return { ok: false, error: 'not_authenticated' };
  const { ok, error } = await insertRow<EquipmentAsset>('equipment_assets', {
    id: input.id ?? crypto.randomUUID(),
    owner_id: owner,
    name: input.name,
    kind: input.kind,
    serial_number: input.serial_number ?? null,
    status: input.status ?? 'active',
    notes: input.notes ?? null,
  });
  return { ok, error };
}

// ---------------------------------------------------------------------------
// Hydration — pull everything the owner can see into a plain bundle.
// ---------------------------------------------------------------------------

export type CycleOutcome = {
  crop_cycle_id: string;
  crop: string;
  season_label: string | null;
  status: string;
  plot_id: string;
  farm_id: string;
  plot_name: string;
  area_ha: number | null;
  yield_kg: number;
  yield_kg_per_ha: number | null;
  input_cost: number;
  input_cost_per_kg: number | null;
  labor_cost: number;
  labor_hours: number;
  observation_count: number;
  max_severity: number;
  harvest_count: number;
  last_harvest_at: string | null;
};

export type SeasonOutcome = {
  farm_id: string;
  farm_name: string;
  region: string | null;
  season_label: string;
  cycles: number;
  crops: number;
  total_yield_kg: number;
  total_area_ha: number;
  yield_kg_per_ha: number | null;
  total_input_cost: number;
  total_labor_cost: number;
  total_observations: number;
  max_severity: number;
};

export type FarmOpsBundle = {
  farms: Farm[];
  plots: Plot[];
  cropCycles: CropCycle[];
  inputs: InputApplication[];
  observations: FieldObservation[];
  labor: LaborRecord[];
  harvests: HarvestRecord[];
  equipment: EquipmentAsset[];
  weather: WeatherSnapshot[];
  cycleOutcomes: CycleOutcome[];
  seasonOutcomes: SeasonOutcome[];
};

export async function hydrateFarmOps(limit = 500): Promise<FarmOpsBundle | null> {
  if (!supabase) return null;
  const { data: userData } = await supabase.auth.getUser();
  if (!userData.user) return null;

  const [farms, plots, cycles, inputs, obs, labor, harvests, equip, weather, cycOut, seasOut] =
    await Promise.all([
      supabase.from('farms').select('*').order('created_at', { ascending: false }).limit(limit),
      supabase.from('plots').select('*').order('created_at', { ascending: false }).limit(limit),
      supabase
        .from('crop_cycles')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase
        .from('input_applications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase
        .from('field_observations')
        .select('*')
        .order('observed_at', { ascending: false })
        .limit(limit),
      supabase
        .from('labor_records')
        .select('*')
        .order('worked_on', { ascending: false })
        .limit(limit),
      supabase
        .from('harvest_records')
        .select('*')
        .order('harvested_at', { ascending: false })
        .limit(limit),
      supabase
        .from('equipment_assets')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(limit),
      supabase
        .from('weather_snapshots')
        .select('*')
        .order('recorded_on', { ascending: false })
        .limit(limit),
      supabase.from('crop_cycle_outcomes').select('*').limit(limit),
      supabase.from('farm_season_outcomes').select('*').limit(limit),
    ]);

  const firstError =
    farms.error ??
    plots.error ??
    cycles.error ??
    inputs.error ??
    obs.error ??
    labor.error ??
    harvests.error ??
    equip.error ??
    weather.error ??
    cycOut.error ??
    seasOut.error;
  if (firstError) return null;

  return {
    farms: (farms.data ?? []) as Farm[],
    plots: (plots.data ?? []) as Plot[],
    cropCycles: (cycles.data ?? []) as CropCycle[],
    inputs: (inputs.data ?? []) as InputApplication[],
    observations: (obs.data ?? []) as FieldObservation[],
    labor: (labor.data ?? []) as LaborRecord[],
    harvests: (harvests.data ?? []) as HarvestRecord[],
    equipment: (equip.data ?? []) as EquipmentAsset[],
    weather: (weather.data ?? []) as WeatherSnapshot[],
    cycleOutcomes: (cycOut.data ?? []) as CycleOutcome[],
    seasonOutcomes: (seasOut.data ?? []) as SeasonOutcome[],
  };
}
