/**
 * Farm-operations domain types — mirrors public schema in
 * supabase/migrations/20261203000000_farm_operations.sql.
 */

export type Farm = {
  id: string;
  owner_id: string;
  organization_id?: string | null;
  name: string;
  region?: string | null;
  country: string;
  latitude?: number | null;
  longitude?: number | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
};

/** GeoJSON Polygon coordinates: number[][][] */
export type PlotBoundary = number[][][];

export type Plot = {
  id: string;
  farm_id: string;
  owner_id: string;
  name: string;
  boundary?: PlotBoundary | null;
  latitude?: number | null;
  longitude?: number | null;
  area_ha?: number | null;
  soil_type?: string | null;
  elevation_m?: number | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
};

export type CropCycleStatus = 'planned' | 'growing' | 'harvested' | 'failed' | 'fallow';

export type CropCycle = {
  id: string;
  plot_id: string;
  owner_id: string;
  crop: string;
  variety?: string | null;
  season_label?: string | null;
  planting_date?: string | null;
  expected_harvest_date?: string | null;
  status: CropCycleStatus;
  notes?: string | null;
  created_at: string;
  updated_at: string;
};

export type InputType =
  | 'seed'
  | 'fertilizer'
  | 'pesticide'
  | 'herbicide'
  | 'fungicide'
  | 'irrigation'
  | 'other';

export type InputApplication = {
  id: string;
  crop_cycle_id: string;
  owner_id: string;
  input_type: InputType;
  product_name: string;
  quantity?: number | null;
  unit?: string | null;
  cost?: number | null;
  currency: string;
  applied_at: string;
  method?: string | null;
  notes?: string | null;
  created_at: string;
};

export type ObservationKind =
  | 'pest'
  | 'disease'
  | 'weed'
  | 'weather'
  | 'nutrient'
  | 'growth_stage'
  | 'note';

export type FieldObservation = {
  id: string;
  crop_cycle_id?: string | null;
  plot_id?: string | null;
  owner_id: string;
  observed_at: string;
  kind: ObservationKind;
  severity?: number | null;
  notes: string;
  latitude?: number | null;
  longitude?: number | null;
  photo_path?: string | null;
  created_at: string;
};

export type LaborRecord = {
  id: string;
  crop_cycle_id?: string | null;
  plot_id?: string | null;
  farm_id?: string | null;
  owner_id: string;
  worker_name?: string | null;
  task: string;
  hours?: number | null;
  cost?: number | null;
  currency: string;
  worked_on: string;
  notes?: string | null;
  created_at: string;
};

export type HarvestRecord = {
  id: string;
  crop_cycle_id: string;
  owner_id: string;
  harvested_at: string;
  yield_kg: number;
  quality_grade?: string | null;
  moisture_pct?: number | null;
  price_per_kg?: number | null;
  currency?: string | null;
  buyer_name?: string | null;
  notes?: string | null;
  created_at: string;
};

export type EquipmentKind =
  | 'tractor'
  | 'implements'
  | 'irrigation'
  | 'sprayer'
  | 'pump'
  | 'sensor'
  | 'livestock_device'
  | 'other';

export type EquipmentAsset = {
  id: string;
  owner_id: string;
  organization_id?: string | null;
  name: string;
  kind: EquipmentKind;
  serial_number?: string | null;
  status: 'active' | 'maintenance' | 'retired';
  notes?: string | null;
  created_at: string;
  updated_at: string;
};

export type WeatherSnapshot = {
  id: string;
  plot_id: string;
  owner_id: string;
  recorded_on: string;
  rainfall_mm?: number | null;
  temp_max_c?: number | null;
  temp_min_c?: number | null;
  humidity_pct?: number | null;
  source: string;
  created_at: string;
};

/** Convenience shapes used by the app layer (ids are client-generated). */
export type NewFarm = Omit<Farm, 'id' | 'owner_id' | 'created_at' | 'updated_at'>;
export type NewPlot = Omit<Plot, 'id' | 'owner_id' | 'created_at' | 'updated_at'> & { id?: string };
export type NewCropCycle = Omit<CropCycle, 'id' | 'owner_id' | 'created_at' | 'updated_at'>;
export type NewInputApplication = Omit<InputApplication, 'id' | 'owner_id' | 'created_at'>;
export type NewFieldObservation = Omit<FieldObservation, 'id' | 'owner_id' | 'created_at'>;
export type NewLaborRecord = Omit<LaborRecord, 'id' | 'owner_id' | 'created_at'>;
export type NewHarvestRecord = Omit<HarvestRecord, 'id' | 'owner_id' | 'created_at'>;
