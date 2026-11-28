/**
 * Client for the `copernicus-statistics` Edge Function.
 *
 * The edge function holds Sentinel Hub credentials server-side and returns
 * pre-computed yearly zonal statistics (NDVI → canopy approximation) for a
 * WGS84 polygon. It never transfers raw rasters.
 *
 * Honest contract:
 * - `{ configured: false }` or any error → caller MUST stay in the
 *   deterministic/indicative path. Live stats are never fabricated client-side.
 */

import { invokeAuthedFunction } from '../supabase';
import type { ObservationMetrics } from './copernicusService';

export interface CopernicusLiveStats {
  baseline: ObservationMetrics;
  current: ObservationMetrics;
  intervals: number;
  rawRasterDownloaded: false;
}

export type CopernicusFetchResult =
  | { status: 'live'; stats: CopernicusLiveStats }
  | { status: 'unconfigured' }
  | { status: 'error'; message: string };

export async function fetchLiveCopernicusStats(
  coordinates: [number, number][],
  parcelId?: string
): Promise<CopernicusFetchResult> {
  const { data, error } = await invokeAuthedFunction<{
    configured?: boolean;
    baseline?: ObservationMetrics;
    current?: ObservationMetrics;
    intervals?: number;
    error?: string;
    detail?: string;
  }>('copernicus-statistics', {
    body: { coordinates, parcelId },
  });

  if (error) {
    return { status: 'error', message: error.message ?? 'invoke_failed' };
  }
  if (!data?.configured) {
    return { status: 'unconfigured' };
  }
  if (!data.baseline || !data.current) {
    return { status: 'error', message: data.error ?? data.detail ?? 'incomplete_stats' };
  }
  return {
    status: 'live',
    stats: {
      baseline: data.baseline,
      current: data.current,
      intervals: data.intervals ?? 0,
      rawRasterDownloaded: false,
    },
  };
}
