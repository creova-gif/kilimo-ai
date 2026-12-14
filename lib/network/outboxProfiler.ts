/**
 * Kilimo AI — Offline Outbox Profiler & Bandwidth Benchmarking Engine
 *
 * Benchmarks transactional outbox payloads and airtime consumption across
 * Sub-Saharan rural connectivity constraints (2G EDGE, 3G Rural, 4G Urban, Zero-Coverage).
 * Enforces strict 25KB maximum batch size budget for reliable 2G EDGE synchronization.
 */

import {
  FieldNetworkSimulator,
  NETWORK_PROFILES,
  NetworkProfileType,
  NetworkProfile,
} from './fieldNetworkSimulator';

export const MAX_2G_BANDWIDTH_BUDGET_BYTES = 25000; // 25 KB constraint for 2G EDGE reliability

export interface BandwidthBudgetResult {
  withinBudget: boolean;
  batchBytes: number;
  maxBudgetBytes: number;
  usagePercentage: number;
  excessBytes: number;
  compressionSuggestions: string[];
}

export interface ItemBenchmarkResult {
  id: string;
  payloadBytes: number;
  success: boolean;
  attempts: number;
  durationMs: number;
  transferTimeMs: number;
  latencyMs: number;
  error?: string;
}

export interface OutboxBenchmarkReport {
  profileType: NetworkProfileType;
  profileLabel: string;
  totalItems: number;
  totalBytes: number;
  totalTransferTimeMs: number;
  totalLatencyMs: number;
  totalDurationMs: number;
  packetsDropped: number;
  retriesRequired: number;
  successfulItems: number;
  failedItems: number;
  totalAirtimeCostKes: number;
  budgetCheck: BandwidthBudgetResult;
  itemResults: ItemBenchmarkResult[];
}

export interface BenchmarkOptions {
  maxRetries?: number;
  simulator?: FieldNetworkSimulator;
  forcedFailure?: boolean;
  deterministic?: boolean; // When true, disables random jitter/drops for deterministic testing
}

/**
 * Accurately measures exact byte size of JSON payloads, buffers, strings, and primitives.
 * Operates cross-platform (Node, React Native, Browser) using TextEncoder or Buffer.
 */
export function measurePayloadSizeBytes(payload: any): number {
  if (payload === null || payload === undefined) {
    return 0;
  }

  if (typeof payload === 'string') {
    if (typeof Buffer !== 'undefined') {
      return Buffer.byteLength(payload, 'utf8');
    }
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(payload).length;
    }
    // Fallback UTF-8 byte counter
    return unescape(encodeURIComponent(payload)).length;
  }

  if (
    payload instanceof Uint8Array ||
    (typeof Buffer !== 'undefined' && Buffer.isBuffer(payload))
  ) {
    return payload.byteLength || (payload as any).length || 0;
  }

  if (payload instanceof ArrayBuffer) {
    return payload.byteLength;
  }

  if (typeof payload === 'number' || typeof payload === 'boolean') {
    return String(payload).length;
  }

  if (typeof payload === 'object') {
    try {
      const json = JSON.stringify(payload);
      return measurePayloadSizeBytes(json);
    } catch {
      return 0;
    }
  }

  return 0;
}

/**
 * Asserts whether an outbox sync batch stays within the 25KB budget constraint
 * for rural 2G EDGE networks. If exceeded, returns prioritized compression suggestions.
 */
export function verifyBandwidthBudget(
  batchBytesOrPayload: number | any,
  maxBudgetBytes: number = MAX_2G_BANDWIDTH_BUDGET_BYTES
): BandwidthBudgetResult {
  const batchBytes =
    typeof batchBytesOrPayload === 'number'
      ? batchBytesOrPayload
      : measurePayloadSizeBytes(batchBytesOrPayload);
  const withinBudget = batchBytes <= maxBudgetBytes;
  const excessBytes = withinBudget ? 0 : batchBytes - maxBudgetBytes;
  const usagePercentage = maxBudgetBytes > 0 ? (batchBytes / maxBudgetBytes) * 100 : 0;

  const suggestions: string[] = [];

  if (!withinBudget) {
    suggestions.push(
      'Compress JSON keys using compact abbreviation maps (e.g., "cr_at" instead of "createdAt", "gw" instead of "grossWeightKg").'
    );
    suggestions.push(
      'Strip high-resolution base64 media and defer image synchronization until high-speed Wi-Fi or 4G coverage is detected.'
    );
    suggestions.push(
      `Chunk outbox queue into split batch payloads not exceeding ${Math.round(maxBudgetBytes / 1000)}KB per HTTP request.`
    );
    suggestions.push(
      'Apply gzip/deflate compression or Protocol Buffers binary serialization before network egress.'
    );
    suggestions.push(
      'Use delta-encoding: transmit only changed fields rather than full entity snapshots.'
    );
  }

  return {
    withinBudget,
    batchBytes,
    maxBudgetBytes,
    usagePercentage: Math.round(usagePercentage * 10) / 10,
    excessBytes,
    compressionSuggestions: suggestions,
  };
}

/**
 * Benchmarks outbox items transmission through a simulated rural network profile.
 * Simulates latency, transmission delay based on bandwidth kbps, packet drops, and retries.
 */
export async function benchmarkOutboxSync(
  items: any[],
  profileType: NetworkProfileType,
  options: BenchmarkOptions = {}
): Promise<OutboxBenchmarkReport> {
  const profile: NetworkProfile = NETWORK_PROFILES[profileType];
  const maxRetries = options.maxRetries ?? 3;
  const sim = options.simulator || new FieldNetworkSimulator(profileType);

  if (options.forcedFailure !== undefined) {
    sim.setForcedFailure(options.forcedFailure);
  }

  if (options.deterministic) {
    // If deterministic mode requested, override jitter and packet loss to 0
    (sim as any)._activeProfile = {
      ...profile,
      latencyJitterMs: 0,
      packetLossRate: 0,
    };
  }

  let totalBytes = 0;
  let totalTransferTimeMs = 0;
  let totalLatencyMs = 0;
  let packetsDropped = 0;
  let retriesRequired = 0;
  let successfulItems = 0;
  let failedItems = 0;
  let totalAirtimeCostKes = 0;

  const itemResults: ItemBenchmarkResult[] = [];

  for (let i = 0; i < items.length; i++) {
    const rawItem = items[i];
    const itemId = rawItem?.id || `item_${i + 1}`;
    const itemBytes = measurePayloadSizeBytes(rawItem);
    totalBytes += itemBytes;

    if (profileType === 'OFFLINE' || options.forcedFailure) {
      // Direct drop under OFFLINE: no cellular network available
      const execResult = await sim.executeRequest(async () => rawItem, itemBytes);
      packetsDropped += 1;
      failedItems += 1;

      itemResults.push({
        id: itemId,
        payloadBytes: itemBytes,
        success: false,
        attempts: 1,
        durationMs: 0,
        transferTimeMs: 0,
        latencyMs: 0,
        error: execResult.error || 'NETWORK_UNREACHABLE',
      });
      continue;
    }

    let attempts = 0;
    let itemSuccess = false;
    let itemDurationMs = 0;
    let itemTransferTimeMs = 0;
    let itemLatencyMs = 0;
    let lastError: string | undefined;

    // Retry loop for lossy networks
    while (attempts <= maxRetries && !itemSuccess) {
      attempts++;
      const execResult = await sim.executeRequest(async () => rawItem, itemBytes);

      itemLatencyMs += execResult.latencyMs;
      itemTransferTimeMs += execResult.transferTimeMs;
      itemDurationMs += execResult.latencyMs + execResult.transferTimeMs;

      if (execResult.success) {
        itemSuccess = true;
        const mb = itemBytes / (1024 * 1024);
        totalAirtimeCostKes += mb * profile.costPerMegabyteKes;
      } else {
        packetsDropped++;
        lastError = execResult.error;
        if (attempts <= maxRetries) {
          retriesRequired++;
        }
      }
    }

    totalTransferTimeMs += itemTransferTimeMs;
    totalLatencyMs += itemLatencyMs;

    if (itemSuccess) {
      successfulItems++;
    } else {
      failedItems++;
    }

    itemResults.push({
      id: itemId,
      payloadBytes: itemBytes,
      success: itemSuccess,
      attempts,
      durationMs: itemDurationMs,
      transferTimeMs: itemTransferTimeMs,
      latencyMs: itemLatencyMs,
      error: itemSuccess ? undefined : lastError,
    });
  }

  const budgetCheck = verifyBandwidthBudget(totalBytes);

  return {
    profileType,
    profileLabel: profile.label,
    totalItems: items.length,
    totalBytes,
    totalTransferTimeMs,
    totalLatencyMs,
    totalDurationMs: totalTransferTimeMs + totalLatencyMs,
    packetsDropped,
    retriesRequired,
    successfulItems,
    failedItems,
    totalAirtimeCostKes: Math.round(totalAirtimeCostKes * 10000) / 10000,
    budgetCheck,
    itemResults,
  };
}

// ─── Standardized Test Payloads for Kilimo AI Field Benchmarks ────────────────

/**
 * Standard coffee/tea collection center digital scale ticket payload (~450 bytes)
 */
export const SAMPLE_SCALE_TICKET_PAYLOAD = {
  id: 'ticket_othaya_9821',
  type: 'enterprise_delivery',
  coopId: 'coop_othaya_farmers',
  stationId: 'station_gatugi_02',
  farmerId: 'farmer_ke_4021',
  farmerName: 'Eunice Wanjiku',
  memberNumber: 'OTH-402',
  produceType: 'COFFEE_CHERRY',
  grade: 'A',
  grossWeightKg: 84.5,
  tareWeightKg: 2.1,
  netWeightKg: 82.4,
  unitPriceKes: 115.0,
  totalPayoutKes: 9476.0,
  scaleDeviceMac: 'DC:A6:32:89:12:FE',
  clerkAgroId: 'AGRO-CLERK-009',
  receiptChecksum: 'sha256_7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
  gps: {
    lat: -0.42152,
    lng: 36.95121,
    accuracyMeters: 4.2,
  },
  createdAt: '2026-11-10T14:22:00.000Z',
};

/**
 * Crop disease visual inference result payload (~1.8 KB)
 */
export const SAMPLE_SCAN_RESULT_PAYLOAD = {
  id: 'scan_res_coffee_rust_002',
  type: 'scan_result',
  crop: 'Coffee Arabica',
  diseaseDetected: 'Coffee Leaf Rust (Hemileia vastatrix)',
  confidence: 0.94,
  severity: 'MODERATE',
  actionUrgency: 'HIGH',
  recommendations: [
    'Apply copper oxychloride (Copper Nordox 75 WG) at 2kg/ha within 48 hours.',
    'Prune shade trees to improve canopy aeration and reduce relative humidity.',
    'Isolate affected block to prevent spore transmission across neighboring plots.',
  ],
  detections: [
    { label: 'rust_pustule', confidence: 0.96, bbox: [120, 80, 240, 190] },
    { label: 'chlorotic_spot', confidence: 0.91, bbox: [210, 180, 310, 290] },
  ],
  fieldLocation: {
    county: 'Nyeri',
    subCounty: 'Othaya',
    ward: 'Mahiga',
  },
  scannedAt: '2026-11-10T14:35:10.000Z',
};

/**
 * Oversized batch payload with redundant base64 image data simulating exceeding budget (>30KB)
 */
export const SAMPLE_OVERSIZED_BATCH_PAYLOAD = {
  id: 'batch_unoptimized_01',
  type: 'enterprise_bulk_sync',
  tickets: Array.from({ length: 15 }, (_, i) => ({
    ...SAMPLE_SCALE_TICKET_PAYLOAD,
    id: `ticket_bulk_${i}`,
    grossWeightKg: 50 + i * 2,
    netWeightKg: 48 + i * 2,
  })),
  rawImageThumbBase64: 'data:image/jpeg;base64,' + 'A'.repeat(28000), // ~28KB image bloat
};

/**
 * Generates an array of realistic outbox queue items for benchmarking.
 */
export function generateMockOutboxItems(count: number = 5): any[] {
  const templates = [
    SAMPLE_SCALE_TICKET_PAYLOAD,
    SAMPLE_SCAN_RESULT_PAYLOAD,
    {
      id: 'market_order_01',
      type: 'market_order',
      buyer: 'Mama Mboga Wholesale Ltd',
      crop: 'Tomato Anna F1',
      crates: 12,
      pricePerCrateKes: 1800,
      timestamp: new Date().toISOString(),
    },
    {
      id: 'task_complete_01',
      type: 'task_complete',
      taskType: 'CANOPY_PRUNING',
      blockId: 'block_03',
      completedBy: 'Peter K.',
      hoursSpent: 3.5,
      timestamp: new Date().toISOString(),
    },
  ];

  return Array.from({ length: count }, (_, idx) => {
    const template = templates[idx % templates.length];
    return {
      ...template,
      id: `${template.id}_${idx + 1}`,
    };
  });
}
