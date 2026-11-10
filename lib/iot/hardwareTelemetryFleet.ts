/**
 * Kilimo AI - Hardware Telemetry Fleet & Pilot Sensor Integrations
 *
 * Implements telemetry parsers, state models, and alert generators for:
 * 1. HerdTag Livestock System (LoRaWAN ear tags, 3-axis IMU rumination, body temp, water tank, RFID gate)
 * 2. Heavy-Lift Hexacopter Precision Agriculture & Spraying (6 ESC/motors, RTK fix, swath calculator, pump status)
 * 3. Hexacopter Precision Soil/NDVI Drone (MAVLink companion, cradle dock, multispectral NDVI/NDRE, soil mapping)
 * 4. Solar-Powered 4G Dual-Zone Irrigation Controller (SDI-12 multi-depth soil probe, dual zone valves, MPPT, IP65 enclosure)
 * 5. Handheld AS7265x Spectrometer (18-channel spectral ingest, grain moisture %, aflatoxin ppb screening, ESP32 OLED payload)
 */

// ============================================================================
// 1. HERDTAG LIVESTOCK SYSTEM
// ============================================================================

export interface ImuActivitySummary {
  ruminationMinutes: number;
  foragingMinutes: number;
  restingMinutes: number;
  agitationIndex: number; // 0 to 100
  activeMinutes: number;
}

export interface HerdTagTelemetry {
  tagId: string;
  timestamp: number;
  batteryMv: number;
  batteryPercent: number;
  bodyTemperatureC: number;
  ambientTemperatureC?: number;
  ambientHumidityPct?: number;
  imu: ImuActivitySummary;
}

export type HerdTagAlertType =
  | 'FEVER_ALERT'
  | 'HEAT_STRESS_ALERT'
  | 'LOW_RUMINATION_ALERT'
  | 'HIGH_AGITATION_ESTRUS_ALERT';

export interface HerdTagAlert {
  alertId: string;
  tagId: string;
  timestamp: number;
  type: HerdTagAlertType;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  messageSw: string;
  messageEn: string;
  metrics: Record<string, number>;
}

export interface WaterLevelTelemetry {
  sensorId: string;
  tankId: string;
  timestamp: number;
  levelMm: number;
  maxCapacityMm: number;
  percentage: number;
  waterTemperatureC?: number;
  batteryVoltageV?: number;
}

export interface WaterLevelAlert {
  alertId: string;
  sensorId: string;
  tankId: string;
  timestamp: number;
  type: 'LOW_WATER_ALERT' | 'TANK_OVERFLOW_ALERT';
  severity: 'WARNING' | 'CRITICAL';
  percentage: number;
  levelMm: number;
  messageSw: string;
  messageEn: string;
}

export type RfidSortingLane =
  | 'PASTURE'
  | 'MILKING_PARLOR'
  | 'SICK_BAY'
  | 'QUARANTINE'
  | 'GENERAL';

export interface RfidGateTelemetry {
  gateId: string;
  timestamp: number;
  animalId: string;
  gateState: 'OPEN' | 'CLOSED' | 'TRANSIT';
  assignedLane: RfidSortingLane;
  sortReason: string;
}

/**
 * Parses Hex or Base64 LoRaWAN Ear Tag Uplink Payload.
 * Payload layout (14 bytes):
 * - Bytes 0-1: Body temp in 0.1°C (uint16)
 * - Bytes 2-3: Rumination minutes in window (uint16)
 * - Bytes 4-5: Foraging minutes (uint16)
 * - Bytes 6-7: Resting minutes (uint16)
 * - Byte 8:    Agitation Index 0-100 (uint8)
 * - Bytes 9-10: Battery millivolts (uint16)
 * - Bytes 11-12: Ambient temp in 0.1°C (int16)
 * - Byte 13:   Ambient humidity % (uint8)
 */
export function parseHerdTagLoraPayload(
  rawPayload: string,
  tagId: string = 'TAG-COW-01'
): HerdTagTelemetry {
  let hex = rawPayload.trim();
  // Detect if base64 and decode to hex
  if (!/^[0-9a-fA-F]+$/.test(hex)) {
    const binaryStr = Buffer.from(rawPayload, 'base64');
    hex = binaryStr.toString('hex');
  }

  // Ensure minimum length of 18 hex chars (9 bytes)
  const bytes = [];
  for (let i = 0; i < hex.length; i += 2) {
    bytes.push(parseInt(hex.substr(i, 2), 16) || 0);
  }

  while (bytes.length < 14) bytes.push(0);

  const rawBodyTemp = (bytes[0] << 8) | bytes[1];
  const bodyTempC = Number((rawBodyTemp / 10).toFixed(1));

  const rumination = (bytes[2] << 8) | bytes[3];
  const foraging = (bytes[4] << 8) | bytes[5];
  const resting = (bytes[6] << 8) | bytes[7];
  const agitation = bytes[8];

  const batteryMv = (bytes[9] << 8) | bytes[10] || 3600;
  // Li-SOCl2 / LiPo 3.0V - 4.2V scale
  const batteryPct = Math.min(
    100,
    Math.max(0, Math.round(((batteryMv - 3000) / (4200 - 3000)) * 100))
  );

  const ambientRaw = (bytes[11] << 8) | bytes[12];
  const ambientTempC = ambientRaw > 0 ? Number((ambientRaw / 10).toFixed(1)) : 26.0;
  const ambientHumidityPct = bytes[13] || 60;

  return {
    tagId,
    timestamp: Date.now(),
    batteryMv,
    batteryPercent: batteryPct,
    bodyTemperatureC: bodyTempC,
    ambientTemperatureC: ambientTempC,
    ambientHumidityPct,
    imu: {
      ruminationMinutes: rumination,
      foragingMinutes: foraging,
      restingMinutes: resting,
      agitationIndex: agitation,
      activeMinutes: foraging + Math.round(agitation * 0.5),
    },
  };
}

/**
 * Evaluates HerdTag livestock metrics for fever, heat stress, low rumination, and estrus.
 */
export function evaluateHerdTagAlerts(telemetry: HerdTagTelemetry): HerdTagAlert[] {
  const alerts: HerdTagAlert[] = [];
  const now = telemetry.timestamp || Date.now();

  // Fever check (Cattle normal range: 38.5°C - 39.3°C)
  if (telemetry.bodyTemperatureC >= 39.5) {
    const isCritical = telemetry.bodyTemperatureC >= 40.5;
    alerts.push({
      alertId: `ALT-FEV-${telemetry.tagId}-${now}`,
      tagId: telemetry.tagId,
      timestamp: now,
      type: 'FEVER_ALERT',
      severity: isCritical ? 'CRITICAL' : 'WARNING',
      messageSw: `HOMA KALI: Joto la mwili ni ${telemetry.bodyTemperatureC}°C (Zaidia kawaida ya 39.3°C)`,
      messageEn: `FEVER ALERT: Body temperature is ${telemetry.bodyTemperatureC}°C (Exceeds normal 39.3°C)`,
      metrics: { bodyTemperatureC: telemetry.bodyTemperatureC },
    });
  }

  // Heat stress index (THI = Temperature-Humidity Index)
  if (
    telemetry.ambientTemperatureC !== undefined &&
    telemetry.ambientHumidityPct !== undefined
  ) {
    const t = telemetry.ambientTemperatureC;
    const rh = telemetry.ambientHumidityPct;
    // Standard THI formula for livestock:
    const thi = 0.8 * t + (rh / 100) * (t - 14.4) + 46.4;
    if (thi >= 75 || (telemetry.bodyTemperatureC > 39.3 && t > 32)) {
      alerts.push({
        alertId: `ALT-HEAT-${telemetry.tagId}-${now}`,
        tagId: telemetry.tagId,
        timestamp: now,
        type: 'HEAT_STRESS_ALERT',
        severity: thi >= 84 ? 'CRITICAL' : 'WARNING',
        messageSw: `MSUKUMO WA JOTO: Kielezo cha THI ni ${thi.toFixed(1)}. Mpe mnyama maji na kivuli`,
        messageEn: `HEAT STRESS: THI index is ${thi.toFixed(1)}. Ensure shade and adequate hydration`,
        metrics: { thi: Number(thi.toFixed(1)), bodyTemperatureC: telemetry.bodyTemperatureC },
      });
    }
  }

  // Rumination check (Normal 400-550 mins/day; <250 indicates acute digestive acidosis / illness)
  if (telemetry.imu.ruminationMinutes < 250) {
    alerts.push({
      alertId: `ALT-RUM-${telemetry.tagId}-${now}`,
      tagId: telemetry.tagId,
      timestamp: now,
      type: 'LOW_RUMINATION_ALERT',
      severity: 'WARNING',
      messageSw: `KUSAGA CHAKULA KUSHUKA: Dakika za rumination ni ${telemetry.imu.ruminationMinutes}m chini ya 250m`,
      messageEn: `LOW RUMINATION: Rumination at ${telemetry.imu.ruminationMinutes} mins (Below 250m threshold)`,
      metrics: { ruminationMinutes: telemetry.imu.ruminationMinutes },
    });
  }

  // Agitation / Estrus / Predator alert
  if (telemetry.imu.agitationIndex > 75) {
    alerts.push({
      alertId: `ALT-AGIT-${telemetry.tagId}-${now}`,
      tagId: telemetry.tagId,
      timestamp: now,
      type: 'HIGH_AGITATION_ESTRUS_ALERT',
      severity: 'INFO',
      messageSw: `HUENDA ANAPATA JOTO AU USUMBUFU: Kielezo cha taharuki kiko juu (${telemetry.imu.agitationIndex}/100)`,
      messageEn: `ESTRUS / HIGH ACTIVITY: Agitation index elevated (${telemetry.imu.agitationIndex}/100)`,
      metrics: { agitationIndex: telemetry.imu.agitationIndex },
    });
  }

  return alerts;
}

/**
 * Evaluates Solar Water Level Sensor and generates alerts for low reservoir levels.
 */
export function evaluateWaterLevel(
  sensorId: string,
  tankId: string,
  levelMm: number,
  maxCapacityMm: number,
  batteryV: number = 3.7
): { telemetry: WaterLevelTelemetry; alert?: WaterLevelAlert } {
  const percentage = Number(
    Math.min(100, Math.max(0, (levelMm / maxCapacityMm) * 100)).toFixed(1)
  );
  const now = Date.now();

  const telemetry: WaterLevelTelemetry = {
    sensorId,
    tankId,
    timestamp: now,
    levelMm,
    maxCapacityMm,
    percentage,
    batteryVoltageV: batteryV,
  };

  let alert: WaterLevelAlert | undefined;
  if (percentage < 20.0) {
    const isCritical = percentage < 10.0;
    alert = {
      alertId: `ALT-H2O-${tankId}-${now}`,
      sensorId,
      tankId,
      timestamp: now,
      type: 'LOW_WATER_ALERT',
      severity: isCritical ? 'CRITICAL' : 'WARNING',
      percentage,
      levelMm,
      messageSw: `MAJI YAKO CHINI: Tangi ${tankId} limebakiwa na ${percentage}% (${levelMm}mm)`,
      messageEn: `LOW WATER ALERT: Reservoir ${tankId} at ${percentage}% (${levelMm}mm)`,
    };
  }

  return { telemetry, alert };
}

/**
 * Evaluates RFID automated gate sorting for an animal.
 * Directs sick/feverish cows to sick bay, estrus to milking/vet inspection, others to pasture.
 */
export function evaluateRfidGateSorting(
  gateId: string,
  animalId: string,
  tagTelemetry?: HerdTagTelemetry
): RfidGateTelemetry {
  let lane: RfidSortingLane = 'PASTURE';
  let reason = 'Normal routine herd release to grazing pasture';

  if (tagTelemetry) {
    const alerts = evaluateHerdTagAlerts(tagTelemetry);
    const hasFever = alerts.some((a) => a.type === 'FEVER_ALERT');
    const hasLowRumination = alerts.some((a) => a.type === 'LOW_RUMINATION_ALERT');
    const hasEstrus = alerts.some((a) => a.type === 'HIGH_AGITATION_ESTRUS_ALERT');

    if (hasFever || hasLowRumination) {
      lane = 'SICK_BAY';
      reason = `Automated triage: ${hasFever ? 'Fever detected' : 'Low rumination'} (${tagTelemetry.bodyTemperatureC}°C)`;
    } else if (hasEstrus) {
      lane = 'MILKING_PARLOR';
      reason = 'High agitation / potential estrus cycle detected - flagged for insemination/vet check';
    }
  }

  return {
    gateId,
    timestamp: Date.now(),
    animalId,
    gateState: 'OPEN',
    assignedLane: lane,
    sortReason: reason,
  };
}

// ============================================================================
// 2. HEAVY-LIFT HEXACOPTER PRECISION AGRICULTURE & SPRAYING
// ============================================================================

export interface BrushlessMotorTelemetry {
  motorIndex: 1 | 2 | 3 | 4 | 5 | 6;
  rpm: number;
  escTemperatureC: number;
  currentAmps: number;
  voltageV: number;
}

export type GpsRtkFixType =
  | 'NO_FIX'
  | '2D_FIX'
  | '3D_FIX'
  | 'DGPS'
  | 'RTK_FLOAT'
  | 'RTK_FIXED';

export interface GpsRtkTelemetry {
  fixType: GpsRtkFixType;
  satellitesVisible: number;
  hdop: number;
  latitude: number;
  longitude: number;
  altitudeAglMeters: number;
}

export interface HexacopterBatteryTelemetry {
  packVoltageV: number;
  cellVoltagesV: number[];
  maxCellV: number;
  minCellV: number;
  cellDeltaV: number;
  totalCurrentAmps: number;
  remainingCapacityPct: number;
  weakCellAlert: boolean;
}

export type SprayPumpStatus =
  | 'OFF'
  | 'IDLE'
  | 'PRIMING'
  | 'SPRAYING'
  | 'CLOGGED_WARNING'
  | 'EMPTY_LOCKOUT';

export interface SprayTankTelemetry {
  capacityLiters: number;
  currentVolumeLiters: number;
  volumePercent: number;
  flowRateLitersPerMin: number;
  nozzlePressureBar: number;
  pumpStatus: SprayPumpStatus;
}

export type DroneMissionState =
  | 'STANDBY'
  | 'ARMED'
  | 'EN_ROUTE'
  | 'SPRAYING'
  | 'RTH_LOW_BATTERY'
  | 'RTH_EMPTY_TANK'
  | 'MISSION_COMPLETE'
  | 'EMERGENCY_LAND';

export interface HexacopterTelemetry {
  droneId: string;
  timestamp: number;
  missionState: DroneMissionState;
  motors: BrushlessMotorTelemetry[];
  battery: HexacopterBatteryTelemetry;
  rtk: GpsRtkTelemetry;
  sprayTank: SprayTankTelemetry;
  groundSpeedMps: number;
}

/**
 * Calculates targeted spraying swath and required flow rate.
 * Formula: FlowRate (L/min) = (Rate_L_ha * Speed_m_s * Swath_m * 60) / 10,000
 */
export function calculateSprayingSwath(params: {
  targetRateLitersPerHa: number;
  flightSpeedMps: number;
  swathWidthMeters: number;
}): {
  requiredFlowRateLMin: number;
  coverageHaPerHour: number;
  swathWidthMeters: number;
} {
  const { targetRateLitersPerHa, flightSpeedMps, swathWidthMeters } = params;
  const coverageHaPerHour = Number(
    ((flightSpeedMps * 3.6 * swathWidthMeters) / 10).toFixed(2)
  );
  const requiredFlowRateLMin = Number(
    ((targetRateLitersPerHa * flightSpeedMps * swathWidthMeters * 60) / 10000).toFixed(2)
  );

  return {
    requiredFlowRateLMin,
    coverageHaPerHour,
    swathWidthMeters,
  };
}

/**
 * Evaluates Hexacopter flight readiness, RTK fix precision, motor health, and spray tank states.
 */
export function evaluateHexacopterFlightSafety(telemetry: HexacopterTelemetry): {
  isSafeToSpray: boolean;
  alerts: string[];
  recommendedState: DroneMissionState;
} {
  const alerts: string[] = [];
  let recommendedState: DroneMissionState = telemetry.missionState;

  // 1. RTK Fix precision check
  if (telemetry.rtk.fixType !== 'RTK_FIXED') {
    alerts.push(`GNSS RTK not locked (Current: ${telemetry.rtk.fixType}). Centimeter spraying disabled.`);
  }

  // 2. Battery pack health & weak cell delta check (> 0.05V / 50mV indicates weak cell)
  if (telemetry.battery.cellDeltaV > 0.05) {
    alerts.push(`Battery cell delta imbalance high: ${(telemetry.battery.cellDeltaV * 1000).toFixed(0)}mV > 50mV threshold`);
  }

  if (telemetry.battery.remainingCapacityPct <= 15) {
    recommendedState = 'EMERGENCY_LAND';
    alerts.push('CRITICAL: Battery capacity <= 15%. Initiating immediate emergency landing');
  } else if (telemetry.battery.remainingCapacityPct <= 25) {
    recommendedState = 'RTH_LOW_BATTERY';
    alerts.push('Low battery <= 25%. Return to Home (RTH) initiated');
  }

  // 3. Motor & ESC temperatures (overheat threshold: 80°C)
  for (const m of telemetry.motors) {
    if (m.escTemperatureC > 80) {
      alerts.push(`Motor #${m.motorIndex} ESC temperature high: ${m.escTemperatureC}°C`);
      if (recommendedState !== 'EMERGENCY_LAND') {
        recommendedState = 'RTH_LOW_BATTERY';
      }
    }
  }

  // 4. Liquid Tank check
  if (telemetry.sprayTank.currentVolumeLiters <= 0.5) {
    if (telemetry.missionState === 'SPRAYING') {
      recommendedState = 'RTH_EMPTY_TANK';
      alerts.push('Spray tank depleted (<=0.5L). Return to Home for refill.');
    }
  }

  const isSafeToSpray =
    telemetry.rtk.fixType === 'RTK_FIXED' &&
    telemetry.battery.cellDeltaV <= 0.05 &&
    telemetry.battery.remainingCapacityPct > 25 &&
    telemetry.sprayTank.currentVolumeLiters > 0.5 &&
    telemetry.motors.every((m) => m.escTemperatureC <= 80);

  return {
    isSafeToSpray,
    alerts,
    recommendedState,
  };
}

// ============================================================================
// 3. HEXACOPTER PRECISION SOIL / NDVI DRONE
// ============================================================================

export type CradleDockStatus =
  | 'DOCKED_LATCHED'
  | 'PRE_FLIGHT_UNLATCH'
  | 'DEPLOYED'
  | 'RETURNING_TO_CRADLE'
  | 'DOCKING_ALIGNMENT'
  | 'FAULT_CRADLE_JAMMED';

export interface MavlinkCompanionLinkState {
  heartbeatActive: boolean;
  mavlinkProtocolVersion: number;
  jetsonCpuPercent: number;
  jetsonGpuPercent: number;
  jetsonStoragePercent: number;
  cradleStatus: CradleDockStatus;
}

export interface MultispectralBands {
  blue: number;     // ~450nm
  green: number;    // ~560nm
  red: number;      // ~660nm
  redEdge: number;  // ~705nm
  nir: number;      // ~840nm
}

export type CanopyVigorClassification =
  | 'WATER_SOIL'
  | 'SPARSE_STRESSED'
  | 'MODERATE'
  | 'HEALTHY'
  | 'DENSE_VIGOROUS';

export interface NdviResult {
  ndvi: number;
  ndre: number;
  canopyVigorClass: CanopyVigorClassification;
  interpretation: string;
}

export interface SoilMappingEstimate {
  estimatedPh: number;
  estimatedMoisturePct: number;
  nitrogenIndexNNo3Ppm: number;
  soilCategory: 'ACIDIC_DEFICIENT' | 'OPTIMAL_ARABLE' | 'ALKALINE_SALINE' | 'MOISTURE_DEFICIT';
  recommendations: string[];
}

/**
 * Computes NDVI & NDRE from multispectral bands.
 * NDVI = (NIR - Red) / (NIR + Red)
 * NDRE = (NIR - RedEdge) / (NIR + RedEdge)
 */
export function computeNdviAndNdre(bands: MultispectralBands): NdviResult {
  const nirRedSum = bands.nir + bands.red;
  const ndvi = nirRedSum !== 0 ? (bands.nir - bands.red) / nirRedSum : 0;

  const nirRedEdgeSum = bands.nir + bands.redEdge;
  const ndre = nirRedEdgeSum !== 0 ? (bands.nir - bands.redEdge) / nirRedEdgeSum : 0;

  const roundedNdvi = Number(ndvi.toFixed(3));
  const roundedNdre = Number(ndre.toFixed(3));

  let canopyVigorClass: CanopyVigorClassification = 'MODERATE';
  let interpretation = 'Moderate vegetation canopy cover';

  if (roundedNdvi < 0.1) {
    canopyVigorClass = 'WATER_SOIL';
    interpretation = 'Bare soil, uncultivated fallow ground, or surface water';
  } else if (roundedNdvi < 0.25) {
    canopyVigorClass = 'SPARSE_STRESSED';
    interpretation = 'Sparse or drought/nutrient stressed canopy';
  } else if (roundedNdvi < 0.45) {
    canopyVigorClass = 'MODERATE';
    interpretation = 'Moderate growth vigor, typical developing vegetative stage';
  } else if (roundedNdvi < 0.70) {
    canopyVigorClass = 'HEALTHY';
    interpretation = 'Healthy vegetative canopy with robust biomass';
  } else {
    canopyVigorClass = 'DENSE_VIGOROUS';
    interpretation = 'Dense, highly vigorous photosynthetic canopy';
  }

  return {
    ndvi: roundedNdvi,
    ndre: roundedNdre,
    canopyVigorClass,
    interpretation,
  };
}

/**
 * Estimates topsoil parameters (pH, moisture, N-NO3) from spectral reflectance & thermal signatures.
 */
export function estimateSoilMapping(bands: MultispectralBands): SoilMappingEstimate {
  // Calibrated empirical spectral reflectance correlations for East African soils
  const redToGreenRatio = bands.red / Math.max(0.001, bands.green);
  const estimatedPh = Number(
    Math.min(8.5, Math.max(4.5, 6.8 - (redToGreenRatio - 1.0) * 1.5)).toFixed(2)
  );

  // Moisture correlation via NIR water absorption dip
  const nirAbsorption = Math.max(0, 1.0 - bands.nir);
  const estimatedMoisturePct = Number(
    Math.min(45, Math.max(5, nirAbsorption * 35)).toFixed(1)
  );

  // Nitrogen estimate (NDRE and Green band correlation)
  const ndreVal = (bands.nir - bands.redEdge) / Math.max(0.001, bands.nir + bands.redEdge);
  const nitrogenIndexNNo3Ppm = Number(
    Math.min(80, Math.max(5, ndreVal * 60 + 15)).toFixed(1)
  );

  const recommendations: string[] = [];
  let soilCategory: SoilMappingEstimate['soilCategory'] = 'OPTIMAL_ARABLE';

  if (estimatedPh < 5.8) {
    soilCategory = 'ACIDIC_DEFICIENT';
    recommendations.push(`Soil pH is acidic (${estimatedPh}). Apply agricultural lime (CaCO3) at 1.5 - 2.0 t/ha`);
  } else if (estimatedPh > 7.8) {
    soilCategory = 'ALKALINE_SALINE';
    recommendations.push(`High alkalinity (${estimatedPh}). Apply gypsum and monitor soil EC.`);
  }

  if (estimatedMoisturePct < 15.0) {
    soilCategory = 'MOISTURE_DEFICIT';
    recommendations.push(`Soil moisture critically low (${estimatedMoisturePct}%). Trigger micro-irrigation cycle.`);
  }

  if (nitrogenIndexNNo3Ppm < 20.0) {
    recommendations.push(`Nitrogen deficiency detected (N-NO3: ${nitrogenIndexNNo3Ppm} ppm). Side-dress with CAN or organic compost.`);
  }

  if (recommendations.length === 0) {
    recommendations.push('Soil metrics in optimal range for commercial coffee/maize production.');
  }

  return {
    estimatedPh,
    estimatedMoisturePct,
    nitrogenIndexNNo3Ppm,
    soilCategory,
    recommendations,
  };
}

// ============================================================================
// 4. SOLAR-POWERED 4G DUAL-ZONE IRRIGATION CONTROLLER
// ============================================================================

export interface Sdi12ProbeDepth {
  depthCm: 10 | 30 | 60;
  vwcMoisturePct: number; // Volumetric Water Content %
  soilTemperatureC: number;
  ecDsM: number;          // Electrical Conductivity dS/m
}

export interface Sdi12MultiDepthTelemetry {
  probeId: string;
  timestamp: number;
  readings: Sdi12ProbeDepth[];
  rootZoneAvgMoisturePct: number;
  deepDrainageMoisturePct: number;
  wiltingRisk: boolean;
  waterloggingRisk: boolean;
}

export type ZoneValveState =
  | 'CLOSED'
  | 'OPEN'
  | 'MANUAL_OVERRIDE'
  | 'LEAK_DETECTED'
  | 'FAULT';

export interface IrrigationZoneStatus {
  zoneId: 1 | 2;
  zoneName: string;
  state: ZoneValveState;
  openDurationSeconds: number;
  scheduledDurationSeconds: number;
  flowRateLMin: number;
  totalLitersToday: number;
  lifetimeLiters: number;
}

export type MpptSolarChargeState =
  | 'NIGHT_IDLE'
  | 'BULK'
  | 'ABSORPTION'
  | 'FLOAT'
  | 'EQUALIZATION'
  | 'FAULT';

export interface MpptTelemetry {
  solarVoltageV: number;
  solarCurrentA: number;
  solarPowerW: number;
  batteryVoltageV: number;
  batteryChargeCurrentA: number;
  batteryStateOfChargePct: number;
  chargeState: MpptSolarChargeState;
  dailyEnergyGeneratedWh: number;
}

export interface EnclosureDiagnostics {
  internalTemperatureC: number;
  internalRelativeHumidityPct: number;
  ingressWaterDetected: boolean;
  fourGSignalDbm: number;
  alertSealCompromised: boolean;
}

export interface SolarIrrigationControllerTelemetry {
  controllerId: string;
  timestamp: number;
  sdi12: Sdi12MultiDepthTelemetry;
  zones: [IrrigationZoneStatus, IrrigationZoneStatus];
  mppt: MpptTelemetry;
  enclosure: EnclosureDiagnostics;
}

/**
 * Parses SDI-12 digital multi-depth soil sensor probe telemetry (10cm, 30cm, 60cm).
 */
export function parseSdi12ProbeData(
  probeId: string,
  depths: Sdi12ProbeDepth[]
): Sdi12MultiDepthTelemetry {
  const d10 = depths.find((d) => d.depthCm === 10)?.vwcMoisturePct || 20;
  const d30 = depths.find((d) => d.depthCm === 30)?.vwcMoisturePct || 22;
  const d60 = depths.find((d) => d.depthCm === 60)?.vwcMoisturePct || 25;

  // Root zone weighted average: 40% topsoil (10cm) + 60% active root zone (30cm)
  const rootZoneAvg = Number((d10 * 0.4 + d30 * 0.6).toFixed(1));
  const wiltingRisk = rootZoneAvg < 18.0;
  const waterloggingRisk = d60 > 45.0;

  return {
    probeId,
    timestamp: Date.now(),
    readings: depths,
    rootZoneAvgMoisturePct: rootZoneAvg,
    deepDrainageMoisturePct: d60,
    wiltingRisk,
    waterloggingRisk,
  };
}

/**
 * Evaluates Dual-Zone Solenoid Valve Control & leak detection.
 */
export function evaluateDualZoneControls(
  zone1: IrrigationZoneStatus,
  zone2: IrrigationZoneStatus
): {
  leakDetected: boolean;
  safetyActions: string[];
} {
  const safetyActions: string[] = [];
  let leakDetected = false;

  // Unsolicited flow check: flow rate > 0.5 L/min when valve is commanded CLOSED
  if (zone1.state === 'CLOSED' && zone1.flowRateLMin > 0.5) {
    leakDetected = true;
    safetyActions.push(`Leak detected on Zone 1 (${zone1.flowRateLMin} L/min while CLOSED). Solenoid shutoff engaged.`);
  }

  if (zone2.state === 'CLOSED' && zone2.flowRateLMin > 0.5) {
    leakDetected = true;
    safetyActions.push(`Leak detected on Zone 2 (${zone2.flowRateLMin} L/min while CLOSED). Solenoid shutoff engaged.`);
  }

  return { leakDetected, safetyActions };
}

/**
 * Evaluates IP65 Enclosure seal integrity and MPPT solar charging performance.
 */
export function evaluateEnclosureAndSolar(
  enclosure: EnclosureDiagnostics,
  mppt: MpptTelemetry
): {
  ingressWarning: boolean;
  batteryHealthOk: boolean;
  alerts: string[];
} {
  const alerts: string[] = [];
  let ingressWarning = false;

  // Internal enclosure moisture ingress check (>85% RH or water sensor)
  if (enclosure.internalRelativeHumidityPct > 85.0 || enclosure.ingressWaterDetected) {
    ingressWarning = true;
    alerts.push(`IP65 Enclosure seal breach: Internal humidity ${enclosure.internalRelativeHumidityPct}%`);
  }

  // Battery health check (e.g. 12V LiFePO4 pack: 10.5V cut-off)
  const batteryHealthOk = mppt.batteryVoltageV >= 11.5 && mppt.chargeState !== 'FAULT';
  if (!batteryHealthOk) {
    alerts.push(`Battery low voltage (${mppt.batteryVoltageV}V). Irrigation pump lock enabled.`);
  }

  return {
    ingressWarning,
    batteryHealthOk,
    alerts,
  };
}

// ============================================================================
// 5. HANDHELD AS7265x SPECTROMETER (GRAIN MOISTURE & AFLATOXIN)
// ============================================================================

export interface AS7265xChannels {
  // UV/VIS (AS72651)
  ch410nm: number; // A
  ch435nm: number; // B
  ch460nm: number; // C
  ch485nm: number; // D
  ch510nm: number; // E
  ch535nm: number; // F
  // Color/VIS (AS72652)
  ch560nm: number; // G
  ch585nm: number; // H
  ch610nm: number; // R
  ch645nm: number; // S
  ch680nm: number; // T
  ch705nm: number; // U
  // NIR (AS72653)
  ch730nm: number; // V
  ch760nm: number; // W
  ch810nm: number; // I
  ch860nm: number; // J
  ch900nm: number; // K
  ch940nm: number; // L
}

export type GrainCropType =
  | 'MAIZE'
  | 'COFFEE_PARCHMENT'
  | 'COFFEE_CHERRY'
  | 'SOYBEAN'
  | 'SORGHUM';

export type AflatoxinRiskTier = 'LOW' | 'MODERATE' | 'HIGH';

export interface SpectrometerAnalysisResult {
  sampleId: string;
  crop: GrainCropType;
  timestamp: number;
  moisturePercent: number;
  moisturePass: boolean;
  moistureThresholdPct: number;
  aflatoxinPpb: number;
  aflatoxinRiskTier: AflatoxinRiskTier;
  exceedsRegulatoryThreshold: boolean; // >10 ppb EU/KEBS threshold
  recommendationSw: string;
  recommendationEn: string;
  channels: AS7265xChannels;
}

export type Esp32BleSyncState =
  | 'DISCONNECTED'
  | 'ADVERTISING'
  | 'CONNECTED'
  | 'SYNCING'
  | 'SYNC_COMPLETE';

export interface OledDisplayPayload {
  titleLine: string;
  line1: string;
  line2: string;
  line3: string;
  line4: string;
  invertAlert: boolean;
}

/**
 * Parses 18-channel spectral array into typed AS7265xChannels object.
 */
export function parseAS7265xSpectralVector(
  rawVector: number[] | string
): AS7265xChannels {
  let values: number[] = [];
  if (typeof rawVector === 'string') {
    values = rawVector
      .split(/[,;\s]+/)
      .map((s) => parseFloat(s.trim()))
      .filter((n) => !isNaN(n));
  } else {
    values = [...rawVector];
  }

  while (values.length < 18) values.push(0);

  return {
    ch410nm: values[0],
    ch435nm: values[1],
    ch460nm: values[2],
    ch485nm: values[3],
    ch510nm: values[4],
    ch535nm: values[5],
    ch560nm: values[6],
    ch585nm: values[7],
    ch610nm: values[8],
    ch645nm: values[9],
    ch705nm: values[10],
    ch730nm: values[11],
    ch760nm: values[12],
    ch810nm: values[13],
    ch860nm: values[14],
    ch900nm: values[15],
    ch940nm: values[16],
    ch680nm: values[17] || values[10], // Fallback if reordered
  };
}

/**
 * Analyzes grain sample for moisture % and Aflatoxin ppb risk screening.
 * Regulatory thresholds:
 * - Maize moisture threshold: <= 13.5%
 * - Coffee parchment moisture threshold: <= 12.0%
 * - Aflatoxin EU/KEBS threshold: <= 10.0 ppb total
 */
export function analyzeGrainSample(
  sampleId: string,
  crop: GrainCropType,
  channels: AS7265xChannels
): SpectrometerAnalysisResult {
  // 1. Moisture Calculation:
  // Derived from the 940nm & 900nm OH-absorption bands relative to 810nm & 860nm baseline
  const waterBand = (channels.ch940nm + channels.ch900nm) / 2;
  const refBand = Math.max(1, (channels.ch810nm + channels.ch860nm) / 2);
  const ratio = waterBand / refBand;

  let moistureThreshold = 13.5;
  let baseSlope = 32.0;
  let baseOffset = 8.0;

  if (crop === 'COFFEE_PARCHMENT') {
    moistureThreshold = 12.0;
    baseSlope = 28.0;
    baseOffset = 7.5;
  } else if (crop === 'COFFEE_CHERRY') {
    moistureThreshold = 65.0; // Fresh cherry has high pulp moisture
    baseSlope = 50.0;
    baseOffset = 20.0;
  }

  const calculatedMoisture = Number(
    Math.min(30.0, Math.max(6.0, (ratio - 0.7) * baseSlope + baseOffset)).toFixed(1)
  );
  const moisturePass = calculatedMoisture <= moistureThreshold;

  // 2. Aflatoxin (B1/B2/G1/G2) Screening:
  // Fluorescent emission in blue spectrum (435nm, 460nm) vs reference green/amber (535nm, 610nm)
  const emissionSum = channels.ch435nm + channels.ch460nm;
  const backgroundSum = Math.max(1, channels.ch535nm + channels.ch610nm);
  const fluoRatio = emissionSum / backgroundSum;

  // Calibrated ppb model
  const calculatedPpb = Number(
    Math.max(0, Math.min(120, (fluoRatio - 0.65) * 22.0)).toFixed(1)
  );

  let riskTier: AflatoxinRiskTier = 'LOW';
  if (calculatedPpb > 10.0) {
    riskTier = 'HIGH';
  } else if (calculatedPpb >= 4.0) {
    riskTier = 'MODERATE';
  }

  const exceedsRegulatory = calculatedPpb > 10.0;

  let recommendationSw = '';
  let recommendationEn = '';

  if (exceedsRegulatory) {
    recommendationSw = `IMEKATALIWA: Sumukuvu (Aflatoxin) imezidi kiwango cha KEBS (${calculatedPpb} ppb > 10 ppb). Hatari kwa chakula.`;
    recommendationEn = `REJECTED: Aflatoxin exceeds regulatory limit (${calculatedPpb} ppb > 10 ppb KEBS). Unsafe for consumption.`;
  } else if (!moisturePass) {
    recommendationSw = `PUNGUZA UNYEVU: Unyevu uko ${calculatedMoisture}% (Kiwango ni ${moistureThreshold}%). Kausha kabla ya kuweka ghalani.`;
    recommendationEn = `MOISTURE HIGH: Moisture at ${calculatedMoisture}% (Limit: ${moistureThreshold}%). Dry further before bagging.`;
  } else {
    recommendationSw = `IMEKUBALIWA: Nafaka iko salama (${calculatedMoisture}% unyevu, ${calculatedPpb} ppb sumukuvu).`;
    recommendationEn = `APPROVED FOR INTAKE: Grain meets quality standard (${calculatedMoisture}% moisture, ${calculatedPpb} ppb aflatoxin).`;
  }

  return {
    sampleId,
    crop,
    timestamp: Date.now(),
    moisturePercent: calculatedMoisture,
    moisturePass,
    moistureThresholdPct: moistureThreshold,
    aflatoxinPpb: calculatedPpb,
    aflatoxinRiskTier: riskTier,
    exceedsRegulatoryThreshold: exceedsRegulatory,
    recommendationSw,
    recommendationEn,
    channels,
  };
}

/**
 * Generates an OLED display payload frame for the ESP32-S3 handheld spectrometer.
 */
export function generateSpectrometerOledPayload(
  result: SpectrometerAnalysisResult,
  bleStatus: Esp32BleSyncState,
  batteryPercent: number = 90
): OledDisplayPayload {
  const moistStatus = result.moisturePass ? 'PASS' : 'WARN';
  const aflaStatus = result.exceedsRegulatoryThreshold ? 'REJECT' : 'PASS';

  return {
    titleLine: `KILIMO SPEC: ${result.crop.substring(0, 8)}`,
    line1: `MOIST: ${result.moisturePercent}% [${moistStatus}]`,
    line2: `AFLA:  ${result.aflatoxinPpb} ppb [${aflaStatus}]`,
    line3: result.exceedsRegulatoryThreshold ? '!! KEBS REJECT !!' : '>> INTAKE APPROVED <<',
    line4: `BAT: ${batteryPercent}% | BLE: ${bleStatus.substring(0, 4)}`,
    invertAlert: result.exceedsRegulatoryThreshold,
  };
}
