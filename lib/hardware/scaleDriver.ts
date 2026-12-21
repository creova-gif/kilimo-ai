/**
 * RillField - Industrial Wet Mill Scale & Weighbridge Driver
 *
 * Supports East African coffee wet mill & collection center scale indicators:
 * - Avery Weigh-Tronix (ZM series / Model 200/300)
 * - Scaletec (Indicator series)
 * - Mettler Toledo (SICS / continuous streaming)
 * - Cardinal / CAS (Cardinal 825 / 200 / CAS CI series)
 * - Generic continuous ASCII weighbridge indicators
 *
 * Implements continuous streaming line parsing, stability settlement filters,
 * zero tracking, tare subtraction, and calibration adjustments.
 */

export type ScaleIndicatorModel =
  | 'AVERY_WEIGH_TRONIX'
  | 'SCALETEC'
  | 'METTLER_TOLEDO'
  | 'CARDINAL'
  | 'GENERIC_AUTO';

export type ScaleTransportType = 'RS232_SERIAL' | 'BLUETOOTH_BLE' | 'MOCK_STREAM';

export type ScaleWeightUnit = 'kg' | 'lb' | 'g';

export type ScaleStatusFlag = 'OK' | 'MOTION' | 'OVERLOAD' | 'UNDERLOAD' | 'ERROR';

export interface ScaleReading {
  raw: string;
  timestamp: number;
  indicator: ScaleIndicatorModel;
  grossWeightKg: number;
  tareWeightKg: number;
  netWeightKg: number;
  isStable: boolean;
  unit: ScaleWeightUnit;
  statusFlag: ScaleStatusFlag;
}

export interface StabilityConfig {
  /** Time window in milliseconds over which samples must stay within tolerance */
  durationMs: number;
  /** Maximum allowable deviation between samples in kg (e.g. ±0.05kg for wet mill parchment/cherry) */
  toleranceKg: number;
  /** Minimum number of consecutive samples required */
  minSamples: number;
  /** Minimum weight required to issue ticket (prevents accidental empty tickets) */
  minWeightKg: number;
}

export interface StabilityResult {
  isSettled: boolean;
  settledWeightKg?: number;
  sampleCount: number;
  deltaKg: number;
  windowDurationMs: number;
  reason?: string;
}

export interface CalibrationParams {
  zeroOffsetKg: number;
  spanMultiplier: number;
  lastCalibratedIso: string;
  technicianId?: string;
  certifiedStandardWeightKg?: number;
}

export interface CalibrationVerificationResult {
  certifiedTestWeightKg: number;
  measuredWeightKg: number;
  errorKg: number;
  errorPercent: number;
  passed: boolean;
  maxAllowedErrorKg: number;
}

export interface SerialPortConfig {
  baudRate: 1200 | 2400 | 4800 | 9600 | 19200 | 38400 | 57600 | 115200;
  dataBits: 7 | 8;
  parity: 'none' | 'even' | 'odd';
  stopBits: 1 | 2;
  flowControl?: 'none' | 'hardware' | 'software';
}

export interface BleScaleConfig {
  deviceName: string;
  serviceUuid: string;
  characteristicUuid: string;
}

// ============================================================================
// CONTINUOUS STREAMING ASCII STRING PARSERS
// ============================================================================

/**
 * Parses continuous ASCII stream strings from various weighbridge indicators.
 */
export class ScaleStreamParser {
  private buffer: string = '';

  /**
   * Pushes incoming raw serial/BLE chunks and returns any completely framed readings.
   */
  public pushChunk(
    chunk: string,
    forcedModel: ScaleIndicatorModel = 'GENERIC_AUTO'
  ): ScaleReading[] {
    this.buffer += chunk;
    const readings: ScaleReading[] = [];

    // Split on STX/ETX or carriage return / line feed
    // STX = 0x02, ETX = 0x03
    const normalized = this.buffer
      .replaceAll(String.fromCharCode(0x02), '\n')
      .replaceAll(String.fromCharCode(0x03), '\n');
    const splitLines = normalized.split(/\r?\n|\r/);

    // Keep incomplete trailing segment in buffer
    this.buffer = splitLines.pop() || '';

    for (const rawLine of splitLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const parsed = ScaleStreamParser.parseLine(trimmed, forcedModel);
      if (parsed) {
        readings.push(parsed);
      }
    }

    return readings;
  }

  /**
   * Resets accumulator buffer.
   */
  public clearBuffer(): void {
    this.buffer = '';
  }

  /**
   * Parses a single completed raw line string into a ScaleReading.
   */
  public static parseLine(
    line: string,
    model: ScaleIndicatorModel = 'GENERIC_AUTO'
  ): ScaleReading | null {
    const trimmed = line.trim();
    if (!trimmed) return null;

    if (model === 'AVERY_WEIGH_TRONIX' || model === 'GENERIC_AUTO') {
      const avery = this.parseAveryWeighTronix(trimmed);
      if (avery) return avery;
      if (model === 'AVERY_WEIGH_TRONIX') return null;
    }

    if (model === 'SCALETEC' || model === 'GENERIC_AUTO') {
      const scaletec = this.parseScaletec(trimmed);
      if (scaletec) return scaletec;
      if (model === 'SCALETEC') return null;
    }

    if (model === 'METTLER_TOLEDO' || model === 'GENERIC_AUTO') {
      const toledo = this.parseMettlerToledo(trimmed);
      if (toledo) return toledo;
      if (model === 'METTLER_TOLEDO') return null;
    }

    if (model === 'CARDINAL' || model === 'GENERIC_AUTO') {
      const cardinal = this.parseCardinal(trimmed);
      if (cardinal) return cardinal;
      if (model === 'CARDINAL') return null;
    }

    // Generic fallback parser
    return this.parseGeneric(trimmed);
  }

  /**
   * Avery Weigh-Tronix format:
   * e.g. "ST,GS,+00142.50,kg" or "US,NT,+00127.50,kg" or "ST,GS,  142.50,KG"
   */
  private static parseAveryWeighTronix(line: string): ScaleReading | null {
    // Format: ST/US,GS/NT,[+-]Weight,Unit
    const parts = line.split(',');
    if (parts.length < 4) return null;

    const statusHeader = parts[0].trim().toUpperCase();
    const mode = parts[1].trim().toUpperCase();
    const weightStr = parts[2].trim();
    const unitStr = parts[3].trim().toLowerCase();

    if (!['ST', 'US', 'OL'].includes(statusHeader)) return null;

    const parsedWeight = parseFloat(weightStr);
    if (isNaN(parsedWeight)) return null;

    const isStable = statusHeader === 'ST';
    const statusFlag: ScaleStatusFlag =
      statusHeader === 'OL' ? 'OVERLOAD' : isStable ? 'OK' : 'MOTION';
    const unit: ScaleWeightUnit = unitStr.includes('lb') ? 'lb' : 'kg';

    const weightKg = unit === 'lb' ? parsedWeight * 0.45359237 : parsedWeight;
    const isNet = mode === 'NT';

    return {
      raw: line,
      timestamp: Date.now(),
      indicator: 'AVERY_WEIGH_TRONIX',
      grossWeightKg: isNet ? weightKg : weightKg,
      tareWeightKg: 0,
      netWeightKg: weightKg,
      isStable,
      unit: 'kg',
      statusFlag,
    };
  }

  /**
   * Scaletec format:
   * e.g. "WT: 142.5 KG GR" or "WT: 142.5 KG NT STABLE" or "WT: 142.50 kg US"
   */
  private static parseScaletec(line: string): ScaleReading | null {
    if (!line.toUpperCase().startsWith('WT:')) return null;

    const match = line.match(
      /^WT:\s*([+-]?\d+(?:\.\d+)?)\s*(KG|LB|G)\s*(GR|GROSS|NT|NET)?\s*(STABLE|MOTION|ST|US)?/i
    );
    if (!match) return null;

    const rawWeight = parseFloat(match[1]);
    const unitRaw = match[2].toLowerCase();
    const modeRaw = (match[3] || '').toUpperCase();
    const stabilityRaw = (match[4] || '').toUpperCase();

    const unit: ScaleWeightUnit = unitRaw === 'lb' ? 'lb' : unitRaw === 'g' ? 'g' : 'kg';
    let weightKg = rawWeight;
    if (unit === 'lb') weightKg *= 0.45359237;
    if (unit === 'g') weightKg /= 1000;

    const isStable = !stabilityRaw.includes('MOTION') && !stabilityRaw.includes('US');
    const _isNet = modeRaw.includes('NT') || modeRaw.includes('NET');

    return {
      raw: line,
      timestamp: Date.now(),
      indicator: 'SCALETEC',
      grossWeightKg: weightKg,
      tareWeightKg: 0,
      netWeightKg: weightKg,
      isStable,
      unit: 'kg',
      statusFlag: isStable ? 'OK' : 'MOTION',
    };
  }

  /**
   * Mettler Toledo SICS continuous stream:
   * e.g. "ST G   142.50 kg" or "S S     142.50 kg" or "S D     142.50 kg" (D = dynamic/motion)
   */
  private static parseMettlerToledo(line: string): ScaleReading | null {
    // SICS format: [S|ST|D] [S|D|G|N] [weight] [unit]
    const match = line.match(/^(ST|S|D)\s+(S|D|G|N)\s+([+-]?\d+(?:\.\d+)?)\s*(kg|g|lb)/i);
    if (!match) return null;

    const statusPrefix = match[1].toUpperCase();
    const flag = match[2].toUpperCase();
    const weightVal = parseFloat(match[3]);
    const unitRaw = match[4].toLowerCase() as ScaleWeightUnit;

    const isStable = statusPrefix === 'ST' || (statusPrefix === 'S' && flag !== 'D');
    let weightKg = weightVal;
    if (unitRaw === 'lb') weightKg *= 0.45359237;
    if (unitRaw === 'g') weightKg /= 1000;

    return {
      raw: line,
      timestamp: Date.now(),
      indicator: 'METTLER_TOLEDO',
      grossWeightKg: weightKg,
      tareWeightKg: 0,
      netWeightKg: weightKg,
      isStable,
      unit: 'kg',
      statusFlag: isStable ? 'OK' : 'MOTION',
    };
  }

  /**
   * Cardinal / CAS stream format:
   * e.g. " 00142.50 kg GR" or "P+00142.50kg GR" or "M+00142.50kg GR" (M = Motion)
   */
  private static parseCardinal(line: string): ScaleReading | null {
    const match = line.match(/^([SPM ])?([+-]?\d+(?:\.\d+)?)\s*(kg|lb)\s*(GR|NT|G|N)?/i);
    if (!match) return null;

    const motionFlag = (match[1] || '').trim().toUpperCase();
    const weightVal = parseFloat(match[2]);
    const unitRaw = match[3].toLowerCase();

    const isStable = motionFlag !== 'M';
    const weightKg = unitRaw === 'lb' ? weightVal * 0.45359237 : weightVal;

    return {
      raw: line,
      timestamp: Date.now(),
      indicator: 'CARDINAL',
      grossWeightKg: weightKg,
      tareWeightKg: 0,
      netWeightKg: weightKg,
      isStable,
      unit: 'kg',
      statusFlag: isStable ? 'OK' : 'MOTION',
    };
  }

  /**
   * Generic auto parser extracting first floating point number and looking for unit.
   */
  private static parseGeneric(line: string): ScaleReading | null {
    const match = line.match(/([+-]?\d+(?:\.\d+)?)\s*(kg|g|lb)?/i);
    if (!match) return null;

    const weightVal = parseFloat(match[1]);
    if (isNaN(weightVal)) return null;

    const unitRaw = (match[2] || 'kg').toLowerCase();
    let weightKg = weightVal;
    if (unitRaw === 'lb') weightKg *= 0.45359237;
    if (unitRaw === 'g') weightKg /= 1000;

    const hasMotion = /motion|unstable|\bus\b/i.test(line);

    return {
      raw: line,
      timestamp: Date.now(),
      indicator: 'GENERIC_AUTO',
      grossWeightKg: weightKg,
      tareWeightKg: 0,
      netWeightKg: weightKg,
      isStable: !hasMotion,
      unit: 'kg',
      statusFlag: hasMotion ? 'MOTION' : 'OK',
    };
  }
}

// ============================================================================
// STABILITY DETECTION FILTER
// ============================================================================

/**
 * Stability detection filter: reads consecutive samples and confirms weight is
 * settled within tolerance (e.g. ±0.05kg for 500ms) before allowing ticket issuance.
 */
export class ScaleStabilityFilter {
  private config: StabilityConfig;
  private sampleWindow: ScaleReading[] = [];

  constructor(config?: Partial<StabilityConfig>) {
    this.config = {
      durationMs: config?.durationMs ?? 500,
      toleranceKg: config?.toleranceKg ?? 0.05,
      minSamples: config?.minSamples ?? 3,
      minWeightKg: config?.minWeightKg ?? 0.5,
    };
  }

  public getConfig(): StabilityConfig {
    return { ...this.config };
  }

  public updateConfig(newConfig: Partial<StabilityConfig>): void {
    this.config = { ...this.config, ...newConfig };
  }

  public reset(): void {
    this.sampleWindow = [];
  }

  /**
   * Adds an incoming sample to the sliding window and evaluates stability settlement.
   */
  public addSample(reading: ScaleReading): StabilityResult {
    const now = reading.timestamp || Date.now();
    this.sampleWindow.push(reading);

    // Prune samples older than the duration window
    const cutoff = now - this.config.durationMs;
    this.sampleWindow = this.sampleWindow.filter((s) => s.timestamp >= cutoff);

    if (this.sampleWindow.length < this.config.minSamples) {
      return {
        isSettled: false,
        sampleCount: this.sampleWindow.length,
        deltaKg: this.calculateDelta(),
        windowDurationMs: this.calculateWindowDuration(),
        reason: `Insufficient samples (${this.sampleWindow.length}/${this.config.minSamples})`,
      };
    }

    // Check if any sample explicitly reports MOTION
    const anyMotion = this.sampleWindow.some((s) => !s.isStable || s.statusFlag === 'MOTION');
    if (anyMotion) {
      return {
        isSettled: false,
        sampleCount: this.sampleWindow.length,
        deltaKg: this.calculateDelta(),
        windowDurationMs: this.calculateWindowDuration(),
        reason: 'Indicator reports motion during settlement window',
      };
    }

    // Check if delta between max and min net weight in window is within tolerance
    const delta = this.calculateDelta();
    if (delta > this.config.toleranceKg) {
      return {
        isSettled: false,
        sampleCount: this.sampleWindow.length,
        deltaKg: delta,
        windowDurationMs: this.calculateWindowDuration(),
        reason: `Weight variance ±${(delta / 2).toFixed(3)}kg exceeds tolerance ±${this.config.toleranceKg}kg`,
      };
    }

    // Calculate settled average weight
    const sum = this.sampleWindow.reduce((acc, curr) => acc + curr.netWeightKg, 0);
    const avg = sum / this.sampleWindow.length;

    return {
      isSettled: true,
      settledWeightKg: Number(avg.toFixed(2)),
      sampleCount: this.sampleWindow.length,
      deltaKg: Number(delta.toFixed(4)),
      windowDurationMs: this.calculateWindowDuration(),
    };
  }

  /**
   * Gatekeeper validation for intake ticket issuance.
   * Confirms weight is settled and above minimum ticket threshold.
   */
  public canIssueTicket(): { allowed: boolean; weightKg?: number; reason?: string } {
    if (this.sampleWindow.length === 0) {
      return { allowed: false, reason: 'No scale readings available' };
    }

    const latest = this.sampleWindow[this.sampleWindow.length - 1];
    const stability = this.addSample(latest);

    if (!stability.isSettled || stability.settledWeightKg === undefined) {
      return {
        allowed: false,
        reason: stability.reason || 'Scale is not stable. Wait for weight to settle.',
      };
    }

    if (stability.settledWeightKg < this.config.minWeightKg) {
      return {
        allowed: false,
        weightKg: stability.settledWeightKg,
        reason: `Weight (${stability.settledWeightKg}kg) is below minimum intake threshold (${this.config.minWeightKg}kg)`,
      };
    }

    return {
      allowed: true,
      weightKg: stability.settledWeightKg,
    };
  }

  private calculateDelta(): number {
    if (this.sampleWindow.length === 0) return 0;
    const weights = this.sampleWindow.map((s) => s.netWeightKg);
    const min = Math.min(...weights);
    const max = Math.max(...weights);
    return max - min;
  }

  private calculateWindowDuration(): number {
    if (this.sampleWindow.length < 2) return 0;
    const oldest = this.sampleWindow[0].timestamp;
    const newest = this.sampleWindow[this.sampleWindow.length - 1].timestamp;
    return Math.max(0, newest - oldest);
  }
}

// ============================================================================
// SCALE DRIVER CONTROLLER (TARE, ZERO, CALIBRATION)
// ============================================================================

export class WeighbridgeScaleDriver {
  private model: ScaleIndicatorModel;
  private transport: ScaleTransportType;
  private streamParser: ScaleStreamParser;
  private stabilityFilter: ScaleStabilityFilter;

  // Zero and Tare offsets
  private zeroOffsetKg: number = 0;
  private tareWeightKg: number = 0;

  // Calibration parameters
  private calibration: CalibrationParams = {
    zeroOffsetKg: 0,
    spanMultiplier: 1.0,
    lastCalibratedIso: new Date().toISOString(),
  };

  private isConnected: boolean = false;
  private lastReading: ScaleReading | null = null;

  constructor(
    model: ScaleIndicatorModel = 'GENERIC_AUTO',
    transport: ScaleTransportType = 'RS232_SERIAL',
    stabilityConfig?: Partial<StabilityConfig>
  ) {
    this.model = model;
    this.transport = transport;
    this.streamParser = new ScaleStreamParser();
    this.stabilityFilter = new ScaleStabilityFilter(stabilityConfig);
  }

  public async connect(): Promise<boolean> {
    this.isConnected = true;
    return true;
  }

  public disconnect(): void {
    this.isConnected = false;
    this.streamParser.clearBuffer();
    this.stabilityFilter.reset();
  }

  public getConnected(): boolean {
    return this.isConnected;
  }

  public getModel(): ScaleIndicatorModel {
    return this.model;
  }

  public getTransport(): ScaleTransportType {
    return this.transport;
  }

  /**
   * Ingests a raw streaming string chunk from RS-232 serial or BLE characteristic.
   * Returns newly parsed and calibration-adjusted scale readings.
   */
  public ingestRawChunk(chunk: string): ScaleReading[] {
    const rawReadings = this.streamParser.pushChunk(chunk, this.model);
    const adjustedReadings: ScaleReading[] = [];

    for (const raw of rawReadings) {
      const adjusted = this.applyCalibrationAndOffsets(raw);
      this.lastReading = adjusted;
      this.stabilityFilter.addSample(adjusted);
      adjustedReadings.push(adjusted);
    }

    return adjustedReadings;
  }

  /**
   * Zeros the indicator. Sets the current gross weight as the zero offset.
   */
  public zero(): void {
    if (this.lastReading) {
      this.zeroOffsetKg = this.lastReading.grossWeightKg;
    } else {
      this.zeroOffsetKg = 0;
    }
    this.tareWeightKg = 0;
    this.stabilityFilter.reset();
  }

  /**
   * Sets tare weight (e.g. coffee bag / cherry crate weight).
   * If explicitTareKg is omitted, uses the current net weight as tare.
   */
  public tare(explicitTareKg?: number): number {
    if (explicitTareKg !== undefined) {
      this.tareWeightKg = Math.max(0, explicitTareKg);
    } else if (this.lastReading) {
      this.tareWeightKg = Math.max(0, this.lastReading.grossWeightKg);
    }
    this.stabilityFilter.reset();
    return this.tareWeightKg;
  }

  /**
   * Clears tare weight back to zero.
   */
  public clearTare(): void {
    this.tareWeightKg = 0;
    this.stabilityFilter.reset();
  }

  public getTareKg(): number {
    return this.tareWeightKg;
  }

  public getZeroOffsetKg(): number {
    return this.zeroOffsetKg;
  }

  /**
   * Updates calibration adjustment parameters.
   */
  public setCalibration(params: Partial<CalibrationParams>): void {
    this.calibration = {
      ...this.calibration,
      ...params,
      lastCalibratedIso: new Date().toISOString(),
    };
  }

  public getCalibration(): CalibrationParams {
    return { ...this.calibration };
  }

  /**
   * Performs certified test weight calibration verification.
   * Verifies scale accuracy against known standard test weights (e.g. 20kg or 50kg standard).
   * Max allowed error per OIML Class III wet mill standard is ±0.1% or ±0.1kg.
   */
  public verifyCalibration(
    certifiedTestWeightKg: number,
    measuredWeightKg: number,
    maxAllowedErrorKg: number = 0.1
  ): CalibrationVerificationResult {
    const errorKg = Number((measuredWeightKg - certifiedTestWeightKg).toFixed(3));
    const errorPercent = Number(((errorKg / certifiedTestWeightKg) * 100).toFixed(3));
    const passed = Math.abs(errorKg) <= maxAllowedErrorKg;

    return {
      certifiedTestWeightKg,
      measuredWeightKg,
      errorKg,
      errorPercent,
      passed,
      maxAllowedErrorKg,
    };
  }

  /**
   * Evaluates stability filter to determine if weight is settled and ticket issuance is permitted.
   */
  public checkTicketReadiness(): { allowed: boolean; weightKg?: number; reason?: string } {
    return this.stabilityFilter.canIssueTicket();
  }

  public getStabilityFilter(): ScaleStabilityFilter {
    return this.stabilityFilter;
  }

  public getLastReading(): ScaleReading | null {
    return this.lastReading;
  }

  /**
   * Internal helper applying span multiplier, zero offset, and tare subtraction.
   */
  private applyCalibrationAndOffsets(reading: ScaleReading): ScaleReading {
    // Apply calibration span multiplier and zero offset
    const calibratedGross =
      (reading.grossWeightKg - this.zeroOffsetKg) * this.calibration.spanMultiplier;
    const finalGrossKg = Number(calibratedGross.toFixed(2));
    const finalNetKg = Number((finalGrossKg - this.tareWeightKg).toFixed(2));

    return {
      ...reading,
      grossWeightKg: finalGrossKg,
      tareWeightKg: this.tareWeightKg,
      netWeightKg: finalNetKg,
    };
  }
}
