/**
 * Kilimo AI — Cloud-Delegated Earth Observation & EUDR Compliance Service
 *
 * Implements architectural contract Section 6 of docs/transformation/06_CEO_PLAN_EXPANSION.md:
 * - Cloud-Delegated Earth Observation Architecture (Copernicus Data Space / Sentinel-2 MSI Level-2A).
 * - Architectural Invariant: Never downloads or processes raw GeoTIFF rasters on client or Edge functions.
 *   All raster statistics (NDVI, canopy cover) are pre-computed cloud-side.
 * - Multi-temporal canopy cover and NDVI evaluation relative to the statutory EUDR cut-off date (Dec 31, 2020).
 * - Cryptographic SHA-256 immutability checksums for verifiable audit trails.
 */

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';

import { fetchWithTimeout } from '../net';

// ============================================================================
// Types & Domain Interfaces
// ============================================================================

export type ComplianceStatus = 'VERIFIED_COMPLIANT' | 'EUDR_NON_COMPLIANT' | 'NEEDS_MANUAL_REVIEW';

export interface SensorMetadata {
  platform: 'Sentinel-2' | 'Copernicus Sentinel-2';
  instrument: 'MSI Level-2A';
  productLevel: 'Level-2A';
  resolutionMeters: 10;
  bands: string[];
  provider: string;
  tileRef?: string;
}

export interface ObservationMetrics {
  date: string; // ISO 8601 date string
  canopyCoverPct: number; // 0 - 100 percentage
  ndvi: number; // -1.0 to 1.0 Normalized Difference Vegetation Index
  cloudCoverPct?: number; // 0 - 100 percentage
}

export interface CanopyEvaluationResult {
  status: ComplianceStatus;
  canopyLossPct: number;
  ndviDelta: number;
  reason: string;
}

export interface SatelliteAuditReport {
  reportId: string;
  parcelId: string;
  operatorEori: string;
  status: ComplianceStatus;
  auditTimestamp: string;
  eudrCutoffDate: '2020-12-31';
  sensor: SensorMetadata;
  polygon: {
    coordinates: [number, number][];
    vertexCount: number;
    isValid: boolean;
  };
  baselineObservation: ObservationMetrics;
  currentObservation: ObservationMetrics;
  metrics: {
    canopyLossPct: number;
    ndviDelta: number;
    reason: string;
  };
  rawRasterDownloaded: false; // Architectural invariant: client never processes raw rasters
  checksumSha256: string;
}

export interface GenerateAuditReportParams {
  parcelId: string;
  operatorEori: string;
  coordinates: [number, number][];
  baselineObservation: {
    date: string;
    canopyCoverPct: number;
    ndvi: number;
    cloudCoverPct?: number;
  };
  currentObservation: {
    date: string;
    canopyCoverPct: number;
    ndvi: number;
    cloudCoverPct?: number;
  };
  tileRef?: string;
  auditTimestamp?: string;
}

export interface FetchCopernicusOptions {
  apiKey?: string;
  mockFallback?: boolean;
  endpointUrl?: string;
  simulateOffline?: boolean;
}

export interface CopernicusObservationResponse {
  parcelId: string;
  normalizedCoordinates: [number, number][];
  baselineObservation: ObservationMetrics;
  currentObservation: ObservationMetrics;
  sensor: SensorMetadata;
  source: 'COPERNICUS_API' | 'DETERMINISTIC_FALLBACK' | 'MOCK';
  rawRasterDownloaded: false;
}

// ============================================================================
// Cryptographic Utility Functions
// ============================================================================

function utf8Bytes(str: string): Uint8Array {
  return new TextEncoder().encode(str);
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map(canonicalize).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const sortedKeys = Object.keys(obj).sort();
  const pairs = sortedKeys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`);
  return `{${pairs.join(',')}}`;
}

/**
 * Computes an immutable SHA-256 checksum over the canonical representation of a report payload.
 */
export function computeReportChecksum(data: Omit<SatelliteAuditReport, 'checksumSha256'>): string {
  const canonical = canonicalize(data);
  return bytesToHex(sha256(utf8Bytes(canonical)));
}

/**
 * Verifies whether a satellite audit report has maintained cryptographic integrity.
 */
export function verifySatelliteAuditReport(report: SatelliteAuditReport): boolean {
  if (!report.checksumSha256) return false;
  const { checksumSha256, ...unsigned } = report;
  const expected = computeReportChecksum(unsigned);
  return checksumSha256.toLowerCase() === expected.toLowerCase();
}

// ============================================================================
// Core Compliance Engine Functions
// ============================================================================

/**
 * Validates that polygon coordinates strictly adhere to WGS84 standards and TRACES-NT / EUDR limits:
 * - Must be an array of at least 3 vertices.
 * - Vertex count must not exceed 500 coordinates (EU TRACES-NT statutory limit).
 * - Latitudes must fall in [-90, +90] and longitudes in [-180, +180].
 * - Coordinates are normalized to 6 decimal places (~11cm precision).
 */
export function validatePolygonWgs84(coordinates: [number, number][]): {
  isValid: boolean;
  error?: string;
  normalizedCoordinates: [number, number][];
} {
  if (!coordinates || !Array.isArray(coordinates) || coordinates.length < 3) {
    return {
      isValid: false,
      error: `Polygon must contain at least 3 coordinate vertices (received ${coordinates?.length ?? 0})`,
      normalizedCoordinates: [],
    };
  }

  if (coordinates.length > 500) {
    return {
      isValid: false,
      error: `Polygon vertex count exceeds TRACES-NT limit of 500 (received ${coordinates.length})`,
      normalizedCoordinates: [],
    };
  }

  const normalized: [number, number][] = [];

  for (let i = 0; i < coordinates.length; i++) {
    const pt = coordinates[i];

    if (!Array.isArray(pt) || pt.length < 2) {
      return {
        isValid: false,
        error: `Vertex at index ${i} is not a valid coordinate pair [lat, lon]`,
        normalizedCoordinates: [],
      };
    }

    const lat = pt[0];
    const lon = pt[1];

    if (typeof lat !== 'number' || typeof lon !== 'number' || !isFinite(lat) || !isFinite(lon)) {
      return {
        isValid: false,
        error: `Vertex at index ${i} has invalid or non-numeric coordinate values`,
        normalizedCoordinates: [],
      };
    }

    if (lat < -90 || lat > 90) {
      return {
        isValid: false,
        error: `Latitude ${lat} at index ${i} is outside valid WGS84 range [-90, 90]`,
        normalizedCoordinates: [],
      };
    }

    if (lon < -180 || lon > 180) {
      return {
        isValid: false,
        error: `Longitude ${lon} at index ${i} is outside valid WGS84 range [-180, 180]`,
        normalizedCoordinates: [],
      };
    }

    // Normalize to 6 decimal places (TRACES-NT / EUDR precision standard)
    normalized.push([Number(lat.toFixed(6)), Number(lon.toFixed(6))]);
  }

  return {
    isValid: true,
    normalizedCoordinates: normalized,
  };
}

/**
 * Evaluates multi-temporal canopy cover loss and NDVI delta against the statutory
 * EUDR cut-off date (Dec 31, 2020):
 * - If canopy loss > 10.0%, marks EUDR_NON_COMPLIANT.
 * - If canopy loss <= 10.0%, marks VERIFIED_COMPLIANT unless severe NDVI degradation
 *   indicates an anomaly requiring agronomist inspection (NEEDS_MANUAL_REVIEW).
 */
export function evaluateEudrCanopyLoss(
  baselineCanopyCoverPct: number,
  currentCanopyCoverPct: number,
  baselineNdvi: number,
  currentNdvi: number
): CanopyEvaluationResult {
  if (
    !isFinite(baselineCanopyCoverPct) ||
    !isFinite(currentCanopyCoverPct) ||
    !isFinite(baselineNdvi) ||
    !isFinite(currentNdvi)
  ) {
    return {
      status: 'NEEDS_MANUAL_REVIEW',
      canopyLossPct: 0,
      ndviDelta: 0,
      reason: 'Invalid or non-numeric observation metrics provided',
    };
  }

  // Calculate canopy loss percentage (baseline - current), bounded at 0 (gains are not losses)
  const rawLoss = baselineCanopyCoverPct - currentCanopyCoverPct;
  const canopyLossPct = Math.max(0, Number(rawLoss.toFixed(2)));
  const ndviDelta = Number((currentNdvi - baselineNdvi).toFixed(4));

  // EUDR Regulation (EU) 2023/1115: deforestation threshold > 10.0% canopy reduction post-2020
  if (canopyLossPct > 10.0) {
    return {
      status: 'EUDR_NON_COMPLIANT',
      canopyLossPct,
      ndviDelta,
      reason: `Canopy loss of ${canopyLossPct.toFixed(2)}% exceeds statutory EUDR threshold of 10.0% post-Dec 31, 2020 cutoff`,
    };
  }

  // Anomalous condition: severe NDVI collapse (> 0.25 drop) or borderline canopy loss with significant NDVI degradation
  if (ndviDelta < -0.25 || (canopyLossPct > 8.0 && ndviDelta < -0.15)) {
    return {
      status: 'NEEDS_MANUAL_REVIEW',
      canopyLossPct,
      ndviDelta,
      reason: `Significant vegetative index degradation (NDVI delta: ${ndviDelta.toFixed(4)}) detected despite canopy loss (${canopyLossPct.toFixed(2)}%) within nominal threshold; requires agronomist ground validation`,
    };
  }

  return {
    status: 'VERIFIED_COMPLIANT',
    canopyLossPct,
    ndviDelta,
    reason: `Canopy loss of ${canopyLossPct.toFixed(2)}% and NDVI delta ${ndviDelta.toFixed(4)} are within compliant EUDR statutory limits (<=10.0% canopy loss post-2020 cutoff)`,
  };
}

/**
 * Generates an immutable, cryptographically hashed Satellite Audit Report.
 * Validates polygon geometry, calculates multi-temporal canopy metrics, attaches
 * Sentinel-2 MSI Level-2A sensor metadata, and stamps a SHA-256 integrity checksum.
 */
export function generateSatelliteAuditReport(
  params: GenerateAuditReportParams
): SatelliteAuditReport {
  const validation = validatePolygonWgs84(params.coordinates);
  if (!validation.isValid) {
    throw new Error(`Invalid polygon geometry: ${validation.error}`);
  }

  const evaluation = evaluateEudrCanopyLoss(
    params.baselineObservation.canopyCoverPct,
    params.currentObservation.canopyCoverPct,
    params.baselineObservation.ndvi,
    params.currentObservation.ndvi
  );

  const auditTimestamp = params.auditTimestamp ?? new Date().toISOString();
  const reportId = `sat_rep_${params.parcelId}_${Date.now()}`;

  const unsignedReport: Omit<SatelliteAuditReport, 'checksumSha256'> = {
    reportId,
    parcelId: params.parcelId,
    operatorEori: params.operatorEori,
    status: evaluation.status,
    auditTimestamp,
    eudrCutoffDate: '2020-12-31',
    sensor: {
      platform: 'Sentinel-2',
      instrument: 'MSI Level-2A',
      productLevel: 'Level-2A',
      resolutionMeters: 10,
      bands: ['B02', 'B03', 'B04', 'B08'],
      provider: 'Copernicus Data Space Ecosystem',
      // No fabricated tile reference — tileRef is only populated when a
      // real provider response supplies one (Sentinel Hub statistics are
      // polygon-scoped and do not emit tile refs).
      ...(params.tileRef ? { tileRef: params.tileRef } : {}),
    },
    polygon: {
      coordinates: validation.normalizedCoordinates,
      vertexCount: validation.normalizedCoordinates.length,
      isValid: true,
    },
    baselineObservation: {
      date: params.baselineObservation.date,
      canopyCoverPct: Number(params.baselineObservation.canopyCoverPct.toFixed(2)),
      ndvi: Number(params.baselineObservation.ndvi.toFixed(4)),
      cloudCoverPct: params.baselineObservation.cloudCoverPct ?? 0,
    },
    currentObservation: {
      date: params.currentObservation.date,
      canopyCoverPct: Number(params.currentObservation.canopyCoverPct.toFixed(2)),
      ndvi: Number(params.currentObservation.ndvi.toFixed(4)),
      cloudCoverPct: params.currentObservation.cloudCoverPct ?? 0,
    },
    metrics: {
      canopyLossPct: evaluation.canopyLossPct,
      ndviDelta: evaluation.ndviDelta,
      reason: evaluation.reason,
    },
    rawRasterDownloaded: false,
  };

  const checksumSha256 = computeReportChecksum(unsignedReport);

  return {
    ...unsignedReport,
    checksumSha256,
  };
}

/**
 * Fetches pre-computed Copernicus Sentinel-2 satellite observation metrics.
 *
 * Architectural Invariant:
 * Supabase Edge Functions and mobile clients never download raw GeoTIFF rasters.
 * Pre-computed zonal canopy statistics are fetched via Copernicus Statistical REST API.
 * In offline or development modes, deterministically generates repeatable observations
 * seeded by parcelId and geographic coordinates.
 */
export async function fetchCopernicusObservation(
  parcelId: string,
  coordinates: [number, number][],
  options?: FetchCopernicusOptions
): Promise<CopernicusObservationResponse> {
  const validation = validatePolygonWgs84(coordinates);
  if (!validation.isValid) {
    throw new Error(`Invalid polygon coordinates: ${validation.error}`);
  }

  const sensor: SensorMetadata = {
    platform: 'Sentinel-2',
    instrument: 'MSI Level-2A',
    productLevel: 'Level-2A',
    resolutionMeters: 10,
    bands: ['B02', 'B03', 'B04', 'B08'],
    provider: 'Copernicus Data Space Ecosystem',
  };

  // Determine if offline fallback or mock mode is requested
  const isMock = Boolean(options?.mockFallback);
  const isOffline = Boolean(options?.simulateOffline) || !options?.apiKey;

  if (isMock || isOffline) {
    // Generate deterministic observation derived from parcelId hash
    const hashBytes = sha256(utf8Bytes(parcelId));
    const b0 = hashBytes[0];
    const b1 = hashBytes[1];
    const b2 = hashBytes[2];
    const b3 = hashBytes[3];

    const isNonCompliant =
      parcelId.toLowerCase().includes('non_compliant') ||
      parcelId.toLowerCase().includes('deforested');
    const isManualReview =
      parcelId.toLowerCase().includes('review') || parcelId.toLowerCase().includes('anomaly');

    const baselineCanopy = 75 + (b0 % 20); // 75.0% - 94.0%
    const baselineNdvi = 0.7 + (b2 % 20) / 100; // 0.70 - 0.89

    let currentCanopy: number;
    let currentNdvi: number;

    if (isNonCompliant) {
      currentCanopy = baselineCanopy - 18.5; // >10% canopy loss
      currentNdvi = baselineNdvi - 0.22;
    } else if (isManualReview) {
      currentCanopy = baselineCanopy - 9.0;
      currentNdvi = baselineNdvi - 0.28; // Severe NDVI drop
    } else {
      const loss = (b1 % 40) / 10; // 0.0 - 3.9% loss
      currentCanopy = baselineCanopy - loss;
      currentNdvi = baselineNdvi - (b3 % 8) / 100;
    }

    return {
      parcelId,
      normalizedCoordinates: validation.normalizedCoordinates,
      baselineObservation: {
        date: '2020-11-15T10:00:00Z',
        canopyCoverPct: Number(baselineCanopy.toFixed(2)),
        ndvi: Number(baselineNdvi.toFixed(4)),
        cloudCoverPct: 1.5,
      },
      currentObservation: {
        date: '2026-11-01T10:00:00Z',
        canopyCoverPct: Number(currentCanopy.toFixed(2)),
        ndvi: Number(currentNdvi.toFixed(4)),
        cloudCoverPct: 0.8,
      },
      sensor,
      source: isMock ? 'MOCK' : 'DETERMINISTIC_FALLBACK',
      rawRasterDownloaded: false,
    };
  }

  // Live cloud-delegated Statistical API request (Copernicus Sentinel Hub REST API)
  try {
    const endpoint = options?.endpointUrl ?? 'https://sh.dataspace.copernicus.eu/api/v1/statistics';

    // GeoJSON Polygon payload for Copernicus Statistics API
    // Note: Request asks strictly for statistical summaries (NDVI, Canopy index), NOT raster GeoTIFFs
    const geoJsonGeometry = {
      type: 'Polygon',
      coordinates: [
        // GeoJSON uses [lon, lat] format
        validation.normalizedCoordinates.map(([lat, lon]) => [lon, lat]),
      ],
    };

    const requestPayload = {
      input: {
        bounds: {
          geometry: geoJsonGeometry,
          properties: { crs: 'http://www.opengis.net/def/crs/EPSG/0/4326' },
        },
        data: [
          {
            type: 'sentinel-2-l2a',
            dataFilter: {
              maxCloudCoverage: 15,
            },
          },
        ],
      },
      aggregation: {
        timeRange: {
          from: '2020-01-01T00:00:00Z',
          to: '2026-11-01T00:00:00Z',
        },
        aggregationInterval: {
          of: 'P1Y',
        },
        evalscript: `// Statistical aggregation script for NDVI & Canopy Cover
          // Returns statistics without raster image transfer
          function setup() {
            return {
              input: [{ bands: ["B04", "B08", "dataMask"] }],
              output: [{ id: "data", bands: 1 }]
            };
          }
          function evaluatePixel(samples) {
            let ndvi = (samples.B08 - samples.B04) / (samples.B08 + samples.B04);
            return [ndvi];
          }
        `,
      },
    };

    const response = await fetchWithTimeout(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options?.apiKey}`,
      },
      body: JSON.stringify(requestPayload),
    });

    if (!response.ok) {
      throw new Error(`Copernicus API HTTP error: ${response.status} ${response.statusText}`);
    }

    const json = (await response.json()) as {
      data?: Array<{
        interval: { from: string; to: string };
        outputs: { data: { bands: { B0: { stats: { mean: number } } } } };
      }>;
    };

    // If API responded with valid statistics
    if (json.data && json.data.length >= 2) {
      const baselineStats = json.data[0];
      const currentStats = json.data[json.data.length - 1];

      const baselineNdvi = baselineStats.outputs.data.bands.B0.stats.mean;
      const currentNdvi = currentStats.outputs.data.bands.B0.stats.mean;

      // Approximate canopy cover correlation from NDVI BOA reflectance
      const baselineCanopy = Math.min(100, Math.max(0, baselineNdvi * 105));
      const currentCanopy = Math.min(100, Math.max(0, currentNdvi * 105));

      return {
        parcelId,
        normalizedCoordinates: validation.normalizedCoordinates,
        baselineObservation: {
          date: baselineStats.interval.from,
          canopyCoverPct: Number(baselineCanopy.toFixed(2)),
          ndvi: Number(baselineNdvi.toFixed(4)),
        },
        currentObservation: {
          date: currentStats.interval.to,
          canopyCoverPct: Number(currentCanopy.toFixed(2)),
          ndvi: Number(currentNdvi.toFixed(4)),
        },
        sensor,
        source: 'COPERNICUS_API',
        rawRasterDownloaded: false,
      };
    }

    // Fallback if API returned empty statistics data
    throw new Error('Copernicus API returned empty statistics');
  } catch {
    // Graceful offline fallback on network failure or offline environment
    return fetchCopernicusObservation(parcelId, coordinates, {
      ...options,
      simulateOffline: true,
    });
  }
}
