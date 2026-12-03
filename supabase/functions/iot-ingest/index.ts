// KILIMO AI — hardware-independent IoT telemetry ingest.
//
// Public endpoint (verify_jwt = false) because field devices cannot hold
// user JWTs. Auth is per-device: the caller presents `ingest_key`, which
// is a unique credential generated when the device is registered in the
// app. The function resolves the device server-side, copies owner/org/
// plot attribution from the registry row (clients can never spoof it),
// and writes telemetry with the service role.
//
// Accepts ANY vendor payload shape:
//   { ingest_key, recorded_at?, metrics: {...}, raw?: {...},
//     vendor?, model?, rssi?, snr?, battery_pct?, seq? }
// Metrics are stored as-is in jsonb — normalization happens in
// lib/iot/lorawanIngest.ts decoders before send, or downstream.
//
// Batch friendly: `readings: [...]` ingests up to 100 samples per call.
// Idempotent: (device_id, seq) unique index collapses uplink replays.

// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { adminClient } from '../_shared/user.ts';

const MAX_BATCH = 100;
const MAX_PAYLOAD_BYTES = 64 * 1024;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  const contentLength = Number(req.headers.get('content-length') ?? 0);
  if (contentLength > MAX_PAYLOAD_BYTES) return json({ error: 'payload_too_large' }, 413);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400);
  }

  const ingestKey = typeof body?.ingest_key === 'string' ? body.ingest_key.trim() : '';
  if (!ingestKey) return json({ error: 'ingest_key_required' }, 400);

  const supabase = adminClient();
  if (!supabase) return json({ error: 'backend_unavailable' }, 503);

  const { data: device, error: devErr } = await supabase
    .from('iot_devices')
    .select('id, owner_id, organization_id, plot_id, vendor, model, status')
    .eq('ingest_key', ingestKey)
    .maybeSingle();

  if (devErr) return json({ error: 'lookup_failed' }, 500);
  if (!device) return json({ error: 'unknown_device' }, 401);
  if (device.status !== 'active') return json({ error: 'device_inactive' }, 403);

  const readings = Array.isArray(body?.readings) ? body.readings : [body];
  if (readings.length === 0 || readings.length > MAX_BATCH) {
    return json({ error: 'batch_size_invalid' }, 400);
  }

  const rows = readings.map((r: any) => ({
    device_id: device.id,
    owner_id: device.owner_id,
    organization_id: device.organization_id,
    plot_id: device.plot_id,
    recorded_at: typeof r?.recorded_at === 'string' ? r.recorded_at : new Date().toISOString(),
    metrics: (r?.metrics && typeof r.metrics === 'object') ? r.metrics : {},
    raw_payload: r?.raw ?? null,
    vendor: typeof r?.vendor === 'string' ? r.vendor : device.vendor,
    model: typeof r?.model === 'string' ? r.model : device.model,
    rssi: Number.isFinite(Number(r?.rssi)) ? Math.trunc(Number(r.rssi)) : null,
    snr: Number.isFinite(Number(r?.snr)) ? Number(r.snr) : null,
    battery_pct: Number.isFinite(Number(r?.battery_pct)) ? Number(r.battery_pct) : null,
    seq: Number.isFinite(Number(r?.seq)) ? Math.trunc(Number(r.seq)) : null,
  }));

  const { error: insErr } = await supabase
    .from('device_telemetry')
    .upsert(rows, { onConflict: 'device_id,seq', ignoreDuplicates: true });

  if (insErr) return json({ error: 'insert_failed' }, 500);

  await supabase
    .from('iot_devices')
    .update({ last_seen_at: new Date().toISOString() })
    .eq('id', device.id);

  return json({ accepted: rows.length });
});
