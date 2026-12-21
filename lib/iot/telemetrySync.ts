/**
 * IoT telemetry sync — device registry + ingest + hydration.
 *
 * registerDevice() writes an iot_devices row with a generated ingest_key
 * (shown once to the farmer — it is the device credential). sendTelemetry()
 * posts normalized metrics to the public iot-ingest edge function, which
 * resolves owner/org/plot attribution server-side from the registry.
 * hydrateTelemetry() reads back device_telemetry for charts/alerts.
 *
 * Vendor-agnostic by design: `metrics` is free-form jsonb; decoders in
 * lib/iot/lorawanIngest.ts normalize Dragino/Milesight/etc. before send.
 */

import { supabase } from '../supabase';

export type IotDevice = {
  id: string;
  owner_id: string;
  organization_id: string | null;
  plot_id: string | null;
  name: string;
  vendor: string | null;
  model: string | null;
  device_eui: string | null;
  ingest_key: string;
  kind:
    | 'soil_sensor'
    | 'weather_station'
    | 'flow_meter'
    | 'livestock_tracker'
    | 'sprayer_controller'
    | 'other';
  status: 'active' | 'maintenance' | 'retired';
  last_seen_at: string | null;
  created_at: string;
};

export type TelemetryReading = {
  id: string;
  device_id: string;
  recorded_at: string;
  metrics: Record<string, number | string | boolean | null>;
  vendor: string | null;
  model: string | null;
  rssi: number | null;
  battery_pct: number | null;
  seq: number | null;
  received_at: string;
};

export type SyncResult = { ok: boolean; error?: string };

function newIngestKey(): string {
  // 128-bit URL-safe device credential — not a user secret, scoped to one device.
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function registerDevice(input: {
  name: string;
  kind?: IotDevice['kind'];
  vendor?: string | null;
  model?: string | null;
  device_eui?: string | null;
  plot_id?: string | null;
  organization_id?: string | null;
}): Promise<SyncResult & { device?: IotDevice }> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { data: userData } = await supabase.auth.getUser();
  const ownerId = userData.user?.id;
  if (!ownerId) return { ok: false, error: 'not_authenticated' };

  const row = {
    owner_id: ownerId,
    organization_id: input.organization_id ?? null,
    plot_id: input.plot_id ?? null,
    name: input.name,
    vendor: input.vendor ?? null,
    model: input.model ?? null,
    device_eui: input.device_eui ?? null,
    ingest_key: newIngestKey(),
    kind: input.kind ?? 'soil_sensor',
  };
  const { data, error } = await supabase.from('iot_devices').insert(row).select().single();
  if (error) return { ok: false, error: error.message };
  return { ok: true, device: data as IotDevice };
}

export async function listDevices(): Promise<IotDevice[] | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('iot_devices')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) return null;
  return (data ?? []) as IotDevice[];
}

/** Push one normalized reading through the public ingest endpoint. */
export async function sendTelemetry(input: {
  ingest_key: string;
  recorded_at?: string;
  metrics: Record<string, number | string | boolean | null>;
  raw?: unknown;
  vendor?: string;
  model?: string;
  rssi?: number;
  snr?: number;
  battery_pct?: number;
  seq?: number;
}): Promise<SyncResult> {
  if (!supabase) return { ok: false, error: 'supabase_not_configured' };
  const { data, error } = await supabase.functions.invoke('iot-ingest', {
    body: {
      ingest_key: input.ingest_key,
      recorded_at: input.recorded_at,
      metrics: input.metrics,
      raw: input.raw ?? undefined,
      vendor: input.vendor,
      model: input.model,
      rssi: input.rssi,
      snr: input.snr,
      battery_pct: input.battery_pct,
      seq: input.seq,
    },
  });
  if (error) return { ok: false, error: error.message ?? 'invoke_failed' };
  const payload = data as { error?: string } | null;
  if (payload?.error) return { ok: false, error: payload.error };
  return { ok: true };
}

/** Latest readings for a device (or all owned devices), newest first. */
export async function hydrateTelemetry(
  deviceId?: string,
  limit = 100
): Promise<TelemetryReading[] | null> {
  if (!supabase) return null;
  let q = supabase
    .from('device_telemetry')
    .select('*')
    .order('recorded_at', { ascending: false })
    .limit(limit);
  if (deviceId) q = q.eq('device_id', deviceId);
  const { data, error } = await q;
  if (error) return null;
  return (data ?? []) as TelemetryReading[];
}
