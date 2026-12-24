/**
 * RillField — Field Network Simulation Harness
 * Simulates real-world Sub-Saharan African rural connectivity environments:
 * 2G EDGE (Moshi / Nyeri backroads), 3G Rural, 4G Urban PoP, and Intermittent Zero-Connectivity.
 */

export type NetworkProfileType = '2G_EDGE' | '3G_RURAL' | '4G_URBAN' | 'OFFLINE';

export interface NetworkProfile {
  type: NetworkProfileType;
  label: string;
  bandwidthKbps: number;
  baseLatencyMs: number;
  latencyJitterMs: number;
  packetLossRate: number; // 0.0 to 1.0 (e.g. 0.12 = 12% packet loss)
  costPerMegabyteKes: number;
}

export const NETWORK_PROFILES: Record<NetworkProfileType, NetworkProfile> = {
  '2G_EDGE': {
    type: '2G_EDGE',
    label: '2G EDGE Rural Collection Center',
    bandwidthKbps: 50, // 50 kbps
    baseLatencyMs: 750, // 750ms latency
    latencyJitterMs: 250, // +/- 250ms
    packetLossRate: 0.12, // 12% dropped packets
    costPerMegabyteKes: 0.5,
  },
  '3G_RURAL': {
    type: '3G_RURAL',
    label: '3G Rural Market Center',
    bandwidthKbps: 384, // 384 kbps
    baseLatencyMs: 300,
    latencyJitterMs: 100,
    packetLossRate: 0.04, // 4% packet loss
    costPerMegabyteKes: 0.3,
  },
  '4G_URBAN': {
    type: '4G_URBAN',
    label: '4G Town Depot / Port',
    bandwidthKbps: 12000, // 12 Mbps
    baseLatencyMs: 45,
    latencyJitterMs: 15,
    packetLossRate: 0.005, // 0.5% packet loss
    costPerMegabyteKes: 0.15,
  },
  OFFLINE: {
    type: 'OFFLINE',
    label: 'Zero Cellular Coverage (Deep Rural Farmgate)',
    bandwidthKbps: 0,
    baseLatencyMs: 0,
    latencyJitterMs: 0,
    packetLossRate: 1.0, // 100% loss
    costPerMegabyteKes: 0,
  },
};

export interface NetworkSimulationMetrics {
  totalRequests: number;
  successfulRequests: number;
  droppedRequests: number;
  totalBytesTransferred: number;
  totalLatencyIncurredMs: number;
  estimatedAirtimeCostKes: number;
}

export class FieldNetworkSimulator {
  private _activeProfile: NetworkProfile;
  private _metrics: NetworkSimulationMetrics = {
    totalRequests: 0,
    successfulRequests: 0,
    droppedRequests: 0,
    totalBytesTransferred: 0,
    totalLatencyIncurredMs: 0,
    estimatedAirtimeCostKes: 0,
  };
  private _forcedFailure: boolean = false;

  constructor(profileType: NetworkProfileType = '2G_EDGE') {
    this._activeProfile = NETWORK_PROFILES[profileType];
  }

  public setProfile(profileType: NetworkProfileType): void {
    this._activeProfile = NETWORK_PROFILES[profileType];
  }

  public getProfile(): NetworkProfile {
    return { ...this._activeProfile };
  }

  /** Replace the active profile outright (used by deterministic profilers). */
  public setActiveProfile(profile: NetworkProfile): void {
    this._activeProfile = profile;
  }

  public setForcedFailure(forced: boolean): void {
    this._forcedFailure = forced;
  }

  public calculateLatency(): number {
    if (this._activeProfile.type === 'OFFLINE') return 0;
    const jitter = (Math.random() * 2 - 1) * this._activeProfile.latencyJitterMs;
    return Math.max(10, Math.round(this._activeProfile.baseLatencyMs + jitter));
  }

  public calculateTransferTimeMs(payloadBytes: number): number {
    if (this._activeProfile.bandwidthKbps === 0) return Infinity;
    const payloadBits = payloadBytes * 8;
    const bitsPerMs = (this._activeProfile.bandwidthKbps * 1000) / 1000;
    return Math.round(payloadBits / bitsPerMs);
  }

  /**
   * Simulates executing a network request through the active network profile.
   * Injects latency and drops requests according to packet loss probabilities.
   */
  public async executeRequest<T>(
    requestFn: () => Promise<T>,
    payloadSizeBytes: number = 512
  ): Promise<{
    success: boolean;
    data?: T;
    error?: string;
    latencyMs: number;
    transferTimeMs: number;
  }> {
    this._metrics.totalRequests += 1;

    // Zero connectivity
    if (this._activeProfile.type === 'OFFLINE' || this._forcedFailure) {
      this._metrics.droppedRequests += 1;
      return {
        success: false,
        error: 'NETWORK_UNREACHABLE: No cellular carrier connectivity',
        latencyMs: 0,
        transferTimeMs: 0,
      };
    }

    const latency = this.calculateLatency();
    const transferTime = this.calculateTransferTimeMs(payloadSizeBytes);
    const totalDuration = latency + transferTime;

    this._metrics.totalLatencyIncurredMs += totalDuration;

    // Simulate packet loss drop
    if (Math.random() < this._activeProfile.packetLossRate) {
      this._metrics.droppedRequests += 1;
      return {
        success: false,
        error: `PACKET_DROPPED: Connection reset by peer under ${this._activeProfile.label}`,
        latencyMs: latency,
        transferTimeMs: transferTime,
      };
    }

    try {
      const data = await requestFn();
      this._metrics.successfulRequests += 1;
      this._metrics.totalBytesTransferred += payloadSizeBytes;

      const megabytes = payloadSizeBytes / (1024 * 1024);
      this._metrics.estimatedAirtimeCostKes += megabytes * this._activeProfile.costPerMegabyteKes;

      return {
        success: true,
        data,
        latencyMs: latency,
        transferTimeMs: transferTime,
      };
    } catch (err: any) {
      this._metrics.droppedRequests += 1;
      return {
        success: false,
        error: err?.message || 'REQUEST_FAILED',
        latencyMs: latency,
        transferTimeMs: transferTime,
      };
    }
  }

  public getMetrics(): NetworkSimulationMetrics {
    return { ...this._metrics };
  }

  public resetMetrics(): void {
    this._metrics = {
      totalRequests: 0,
      successfulRequests: 0,
      droppedRequests: 0,
      totalBytesTransferred: 0,
      totalLatencyIncurredMs: 0,
      estimatedAirtimeCostKes: 0,
    };
  }
}
