/**
 * RillField — Outbox Profiler & Bandwidth Benchmarking Test Suite
 *
 * Verifies exact byte calculation, 25KB budget constraint enforcement,
 * packet loss recovery and retries, and offline drop handling under rural connectivity profiles.
 */

import {
  measurePayloadSizeBytes,
  verifyBandwidthBudget,
  benchmarkOutboxSync,
  MAX_2G_BANDWIDTH_BUDGET_BYTES,
  SAMPLE_SCALE_TICKET_PAYLOAD,
  SAMPLE_SCAN_RESULT_PAYLOAD,
  SAMPLE_OVERSIZED_BATCH_PAYLOAD,
  generateMockOutboxItems,
} from '../lib/network/outboxProfiler';
import {
  FieldNetworkSimulator,
  NETWORK_PROFILES as _NETWORK_PROFILES,
} from '../lib/network/fieldNetworkSimulator';

describe('Outbox Profiler — Payload Size Measurement', () => {
  test('accurately measures null and undefined payloads as 0 bytes', () => {
    expect(measurePayloadSizeBytes(null)).toBe(0);
    expect(measurePayloadSizeBytes(undefined)).toBe(0);
  });

  test('accurately measures primitive strings and numbers', () => {
    expect(measurePayloadSizeBytes('')).toBe(0);
    expect(measurePayloadSizeBytes('RillField')).toBe(9);
    expect(measurePayloadSizeBytes('Kahawa ☕')).toBe(10); // '☕' is 3 UTF-8 bytes (E2 98 95)
    expect(measurePayloadSizeBytes(12345)).toBe(5);
    expect(measurePayloadSizeBytes(true)).toBe(4);
  });

  test('accurately measures binary buffers and typed arrays', () => {
    const uint8 = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(measurePayloadSizeBytes(uint8)).toBe(8);

    const buf = Buffer.from('Moshi Depot', 'utf8');
    expect(measurePayloadSizeBytes(buf)).toBe(11);

    const arrayBuffer = new ArrayBuffer(16);
    expect(measurePayloadSizeBytes(arrayBuffer)).toBe(16);
  });

  test('accurately measures JSON objects for real-world Kilimo payloads', () => {
    const ticketBytes = measurePayloadSizeBytes(SAMPLE_SCALE_TICKET_PAYLOAD);
    expect(ticketBytes).toBeGreaterThan(400);
    expect(ticketBytes).toBeLessThan(750);

    const scanBytes = measurePayloadSizeBytes(SAMPLE_SCAN_RESULT_PAYLOAD);
    expect(scanBytes).toBeGreaterThan(600);
    expect(scanBytes).toBeLessThan(2500);

    // Verify stringify equivalence
    const manualTicketBytes = Buffer.byteLength(
      JSON.stringify(SAMPLE_SCALE_TICKET_PAYLOAD),
      'utf8'
    );
    expect(ticketBytes).toBe(manualTicketBytes);
  });

  test('gracefully handles circular objects without crashing', () => {
    const circular: any = { name: 'Field Station' };
    circular.self = circular;
    expect(measurePayloadSizeBytes(circular)).toBe(0);
  });
});

describe('Outbox Profiler — Bandwidth Budget Verification (25KB Rule)', () => {
  test('passes when batch bytes is well below 25KB budget constraint', () => {
    const sampleBytes = 3500; // 3.5 KB
    const result = verifyBandwidthBudget(sampleBytes);

    expect(result.withinBudget).toBe(true);
    expect(result.batchBytes).toBe(3500);
    expect(result.maxBudgetBytes).toBe(MAX_2G_BANDWIDTH_BUDGET_BYTES);
    expect(result.excessBytes).toBe(0);
    expect(result.usagePercentage).toBe(14); // 3500 / 25000 = 14%
    expect(result.compressionSuggestions).toHaveLength(0);
  });

  test('passes at the exact 25,000 byte boundary', () => {
    const result = verifyBandwidthBudget(25000);

    expect(result.withinBudget).toBe(true);
    expect(result.excessBytes).toBe(0);
    expect(result.usagePercentage).toBe(100);
    expect(result.compressionSuggestions).toHaveLength(0);
  });

  test('fails and supplies prioritized compression recommendations when budget is exceeded', () => {
    const oversizedBytes = 32500; // 32.5 KB
    const result = verifyBandwidthBudget(oversizedBytes);

    expect(result.withinBudget).toBe(false);
    expect(result.batchBytes).toBe(32500);
    expect(result.excessBytes).toBe(7500);
    expect(result.usagePercentage).toBe(130);
    expect(result.compressionSuggestions.length).toBeGreaterThanOrEqual(4);

    // Verify presence of key compression guidance
    const suggestionsText = result.compressionSuggestions.join(' ');
    expect(suggestionsText).toContain('Compress JSON keys');
    expect(suggestionsText).toContain('Strip high-resolution base64');
    expect(suggestionsText).toContain('Chunk outbox queue');
    expect(suggestionsText).toContain('delta-encoding');
  });

  test('supports custom maximum budget constraints', () => {
    const result = verifyBandwidthBudget(12000, 10000);

    expect(result.withinBudget).toBe(false);
    expect(result.excessBytes).toBe(2000);
    expect(result.usagePercentage).toBe(120);
  });

  test('detects oversized batch payload exceeding budget', () => {
    const oversizedBatchBytes = measurePayloadSizeBytes(SAMPLE_OVERSIZED_BATCH_PAYLOAD);
    expect(oversizedBatchBytes).toBeGreaterThan(25000);

    const result = verifyBandwidthBudget(oversizedBatchBytes);
    expect(result.withinBudget).toBe(false);
    expect(result.excessBytes).toBeGreaterThan(0);
  });
});

describe('Outbox Profiler — Benchmark Outbox Sync Simulation', () => {
  test('benchmarks clean sync under deterministic 2G EDGE profile', async () => {
    const items = [SAMPLE_SCALE_TICKET_PAYLOAD];
    const report = await benchmarkOutboxSync(items, '2G_EDGE', { deterministic: true });

    expect(report.profileType).toBe('2G_EDGE');
    expect(report.profileLabel).toContain('2G EDGE');
    expect(report.totalItems).toBe(1);
    expect(report.successfulItems).toBe(1);
    expect(report.failedItems).toBe(0);
    expect(report.packetsDropped).toBe(0);
    expect(report.retriesRequired).toBe(0);
    expect(report.totalLatencyMs).toBe(750); // Base latency of 2G EDGE

    // Transfer time on 50 kbps for ~500 bytes should be ~80ms
    expect(report.totalTransferTimeMs).toBeGreaterThan(50);
    expect(report.totalDurationMs).toBe(report.totalTransferTimeMs + report.totalLatencyMs);
    expect(report.totalAirtimeCostKes).toBeGreaterThan(0);
    expect(report.budgetCheck.withinBudget).toBe(true);
  });

  test('handles OFFLINE profile with 100% dropped packets and zero airtime cost', async () => {
    const items = [SAMPLE_SCALE_TICKET_PAYLOAD, SAMPLE_SCAN_RESULT_PAYLOAD];
    const report = await benchmarkOutboxSync(items, 'OFFLINE');

    expect(report.profileType).toBe('OFFLINE');
    expect(report.totalItems).toBe(2);
    expect(report.successfulItems).toBe(0);
    expect(report.failedItems).toBe(2);
    expect(report.packetsDropped).toBe(2);
    expect(report.totalAirtimeCostKes).toBe(0);
    expect(report.totalDurationMs).toBe(0);

    for (const itemRes of report.itemResults) {
      expect(itemRes.success).toBe(false);
      expect(itemRes.error).toContain('NETWORK_UNREACHABLE');
    }
  });

  test('handles forced failure simulation for stress testing', async () => {
    const items = [SAMPLE_SCALE_TICKET_PAYLOAD];
    const report = await benchmarkOutboxSync(items, '4G_URBAN', { forcedFailure: true });

    expect(report.successfulItems).toBe(0);
    expect(report.failedItems).toBe(1);
    expect(report.packetsDropped).toBe(1);
  });

  test('tracks retries when packet drops occur on lossy 2G EDGE network', async () => {
    const customSim = new FieldNetworkSimulator('2G_EDGE');
    // Mock executeRequest to fail once with drop, then succeed
    let callCount = 0;
    const _originalExecute = customSim.executeRequest.bind(customSim);

    jest.spyOn(customSim, 'executeRequest').mockImplementation(async (reqFn, _bytes) => {
      callCount++;
      if (callCount === 1) {
        return {
          success: false,
          error: 'PACKET_DROPPED: Connection reset by peer under 2G EDGE',
          latencyMs: 750,
          transferTimeMs: 80,
        };
      }
      const data = await reqFn();
      return {
        success: true,
        data,
        latencyMs: 750,
        transferTimeMs: 80,
      };
    });

    const items = [SAMPLE_SCALE_TICKET_PAYLOAD];
    const report = await benchmarkOutboxSync(items, '2G_EDGE', {
      simulator: customSim,
      maxRetries: 3,
    });

    expect(report.successfulItems).toBe(1);
    expect(report.failedItems).toBe(0);
    expect(report.packetsDropped).toBe(1);
    expect(report.retriesRequired).toBe(1);
    expect(report.itemResults[0].attempts).toBe(2);
  });

  test('generates diverse mock outbox items for benchmarking', () => {
    const items = generateMockOutboxItems(4);
    expect(items).toHaveLength(4);
    expect(items[0].id).toContain('ticket_othaya');
    expect(items[1].id).toContain('scan_res_coffee');
    expect(items[2].id).toContain('market_order');
    expect(items[3].id).toContain('task_complete');
  });

  test('compares airtime costs and latency between 2G EDGE and 4G URBAN', async () => {
    const items = generateMockOutboxItems(3);

    const report2G = await benchmarkOutboxSync(items, '2G_EDGE', { deterministic: true });
    const report4G = await benchmarkOutboxSync(items, '4G_URBAN', { deterministic: true });

    expect(report2G.totalBytes).toBe(report4G.totalBytes);
    // 2G airtime rate (0.50 KES/MB) > 4G rate (0.15 KES/MB)
    expect(report2G.totalAirtimeCostKes).toBeGreaterThan(report4G.totalAirtimeCostKes);
    // 2G latency (750ms * 3 = 2250ms) >> 4G latency (45ms * 3 = 135ms)
    expect(report2G.totalLatencyMs).toBeGreaterThan(report4G.totalLatencyMs * 10);
    // 2G transfer time (50 kbps) >> 4G transfer time (12 Mbps)
    expect(report2G.totalTransferTimeMs).toBeGreaterThan(report4G.totalTransferTimeMs * 100);
  });
});
