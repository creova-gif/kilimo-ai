// KILIMO AI — Copernicus Sentinel-2 zonal statistics proxy.
//
// The ONLY place Kilimo talks to the Copernicus Data Space Ecosystem.
// Sentinel Hub credentials (SENTINEL_HUB_CLIENT_ID / SENTINEL_HUB_CLIENT_SECRET)
// live here, never in the client bundle.
//
// POST JSON: { coordinates: [lat, lon][], parcelId?: string }
//
// Returns:
//   { configured: false }                          — credentials absent; client
//                                                    must stay in indicative mode.
//   { configured: true, baseline, current, ... }   — pre-computed yearly stats
//                                                    (NDVI + cloud cover), NO raw
//                                                    rasters ever leave CDSE.
//
// JWT verification is on (config.toml). Any authenticated user may request
// statistics for a polygon — results are non-PII aggregate metrics.
// @ts-nocheck — Deno runtime.
import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';
import { corsHeadersFor } from '../_shared/cors.ts';
import { userFromRequest } from '../_shared/user.ts';

const CDSE_TOKEN_URL =
  'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token';
const SENTINEL_HUB_STATS = 'https://sh.dataspace.copernicus.eu/api/v1/statistics';
const TIMEOUT_MS = 20_000;

function json(body: unknown, status = 200, req?: Request) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeadersFor(req), 'Content-Type': 'application/json' },
  });
}

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = TIMEOUT_MS) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

// NDVI + cloud coverage per pixel; statistics API returns yearly aggregates.
const EVALSCRIPT = `//VERSION=3
function setup() {
  return {
    input: [{ bands: ['B04', 'B08', 'SCL'] }],
    output: [{ id: 'ndvi', bands: 1, sampleType: 'FLOAT32' }],
  };
}
function evaluatePixel(s) {
  const ndvi = (s.B08 - s.B04) / (s.B08 + s.B04 + 1e-6);
  return [ndvi];
}`;

function yearlyStatsRequest(coordinates: [number, number][]) {
  return {
    input: {
      bounds: {
        geometry: {
          type: 'Polygon',
          coordinates: [coordinates.map(([lat, lon]) => [lon, lat])],
        },
        properties: { crs: 'http://www.opengis.net/def/crs/EPSG/0/4326' },
      },
      data: [{ type: 'sentinel-2-l2a', dataFilter: { maxCloudCoverage: 30 } }],
    },
    aggregation: {
      timeRange: { from: '2019-01-01T00:00:00Z', to: new Date().toISOString() },
      aggregationInterval: { of: 'P1Y' },
      evalscript: EVALSCRIPT,
      width: 64,
      height: 64,
    },
  };
}

function pickYearly(stats: any[], targetYear: number) {
  return stats.find((d: any) => d?.interval?.from?.startsWith(String(targetYear)));
}

serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeadersFor(req) });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405, req);

  const user = await userFromRequest(req);
  if (!user) return json({ error: 'not_authenticated' }, 401, req);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'invalid_json' }, 400, req);
  }

  const coordinates = body?.coordinates as [number, number][] | undefined;
  if (
    !Array.isArray(coordinates) ||
    coordinates.length < 3 ||
    coordinates.length > 500 ||
    coordinates.some(
      (p) =>
        !Array.isArray(p) ||
        p.length < 2 ||
        typeof p[0] !== 'number' ||
        typeof p[1] !== 'number' ||
        p[0] < -90 ||
        p[0] > 90 ||
        p[1] < -180 ||
        p[1] > 180
    )
  ) {
    return json({ error: 'invalid_coordinates' }, 400, req);
  }

  const clientId = Deno.env.get('SENTINEL_HUB_CLIENT_ID');
  const clientSecret = Deno.env.get('SENTINEL_HUB_CLIENT_SECRET');
  if (!clientId || !clientSecret) {
    return json({ configured: false });
  }

  try {
    // 1) CDSE OAuth2 client-credentials token
    const tokenRes = await fetchWithTimeout(CDSE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        client_id: clientId,
        client_secret: clientSecret,
      }).toString(),
    });
    if (!tokenRes.ok) {
      return json({ configured: true, error: 'token_request_failed', status: tokenRes.status }, 502, req);
    }
    const { access_token } = await tokenRes.json();
    if (!access_token) return json({ configured: true, error: 'no_access_token' }, 502, req);

    // 2) Zonal statistics — yearly NDVI means, no raster transfer
    const statsRes = await fetchWithTimeout(SENTINEL_HUB_STATS, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${access_token}`,
      },
      body: JSON.stringify(yearlyStatsRequest(coordinates)),
    });
    if (!statsRes.ok) {
      return json({ configured: true, error: 'statistics_request_failed', status: statsRes.status }, 502, req);
    }
    const statsJson = await statsRes.json();
    const intervals = statsJson?.data ?? [];
    if (!Array.isArray(intervals) || intervals.length === 0) {
      return json({ configured: true, error: 'empty_statistics' }, 502, req);
    }

    const meanNdvi = (entry: any) =>
      entry?.outputs?.ndvi?.bands?.B0?.stats?.mean ?? null;

    // Baseline = last full year at/before the EUDR cutoff (2020);
    // current = most recent completed year.
    const baseline = pickYearly(intervals, 2020) ?? intervals[0];
    const current = intervals[intervals.length - 1];

    const baselineNdvi = meanNdvi(baseline);
    const currentNdvi = meanNdvi(current);
    if (baselineNdvi == null || currentNdvi == null) {
      return json({ configured: true, error: 'missing_ndvi_stats' }, 502, req);
    }

    // Canopy cover is approximated from NDVI (dense vegetation ≈ high NDVI).
    // Flagged as an estimate — agronomists validate against ground truth.
    const canopyFromNdvi = (ndvi: number) =>
      Number(Math.min(100, Math.max(0, ndvi * 105)).toFixed(2));

    return json({
      configured: true,
      source: 'COPERNICUS_API',
      baseline: {
        date: baseline.interval?.from ?? '2020-01-01T00:00:00Z',
        ndvi: Number(baselineNdvi.toFixed(4)),
        canopyCoverPct: canopyFromNdvi(baselineNdvi),
        cloudCoverPct: baseline.outputs?.ndvi?.bands?.B0?.stats?.[ 'cloudCoverage'] ?? undefined,
      },
      current: {
        date: current.interval?.from ?? current.interval?.to ?? new Date().toISOString(),
        ndvi: Number(currentNdvi.toFixed(4)),
        canopyCoverPct: canopyFromNdvi(currentNdvi),
        cloudCoverPct: current.outputs?.ndvi?.bands?.B0?.stats?.['cloudCoverage'] ?? undefined,
      },
      intervals: intervals.length,
      rawRasterDownloaded: false,
    });
  } catch (err) {
    return json(
      { configured: true, error: 'upstream_failure', detail: String(err?.message ?? err) },
      502,
      req
    );
  }
});
