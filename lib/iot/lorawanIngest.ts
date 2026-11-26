/**
 * Kilimo AI - LoRaWAN Webhook Ingest, Rollup & Agronomic Anomaly Engine
 *
 * Implements the Commercial Farm Fleet & IoT Sensor Mesh telemetry architecture
 * as defined in docs/transformation/06_CEO_PLAN_EXPANSION.md.
 *
 * Ingests ChirpStack / Helium LoRaWAN uplink payloads (base64 / hex) for
 * Dragino LSE01 / Milesight EM500 agricultural soil probes and compact weather stations.
 * Computes 15-minute time-bucket downsampling rollups and generates bilingual
 * Swahili/English agronomic alerts (wilting point, salinity, low battery, heat stress).
 */

// ============================================================================
// Core Telemetry Types & Interfaces
// ============================================================================

export interface LoraUplinkPayload {
  deviceId: string;
  devEui: string;
  fPort: number;
  dataHex: string;
  timestamp: number;
  rssi?: number;
  snr?: number;
}

export interface SoilTelemetrySample {
  deviceId: string;
  timestamp: number;
  soilMoisturePct: number;
  soilTemperatureC: number;
  soilEcDsM: number;
  batteryVoltageV: number;
}

export interface WeatherTelemetrySample {
  deviceId: string;
  timestamp: number;
  airTempC: number;
  relativeHumidityPct: number;
  rainfallMm: number;
  windSpeedMps: number;
}

export interface TelemetryRollup15Min {
  deviceId: string;
  timeBucketStart: string; // ISO 8601 string, rounded to :00, :15, :30, :45
  sampleCount: number;
  avgMoisturePct: number;
  minMoisturePct: number;
  maxMoisturePct: number;
  avgTempC: number;
  avgEcDsM: number;
  minBatteryV: number;
}

export interface AgronomicAlert {
  alertId: string;
  deviceId: string;
  timestamp: number;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  type: 'WILTING_POINT' | 'HIGH_SALINITY' | 'BATTERY_LOW' | 'HEAT_STRESS';
  messageSw: string;
  messageEn: string;
  recommendedAction: string;
}

export interface ChirpStackUplinkWebhook {
  devEui: string;
  deviceName?: string;
  fPort: number;
  data: string;
  rxInfo?: Array<{
    gatewayId?: string;
    rssi?: number;
    snr?: number;
    [key: string]: any;
  }>;
  txInfo?: any;
  timestamp?: number;
  time?: string;
}

// ============================================================================
// Agronomic Constants & Thresholds
// ============================================================================

export const AGRONOMIC_THRESHOLDS = {
  WILTING_POINT_MOISTURE_PCT: 18.0, // Permanent Wilting Point for typical soils
  HIGH_SALINITY_EC_DSM: 2.0, // Electrical Conductivity threshold (>2.0 dS/m indicates saline stress)
  BATTERY_LOW_VOLTS: 2.8, // Li-SOCl2 sensor cell replacement threshold
  HEAT_STRESS_TEMP_C: 35.0, // Root zone thermal stress threshold
} as const;

// 15-minute aggregation interval in milliseconds (900,000 ms)
export const ROLLUP_15_MIN_MS = 15 * 60 * 1000;

// ============================================================================
// Encoding Helpers (Base64 <-> Hex)
// ============================================================================

/**
 * Convert base64 string to hex string.
 */
export function base64ToHex(b64: string): string {
  const cleanB64 = b64.trim();
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(cleanB64, 'base64').toString('hex');
  }
  const binary = atob(cleanB64);
  let hex = '';
  for (let i = 0; i < binary.length; i++) {
    const byte = binary.charCodeAt(i).toString(16).padStart(2, '0');
    hex += byte;
  }
  return hex;
}

/**
 * Convert hex string to base64 string.
 */
export function hexToBase64(hex: string): string {
  const cleanHex = hex.replace(/^0x/i, '').replace(/[\s-]/g, '');
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(cleanHex, 'hex').toString('base64');
  }
  let binary = '';
  for (let i = 0; i < cleanHex.length; i += 2) {
    binary += String.fromCharCode(parseInt(cleanHex.substring(i, i + 2), 16));
  }
  return btoa(binary);
}

/**
 * Automatically normalizes payload data (hex or base64) into a lowercase hex string.
 */
export function normalizeToHex(data: string): string {
  const trimmed = data.trim();
  if (!trimmed) {
    throw new Error('Payload data cannot be empty');
  }

  // Explicit hex prefix
  if (/^0x[0-9a-fA-F]+$/i.test(trimmed)) {
    return trimmed.slice(2).toLowerCase();
  }

  // Contains base64 padding or non-hex characters
  const hasBase64Punctuation = /[+/=]/.test(trimmed);
  const hasNonHexChars = /[g-zG-Z]/.test(trimmed);

  if (hasBase64Punctuation || hasNonHexChars) {
    return base64ToHex(trimmed).toLowerCase();
  }

  // Standard hex payload lengths for soil sensors: 16 (8B), 20 (10B), 22 (11B), 24 (12B)
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length % 2 === 0) {
    if (
      trimmed.length === 16 ||
      trimmed.length === 20 ||
      trimmed.length === 22 ||
      trimmed.length === 24
    ) {
      return trimmed.toLowerCase();
    }
  }

  // Try decoding base64 if valid format
  try {
    const fromB64 = base64ToHex(trimmed);
    if (fromB64.length >= 16) {
      return fromB64.toLowerCase();
    }
  } catch {
    // Fall back to returning raw hex
  }

  return trimmed.toLowerCase();
}

// ============================================================================
// Core Decoders: Dragino LSE01 / Agricultural Soil Probes
// ============================================================================

export interface DecodedSoilData {
  soilMoisturePct: number;
  soilTemperatureC: number;
  soilEcDsM: number;
  batteryVoltageV: number;
}

/**
 * Decodes standard Dragino LSE01 LoRaWAN soil probe payload.
 *
 * Payload byte structure (10-11 bytes / Mod = 0):
 * - Bytes 0-1: Battery Voltage (14-bit mV / 1000 = V)
 * - Bytes 2-3: Temperature (DS18B20 sensor, 16-bit signed two's complement, 0.1°C)
 * - Bytes 4-5: Soil Moisture (16-bit unsigned, 0.1%)
 * - Bytes 6-7: Dedicated Soil Probe Temperature (16-bit signed, 0.1°C)
 * - Bytes 8-9: Soil Electrical Conductivity (EC in µS/cm, / 1000 = dS/m)
 * - Byte 10: Status / Interrupt flags (optional)
 *
 * Also accommodates 8-byte compact payloads (Bat, Temp, Moisture, EC).
 */
export function decodeDraginoSoilPayload(dataHex: string): DecodedSoilData {
  const cleanHex = dataHex.replace(/^0x/i, '').replace(/[\s-]/g, '').toLowerCase();

  if (cleanHex.length < 16 || cleanHex.length % 2 !== 0) {
    throw new Error(
      `Invalid Dragino payload length: expected at least 8 bytes (16 hex chars), received ${cleanHex.length} hex chars`
    );
  }

  const bytes: number[] = [];
  for (let i = 0; i < cleanHex.length; i += 2) {
    const byteVal = parseInt(cleanHex.substring(i, i + 2), 16);
    if (Number.isNaN(byteVal)) {
      throw new Error(`Invalid hex character at byte ${i / 2}: ${cleanHex.substring(i, i + 2)}`);
    }
    bytes.push(byteVal);
  }

  // 1. Battery Voltage (Bytes 0-1)
  const batMv = ((bytes[0] << 8) | bytes[1]) & 0x3fff;
  const batteryVoltageV = Number((batMv / 1000).toFixed(3));

  // 2. Temperature (Bytes 2-3) - 16-bit signed integer (two's complement)
  let rawTemp = (bytes[2] << 8) | bytes[3];
  if (rawTemp & 0x8000) {
    rawTemp -= 0x10000;
  }
  let soilTemperatureC = Number((rawTemp / 10).toFixed(2));

  // 3. Soil Moisture (Bytes 4-5) - 16-bit unsigned (0.1%)
  const rawMoisture = (bytes[4] << 8) | bytes[5];
  const soilMoisturePct = Number((rawMoisture / 10).toFixed(2));

  let soilEcDsM = 0;

  if (bytes.length === 8) {
    // 8-byte compact format: Bytes 6-7 is EC in µS/cm
    const rawEc = (bytes[6] << 8) | bytes[7];
    soilEcDsM = Number((rawEc / 1000).toFixed(3));
  } else {
    // Standard Dragino format (>= 10 bytes):
    // Bytes 6-7: Dedicated soil probe temperature
    let rawSoilTemp = (bytes[6] << 8) | bytes[7];
    if (rawSoilTemp & 0x8000) {
      rawSoilTemp -= 0x10000;
    }
    // If bytes 6-7 has a dedicated temperature reading (non-zero), it overrides bytes 2-3
    if (rawSoilTemp !== 0) {
      soilTemperatureC = Number((rawSoilTemp / 10).toFixed(2));
    }

    // Bytes 8-9: Soil Electrical Conductivity (EC in µS/cm)
    if (bytes.length >= 10) {
      const rawEc = (bytes[8] << 8) | bytes[9];
      soilEcDsM = Number((rawEc / 1000).toFixed(3));
    }
  }

  return {
    soilMoisturePct,
    soilTemperatureC,
    soilEcDsM,
    batteryVoltageV,
  };
}

/**
 * Decodes Milesight EM500-SMTC soil probe TLV payload.
 */
export function decodeMilesightSoilPayload(dataHex: string): DecodedSoilData {
  const cleanHex = dataHex.replace(/^0x/i, '').replace(/[\s-]/g, '').toLowerCase();
  const bytes: number[] = [];
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes.push(parseInt(cleanHex.substring(i, i + 2), 16));
  }

  let batteryVoltageV = 3.6; // Default Li-SOCl2 nominal voltage if not present
  let soilTemperatureC = 20.0;
  let soilMoisturePct = 25.0;
  let soilEcDsM = 0.5;

  let i = 0;
  while (i < bytes.length) {
    const channelId = bytes[i++];
    const channelType = bytes[i++];

    // Battery (Channel 0x01, Type 0x75: 1 byte percentage)
    if (channelId === 0x01 && channelType === 0x75) {
      const batPct = bytes[i++];
      batteryVoltageV = Number((2.0 + (batPct / 100) * 1.6).toFixed(2));
    }
    // Temperature (Channel 0x03, Type 0x67: 2 bytes signed int16, 0.1°C)
    else if (channelId === 0x03 && channelType === 0x67) {
      let tempRaw = (bytes[i] << 8) | bytes[i + 1];
      if (tempRaw & 0x8000) tempRaw -= 0x10000;
      soilTemperatureC = Number((tempRaw / 10).toFixed(2));
      i += 2;
    }
    // Soil Moisture (Channel 0x04, Type 0x68: 1 byte or 2 bytes % in 0.5% or 0.1%)
    else if (channelId === 0x04 && channelType === 0x68) {
      const moistureRaw = bytes[i++];
      soilMoisturePct = Number((moistureRaw * 0.5).toFixed(2));
    }
    // Conductivity (Channel 0x05, Type 0x7b: 2 bytes uint16, µS/cm)
    else if (channelId === 0x05 && channelType === 0x7b) {
      const ecRaw = (bytes[i] << 8) | bytes[i + 1];
      soilEcDsM = Number((ecRaw / 1000).toFixed(3));
      i += 2;
    } else {
      // Unknown TLV entry, skip 1 byte
      i++;
    }
  }

  return {
    soilMoisturePct,
    soilTemperatureC,
    soilEcDsM,
    batteryVoltageV,
  };
}

/**
 * Decodes compact weather station LoRaWAN payload (air temp, humidity, rainfall, wind speed).
 */
export function decodeCompactWeatherPayload(
  dataHex: string
): Omit<WeatherTelemetrySample, 'deviceId' | 'timestamp'> {
  const cleanHex = dataHex.replace(/^0x/i, '').replace(/[\s-]/g, '').toLowerCase();
  if (cleanHex.length < 16) {
    throw new Error('Invalid weather station payload: expected at least 8 bytes');
  }

  const bytes: number[] = [];
  for (let i = 0; i < cleanHex.length; i += 2) {
    bytes.push(parseInt(cleanHex.substring(i, i + 2), 16));
  }

  // Bytes 0-1: Air Temp in 0.1°C (signed)
  let rawTemp = (bytes[0] << 8) | bytes[1];
  if (rawTemp & 0x8000) rawTemp -= 0x10000;
  const airTempC = Number((rawTemp / 10).toFixed(1));

  // Bytes 2-3: Humidity in 0.1%
  const rawHumidity = (bytes[2] << 8) | bytes[3];
  const relativeHumidityPct = Number((rawHumidity / 10).toFixed(1));

  // Bytes 4-5: Rainfall in 0.1mm
  const rawRain = (bytes[4] << 8) | bytes[5];
  const rainfallMm = Number((rawRain / 10).toFixed(1));

  // Bytes 6-7: Wind speed in 0.1 m/s
  const rawWind = (bytes[6] << 8) | bytes[7];
  const windSpeedMps = Number((rawWind / 10).toFixed(1));

  return {
    airTempC,
    relativeHumidityPct,
    rainfallMm,
    windSpeedMps,
  };
}

// ============================================================================
// 15-Minute Downsampling Rollup Engine
// ============================================================================

/**
 * Aggregates high-frequency raw soil telemetry samples into 15-minute time buckets
 * (:00, :15, :30, :45) to prevent network and storage bloat on smallholder 2G/3G clients.
 *
 * Computes min, max, average for moisture, temperature, EC, and battery.
 */
export function aggregate15MinuteRollup(samples: SoilTelemetrySample[]): TelemetryRollup15Min[] {
  if (!samples || samples.length === 0) {
    return [];
  }

  const groups = new Map<
    string,
    { deviceId: string; timeBucketStart: string; samples: SoilTelemetrySample[] }
  >();

  for (const sample of samples) {
    const bucketStartMs = Math.floor(sample.timestamp / ROLLUP_15_MIN_MS) * ROLLUP_15_MIN_MS;
    const timeBucketStart = new Date(bucketStartMs).toISOString();
    const groupKey = `${sample.deviceId}__${timeBucketStart}`;

    let group = groups.get(groupKey);
    if (!group) {
      group = { deviceId: sample.deviceId, timeBucketStart, samples: [] };
      groups.set(groupKey, group);
    }
    group.samples.push(sample);
  }

  const rollups: TelemetryRollup15Min[] = [];

  for (const group of groups.values()) {
    const count = group.samples.length;
    let sumMoisture = 0;
    let minMoisture = Infinity;
    let maxMoisture = -Infinity;

    let sumTemp = 0;
    let sumEc = 0;
    let minBattery = Infinity;

    for (const s of group.samples) {
      sumMoisture += s.soilMoisturePct;
      if (s.soilMoisturePct < minMoisture) minMoisture = s.soilMoisturePct;
      if (s.soilMoisturePct > maxMoisture) maxMoisture = s.soilMoisturePct;

      sumTemp += s.soilTemperatureC;
      sumEc += s.soilEcDsM;

      if (s.batteryVoltageV < minBattery) minBattery = s.batteryVoltageV;
    }

    rollups.push({
      deviceId: group.deviceId,
      timeBucketStart: group.timeBucketStart,
      sampleCount: count,
      avgMoisturePct: Number((sumMoisture / count).toFixed(2)),
      minMoisturePct: Number(minMoisture.toFixed(2)),
      maxMoisturePct: Number(maxMoisture.toFixed(2)),
      avgTempC: Number((sumTemp / count).toFixed(2)),
      avgEcDsM: Number((sumEc / count).toFixed(3)),
      minBatteryV: Number(minBattery.toFixed(3)),
    });
  }

  // Deterministic sort: ascending by timeBucketStart, then deviceId
  rollups.sort((a, b) => {
    const timeCmp = a.timeBucketStart.localeCompare(b.timeBucketStart);
    if (timeCmp !== 0) return timeCmp;
    return a.deviceId.localeCompare(b.deviceId);
  });

  return rollups;
}

// ============================================================================
// Agronomic Anomaly & Threshold Detector
// ============================================================================

/**
 * Analyzes soil telemetry samples against agronomic thresholds:
 * - Soil moisture < 18% -> CRITICAL alert WILTING_POINT
 * - Soil EC > 2.0 dS/m -> WARNING alert HIGH_SALINITY
 * - Battery voltage < 2.8V -> WARNING alert BATTERY_LOW
 * - Soil temperature > 35°C -> WARNING alert HEAT_STRESS
 */
export function detectAgronomicAnomalies(sample: SoilTelemetrySample): AgronomicAlert[] {
  const alerts: AgronomicAlert[] = [];

  // 1. Permanent Wilting Point (< 18%) -> CRITICAL
  if (sample.soilMoisturePct < AGRONOMIC_THRESHOLDS.WILTING_POINT_MOISTURE_PCT) {
    alerts.push({
      alertId: `alert_${sample.deviceId}_${sample.timestamp}_wilting_point`,
      deviceId: sample.deviceId,
      timestamp: sample.timestamp,
      severity: 'CRITICAL',
      type: 'WILTING_POINT',
      messageSw:
        'Unyevu wa udongo umeshuka chini ya 18% (Permanent Wilting Point). Washa umwagiliaji mara moja.',
      messageEn:
        'Soil moisture has dropped below 18% (Permanent Wilting Point). Activate irrigation immediately.',
      recommendedAction:
        'Turn on irrigation valves or schedule emergency drip cycle to prevent irreversible crop damage.',
    });
  }

  // 2. High Soil Salinity (> 2.0 dS/m) -> WARNING
  if (sample.soilEcDsM > AGRONOMIC_THRESHOLDS.HIGH_SALINITY_EC_DSM) {
    alerts.push({
      alertId: `alert_${sample.deviceId}_${sample.timestamp}_high_salinity`,
      deviceId: sample.deviceId,
      timestamp: sample.timestamp,
      severity: 'WARNING',
      type: 'HIGH_SALINITY',
      messageSw:
        'Kiwango cha chumvi kwenye udongo kimezidi 2.0 dS/m. Osha udongo kwa maji safi (leaching).',
      messageEn: 'Soil salinity exceeds 2.0 dS/m. Flush soil with clean water (leaching).',
      recommendedAction:
        'Apply leaching fraction with low-salinity irrigation water and inspect fertilizer dosage.',
    });
  }

  // 3. Sensor Battery Low (< 2.8V) -> WARNING
  if (sample.batteryVoltageV < AGRONOMIC_THRESHOLDS.BATTERY_LOW_VOLTS) {
    alerts.push({
      alertId: `alert_${sample.deviceId}_${sample.timestamp}_battery_low`,
      deviceId: sample.deviceId,
      timestamp: sample.timestamp,
      severity: 'WARNING',
      type: 'BATTERY_LOW',
      messageSw: 'Betri ya kihisi iko chini (2.8V). Badilisha betri.',
      messageEn: 'Sensor battery is low (<2.8V). Replace battery.',
      recommendedAction:
        'Schedule maintenance to replace 3.6V ER18505 / Li-SOCl2 battery pack to avoid telemetry dropout.',
    });
  }

  // 4. Heat Stress (> 35.0 °C) -> WARNING
  if (sample.soilTemperatureC > AGRONOMIC_THRESHOLDS.HEAT_STRESS_TEMP_C) {
    alerts.push({
      alertId: `alert_${sample.deviceId}_${sample.timestamp}_heat_stress`,
      deviceId: sample.deviceId,
      timestamp: sample.timestamp,
      severity: 'WARNING',
      type: 'HEAT_STRESS',
      messageSw:
        'Joto la udongo limezidi 35°C (Msongo wa Joto). Weka matandazo (mulching) kupunguza joto.',
      messageEn:
        'Soil temperature exceeds 35°C (Heat Stress). Apply organic mulch to cool root zone.',
      recommendedAction:
        'Apply organic mulching layer and irrigate during cooler evening hours to cool root zone.',
    });
  }

  return alerts;
}

// ============================================================================
// Webhook Processing Pipeline (ChirpStack / Helium)
// ============================================================================

/**
 * End-to-end ingest processor for LoRaWAN uplink webhooks.
 *
 * Accepts ChirpStack v4 / Helium webhook objects containing base64 or hex encoded data,
 * decodes the Dragino soil telemetry payload, and detects agronomic anomalies.
 */
export function processLoraUplinkWebhook(webhook: {
  devEui: string;
  deviceName?: string;
  fPort: number;
  data: string;
  rxInfo?: any[];
  txInfo?: any;
  timestamp?: number;
}): { sample: SoilTelemetrySample; alerts: AgronomicAlert[] } {
  if (!webhook || !webhook.devEui) {
    throw new Error('Invalid LoRaWAN webhook: missing devEui');
  }
  if (!webhook.data) {
    throw new Error('Invalid LoRaWAN webhook: missing payload data');
  }

  const deviceId = webhook.deviceName || webhook.devEui;
  const timestamp =
    typeof webhook.timestamp === 'number' && !Number.isNaN(webhook.timestamp)
      ? webhook.timestamp
      : Date.now();

  const dataHex = normalizeToHex(webhook.data);
  const decoded = decodeDraginoSoilPayload(dataHex);

  const sample: SoilTelemetrySample = {
    deviceId,
    timestamp,
    soilMoisturePct: decoded.soilMoisturePct,
    soilTemperatureC: decoded.soilTemperatureC,
    soilEcDsM: decoded.soilEcDsM,
    batteryVoltageV: decoded.batteryVoltageV,
  };

  const alerts = detectAgronomicAnomalies(sample);

  return { sample, alerts };
}
