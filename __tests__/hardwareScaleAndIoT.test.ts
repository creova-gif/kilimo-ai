/**
 * Kilimo AI - Hardware Scale Driver & IoT Telemetry Fleet Test Suite
 *
 * Covers:
 * 1. RS-232 / BLE Scale Driver: Avery Weigh-Tronix, Scaletec, Mettler Toledo, Cardinal
 * 2. Scale Stability Settlement Filter, Zeroing, Taring, Calibration Check
 * 3. ESC/POS Thermal Printer Calibration Slip & Pairing Workflow
 * 4. HerdTag Livestock System: LoRaWAN, Rumination, Heat Stress/Fever, Tank Level, RFID Gate
 * 5. Hexacopter Precision Spray Controller, RTK Fix, Swath Calculator
 * 6. Hexacopter Multispectral Drone: MAVLink Cradle, NDVI/NDRE, Soil Mapping
 * 7. Solar 4G Dual-Zone Irrigation Controller & SDI-12 Multi-Depth Probe
 * 8. Handheld AS7265x 18-Channel Spectrometer: Moisture & Aflatoxin Screening
 */

import {
  ScaleStreamParser,
  ScaleStabilityFilter,
  WeighbridgeScaleDriver,
  ScaleReading,
} from '../lib/hardware/scaleDriver';

import {
  ThermalPrinterDriver,
  generateCalibrationSlip,
  ESC_POS_COMMANDS,
} from '../lib/hardware/thermalPrinter';

import {
  parseHerdTagLoraPayload,
  evaluateHerdTagAlerts,
  evaluateWaterLevel,
  evaluateRfidGateSorting,
  calculateSprayingSwath,
  evaluateHexacopterFlightSafety,
  computeNdviAndNdre,
  estimateSoilMapping,
  parseSdi12ProbeData,
  evaluateDualZoneControls,
  evaluateEnclosureAndSolar,
  parseAS7265xSpectralVector,
  analyzeGrainSample,
  generateSpectrometerOledPayload,
  HexacopterTelemetry,
} from '../lib/iot/hardwareTelemetryFleet';

describe('1. Industrial Wet Mill Scale Driver & Weighbridge Stream Parser', () => {
  test('parses Avery Weigh-Tronix continuous ASCII string (Gross, Stable & Unstable)', () => {
    const stableLine = 'ST,GS,+00142.50,kg';
    const reading = ScaleStreamParser.parseLine(stableLine, 'AVERY_WEIGH_TRONIX');

    expect(reading).not.toBeNull();
    expect(reading?.grossWeightKg).toBe(142.5);
    expect(reading?.netWeightKg).toBe(142.5);
    expect(reading?.isStable).toBe(true);
    expect(reading?.statusFlag).toBe('OK');
    expect(reading?.indicator).toBe('AVERY_WEIGH_TRONIX');

    const motionLine = 'US,GS,+00141.20,kg';
    const motionReading = ScaleStreamParser.parseLine(motionLine, 'AVERY_WEIGH_TRONIX');
    expect(motionReading?.isStable).toBe(false);
    expect(motionReading?.statusFlag).toBe('MOTION');
  });

  test('parses Scaletec continuous ASCII string', () => {
    const line = 'WT: 142.5 KG GR STABLE';
    const reading = ScaleStreamParser.parseLine(line, 'SCALETEC');

    expect(reading).not.toBeNull();
    expect(reading?.grossWeightKg).toBe(142.5);
    expect(reading?.isStable).toBe(true);
    expect(reading?.indicator).toBe('SCALETEC');

    const motionLine = 'WT: 142.5 KG GR MOTION';
    const motion = ScaleStreamParser.parseLine(motionLine, 'SCALETEC');
    expect(motion?.isStable).toBe(false);
  });

  test('parses Mettler Toledo SICS continuous stream', () => {
    const stableLine = 'ST G   142.50 kg';
    const reading = ScaleStreamParser.parseLine(stableLine, 'METTLER_TOLEDO');

    expect(reading).not.toBeNull();
    expect(reading?.grossWeightKg).toBe(142.5);
    expect(reading?.isStable).toBe(true);

    const dynamicLine = 'S D     142.50 kg';
    const dynamicReading = ScaleStreamParser.parseLine(dynamicLine, 'METTLER_TOLEDO');
    expect(dynamicReading?.isStable).toBe(false);
  });

  test('parses Cardinal continuous string with motion flag', () => {
    const stableLine = ' 00142.50 kg GR';
    const reading = ScaleStreamParser.parseLine(stableLine, 'CARDINAL');
    expect(reading?.grossWeightKg).toBe(142.5);
    expect(reading?.isStable).toBe(true);

    const motionLine = 'M+00142.50kg GR';
    const motionReading = ScaleStreamParser.parseLine(motionLine, 'CARDINAL');
    expect(motionReading?.isStable).toBe(false);
  });

  test('handles chunked serial stream with STX/ETX line frames', () => {
    const parser = new ScaleStreamParser();

    // Push partial chunk
    const r1 = parser.pushChunk('ST,GS,+0014');
    expect(r1.length).toBe(0);

    // Complete chunk with newline
    const r2 = parser.pushChunk('2.50,kg\r\n');
    expect(r2.length).toBe(1);
    expect(r2[0].grossWeightKg).toBe(142.5);

    // Frame with STX / ETX delimiters
    const r3 = parser.pushChunk('\x02ST,GS,+00085.00,kg\x03');
    expect(r3.length).toBe(1);
    expect(r3[0].grossWeightKg).toBe(85.0);
  });
});

describe('2. Scale Stability Detection Filter, Tare & Zero Calibration', () => {
  const makeSample = (weight: number, isStable = true, timestampOffset = 0): ScaleReading => ({
    raw: `TEST ${weight}`,
    timestamp: 100000 + timestampOffset,
    indicator: 'AVERY_WEIGH_TRONIX',
    grossWeightKg: weight,
    tareWeightKg: 0,
    netWeightKg: weight,
    isStable,
    unit: 'kg',
    statusFlag: isStable ? 'OK' : 'MOTION',
  });

  test('blocks ticket issuance while weight fluctuates or indicator reports motion', () => {
    const filter = new ScaleStabilityFilter({
      durationMs: 500,
      toleranceKg: 0.05,
      minSamples: 3,
      minWeightKg: 1.0,
    });

    // Sample with motion
    const res1 = filter.addSample(makeSample(120.0, false, 0));
    expect(res1.isSettled).toBe(false);

    // Fluctuating samples exceeding ±0.05kg tolerance
    filter.addSample(makeSample(120.0, true, 100));
    filter.addSample(makeSample(120.8, true, 200));
    const res3 = filter.addSample(makeSample(121.2, true, 300));

    expect(res3.isSettled).toBe(false);
    expect(filter.canIssueTicket().allowed).toBe(false);
  });

  test('confirms settled weight when consecutive samples stay within tolerance', () => {
    const filter = new ScaleStabilityFilter({
      durationMs: 500,
      toleranceKg: 0.05,
      minSamples: 3,
      minWeightKg: 1.0,
    });

    filter.addSample(makeSample(142.5, true, 0));
    filter.addSample(makeSample(142.52, true, 150));
    const res = filter.addSample(makeSample(142.51, true, 300));

    expect(res.isSettled).toBe(true);
    expect(res.settledWeightKg).toBe(142.51);

    const ticketCheck = filter.canIssueTicket();
    expect(ticketCheck.allowed).toBe(true);
    expect(ticketCheck.weightKg).toBe(142.51);
  });

  test('driver manages zeroing, tare subtraction and calibration verification', () => {
    const driver = new WeighbridgeScaleDriver('AVERY_WEIGH_TRONIX', 'RS232_SERIAL');

    // Ingest empty tray reading (e.g. 2.0 kg empty tray)
    driver.ingestRawChunk('ST,GS,+00002.00,kg\r\n');
    driver.zero();
    expect(driver.getZeroOffsetKg()).toBe(2.0);

    // Ingest crate weight (e.g. 15.0 kg crate)
    driver.ingestRawChunk('ST,GS,+00017.00,kg\r\n');
    driver.tare();
    expect(driver.getTareKg()).toBe(15.0);

    // Ingest loaded coffee cherries (gross = 125 kg on scale -> 125 - 2 = 123 gross -> 123 - 15 = 108 net)
    const readings = driver.ingestRawChunk('ST,GS,+00125.00,kg\r\n');
    expect(readings[0].grossWeightKg).toBe(123.0);
    expect(readings[0].tareWeightKg).toBe(15.0);
    expect(readings[0].netWeightKg).toBe(108.0);

    // Verify calibration against 50kg standard test weight
    const calibResult = driver.verifyCalibration(50.0, 50.04, 0.1);
    expect(calibResult.passed).toBe(true);
    expect(calibResult.errorKg).toBe(0.04);
  });
});

describe('3. ESC/POS Thermal Printer Calibration Slip & Pairing Workflow', () => {
  test('handles Bluetooth device pairing lifecycle', async () => {
    const driver = new ThermalPrinterDriver('58mm');
    expect(driver.getPairingState()).toBe('DISCONNECTED');

    const result = await driver.pairDevice({
      deviceId: 'BT_POS_5802',
      deviceName: 'Zjiang 58mm Portable Receipt Printer',
      paperWidth: '58mm',
    });

    expect(result.success).toBe(true);
    expect(driver.getPairingState()).toBe('CONNECTED');
    expect(driver.getStatus().connected).toBe(true);
  });

  test('generates calibration slip pattern with font checks, density bars & cut trigger', () => {
    const calibration = generateCalibrationSlip({
      stationId: 'STA-WETMILL-01',
      customHeader: 'KILIMO AI PILOT CALIBRATION',
      includeFontStyles: true,
      includeBurnDensityGrid: true,
      includeBarcodes: true,
    });

    expect(calibration.rawText).toContain('KILIMO AI PILOT CALIBRATION');
    expect(calibration.rawText).toContain('PRINTER CALIBRATION SLIP');
    expect(calibration.rawText).toContain('PRINT HEAD BURN DENSITY');
    expect(calibration.rawText).toContain('CALIBRATION PASS - OK');

    expect(calibration.bytes).toBeInstanceOf(Uint8Array);
    expect(calibration.bytes.length).toBeGreaterThan(150);

    // Check INIT command bytes
    expect(calibration.bytes[0]).toBe(ESC_POS_COMMANDS.INIT[0]);
    expect(calibration.bytes[1]).toBe(ESC_POS_COMMANDS.INIT[1]);
  });

  test('driver prints calibration slip and tracks history', async () => {
    const driver = new ThermalPrinterDriver('80mm');
    await driver.connect('BT_EPSON_TM');

    const printRes = await driver.printCalibrationSlip({ stationId: 'TEST-SCALE-02' });
    expect(printRes.success).toBe(true);
    expect(printRes.byteLength).toBeGreaterThan(100);
    expect(driver.getPrintHistory().length).toBe(1);
  });
});

describe('4. HerdTag Livestock System: LoRaWAN Telemetry & Alerts', () => {
  test('decodes LoRaWAN ear tag payload correctly', () => {
    // 14 bytes hex payload:
    // Temp: 39.2°C (0x0188 = 392)
    // Rumination: 420m (0x01A4 = 420)
    // Foraging: 310m (0x0136 = 310)
    // Resting: 480m (0x01E0 = 480)
    // Agitation: 35 (0x23 = 35)
    // Battery: 3600mV (0x0E10 = 3600)
    // Ambient Temp: 28.5°C (0x011D = 285)
    // Ambient RH: 65% (0x41 = 65)
    const hex = '018801a4013601e0230e10011d41';
    const telemetry = parseHerdTagLoraPayload(hex, 'COW-KE-8812');

    expect(telemetry.tagId).toBe('COW-KE-8812');
    expect(telemetry.bodyTemperatureC).toBe(39.2);
    expect(telemetry.imu.ruminationMinutes).toBe(420);
    expect(telemetry.imu.foragingMinutes).toBe(310);
    expect(telemetry.imu.restingMinutes).toBe(480);
    expect(telemetry.imu.agitationIndex).toBe(35);
    expect(telemetry.batteryMv).toBe(3600);
    expect(telemetry.batteryPercent).toBeGreaterThan(40);
  });

  test('triggers fever and low rumination alerts when animal is sick', () => {
    // Body temp: 40.2°C (0x0192 = 402), Rumination: 180m (0x00B4 = 180)
    const feverHex = '019200b401000200100e10011d41';
    const telemetry = parseHerdTagLoraPayload(feverHex, 'COW-KE-9901');
    const alerts = evaluateHerdTagAlerts(telemetry);

    const fever = alerts.find((a) => a.type === 'FEVER_ALERT');
    expect(fever).toBeDefined();
    expect(fever?.severity).toBe('WARNING');
    expect(fever?.metrics.bodyTemperatureC).toBe(40.2);

    const lowRum = alerts.find((a) => a.type === 'LOW_RUMINATION_ALERT');
    expect(lowRum).toBeDefined();
    expect(lowRum?.metrics.ruminationMinutes).toBe(180);
  });

  test('triggers heat stress alert when THI index is high', () => {
    // Temp: 39.4°C, Ambient: 34°C (340), RH: 80%
    const heatHex = '018a01a001000200150e10015450';
    const telemetry = parseHerdTagLoraPayload(heatHex, 'COW-KE-9902');
    const alerts = evaluateHerdTagAlerts(telemetry);

    const heat = alerts.find((a) => a.type === 'HEAT_STRESS_ALERT');
    expect(heat).toBeDefined();
    expect(heat?.metrics.thi).toBeGreaterThan(75);
  });

  test('evaluates solar water level and triggers low water reservoir alert', () => {
    // 300mm out of 2000mm capacity = 15% (under 20% threshold)
    const { telemetry, alert } = evaluateWaterLevel('SENS-H2O-01', 'TANK-WEST', 300, 2000);

    expect(telemetry.percentage).toBe(15.0);
    expect(alert).toBeDefined();
    expect(alert?.type).toBe('LOW_WATER_ALERT');
    expect(alert?.severity).toBe('WARNING');
  });

  test('evaluates automated RFID gate sorting', () => {
    const sickTelemetry = parseHerdTagLoraPayload('019200b401000200100e10011d41', 'COW-SICK-01');
    const gateSort = evaluateRfidGateSorting('GATE-01', 'COW-SICK-01', sickTelemetry);

    expect(gateSort.assignedLane).toBe('SICK_BAY');
    expect(gateSort.sortReason).toContain('Fever detected');

    const healthyTelemetry = parseHerdTagLoraPayload('018401a4013601e0230e10011d41', 'COW-OK-01');
    const healthySort = evaluateRfidGateSorting('GATE-01', 'COW-OK-01', healthyTelemetry);
    expect(healthySort.assignedLane).toBe('PASTURE');
  });
});

describe('5. Heavy-Lift Hexacopter Precision Agriculture & Spraying', () => {
  test('calculates spraying swath width, coverage and required flow rate', () => {
    const swath = calculateSprayingSwath({
      targetRateLitersPerHa: 20, // 20 L/ha
      flightSpeedMps: 5.0,       // 5 m/s (~18 km/h)
      swathWidthMeters: 6.0,     // 6m boom swath
    });

    // Coverage (ha/h) = (5.0 * 3.6 * 6.0) / 10 = 10.8 ha/h
    expect(swath.coverageHaPerHour).toBe(10.8);
    // Required flow rate (L/min) = (20 * 5.0 * 6.0 * 60) / 10000 = 3.6 L/min
    expect(swath.requiredFlowRateLMin).toBe(3.6);
  });

  test('evaluates hexacopter flight safety gates and RTK lock', () => {
    const mockTelemetry: HexacopterTelemetry = {
      droneId: 'HEXA-AG-01',
      timestamp: Date.now(),
      missionState: 'SPRAYING',
      groundSpeedMps: 4.5,
      rtk: {
        fixType: 'RTK_FIXED',
        satellitesVisible: 22,
        hdop: 0.6,
        latitude: -3.3667,
        longitude: 37.3333,
        altitudeAglMeters: 2.8,
      },
      battery: {
        packVoltageV: 50.4,
        cellVoltagesV: [4.2, 4.2, 4.19, 4.2, 4.2, 4.2, 4.2, 4.19, 4.2, 4.2, 4.19, 4.2],
        maxCellV: 4.2,
        minCellV: 4.19,
        cellDeltaV: 0.01,
        totalCurrentAmps: 42.0,
        remainingCapacityPct: 75,
        weakCellAlert: false,
      },
      motors: [
        { motorIndex: 1, rpm: 2400, escTemperatureC: 45, currentAmps: 7.0, voltageV: 50.4 },
        { motorIndex: 2, rpm: 2410, escTemperatureC: 46, currentAmps: 7.1, voltageV: 50.4 },
        { motorIndex: 3, rpm: 2390, escTemperatureC: 44, currentAmps: 6.9, voltageV: 50.4 },
        { motorIndex: 4, rpm: 2405, escTemperatureC: 45, currentAmps: 7.0, voltageV: 50.4 },
        { motorIndex: 5, rpm: 2400, escTemperatureC: 47, currentAmps: 7.1, voltageV: 50.4 },
        { motorIndex: 6, rpm: 2415, escTemperatureC: 46, currentAmps: 7.0, voltageV: 50.4 },
      ],
      sprayTank: {
        capacityLiters: 25.0,
        currentVolumeLiters: 18.5,
        volumePercent: 74,
        flowRateLitersPerMin: 3.2,
        nozzlePressureBar: 3.0,
        pumpStatus: 'SPRAYING',
      },
    };

    const safety = evaluateHexacopterFlightSafety(mockTelemetry);
    expect(safety.isSafeToSpray).toBe(true);
    expect(safety.alerts.length).toBe(0);

    // Test with degraded RTK fix
    mockTelemetry.rtk.fixType = '3D_FIX';
    const degradedSafety = evaluateHexacopterFlightSafety(mockTelemetry);
    expect(degradedSafety.isSafeToSpray).toBe(false);
    expect(degradedSafety.alerts[0]).toContain('GNSS RTK not locked');
  });
});

describe('6. Hexacopter Precision Soil & NDVI Multispectral Drone', () => {
  test('computes NDVI and NDRE for healthy and stressed vegetation', () => {
    // Healthy crop: strong NIR reflection (0.65), low red (0.18) -> NDVI ~ 0.566
    const healthyBands = {
      blue: 0.08,
      green: 0.15,
      red: 0.18,
      redEdge: 0.35,
      nir: 0.65,
    };

    const healthyResult = computeNdviAndNdre(healthyBands);
    expect(healthyResult.ndvi).toBeGreaterThan(0.5);
    expect(healthyResult.canopyVigorClass).toBe('HEALTHY');

    // Stressed / sparse canopy: low NIR (0.22), red (0.18) -> NDVI ~ 0.10
    const stressedBands = {
      blue: 0.1,
      green: 0.12,
      red: 0.18,
      redEdge: 0.2,
      nir: 0.22,
    };
    const stressedResult = computeNdviAndNdre(stressedBands);
    expect(stressedResult.ndvi).toBeLessThan(0.25);
    expect(stressedResult.canopyVigorClass).toBe('SPARSE_STRESSED');

    // Water / bare soil: NIR lower than red -> NDVI < 0.1
    const bareSoilBands = {
      blue: 0.12,
      green: 0.14,
      red: 0.16,
      redEdge: 0.15,
      nir: 0.14,
    };
    const soilResult = computeNdviAndNdre(bareSoilBands);
    expect(soilResult.ndvi).toBeLessThan(0.1);
    expect(soilResult.canopyVigorClass).toBe('WATER_SOIL');
  });

  test('estimates soil mapping parameters and recommends agricultural lime on acid soil', () => {
    const acidicSoilBands = {
      blue: 0.1,
      green: 0.12,
      red: 0.22,
      redEdge: 0.24,
      nir: 0.3,
    };

    const soil = estimateSoilMapping(acidicSoilBands);
    expect(soil.estimatedPh).toBeLessThan(6.0);
    expect(soil.soilCategory).toBe('ACIDIC_DEFICIENT');
    expect(soil.recommendations[0]).toContain('agricultural lime');
  });
});

describe('7. Solar-Powered 4G Dual-Zone Irrigation Controller & SDI-12 Probe', () => {
  test('parses SDI-12 multi-depth soil probe data and computes root zone moisture', () => {
    const sdi12 = parseSdi12ProbeData('SDI12-PLOT-4', [
      { depthCm: 10, vwcMoisturePct: 15.0, soilTemperatureC: 22.5, ecDsM: 0.8 },
      { depthCm: 30, vwcMoisturePct: 16.0, soilTemperatureC: 21.0, ecDsM: 0.9 },
      { depthCm: 60, vwcMoisturePct: 24.0, soilTemperatureC: 19.5, ecDsM: 1.1 },
    ]);

    // Root zone = (15 * 0.4) + (16 * 0.6) = 6.0 + 9.6 = 15.6%
    expect(sdi12.rootZoneAvgMoisturePct).toBe(15.6);
    expect(sdi12.wiltingRisk).toBe(true);
    expect(sdi12.waterloggingRisk).toBe(false);
  });

  test('detects dual-zone solenoid leaks and IP65 enclosure seal breach', () => {
    const zone1 = {
      zoneId: 1 as const,
      zoneName: 'Zone A - Arabica Seedlings',
      state: 'CLOSED' as const,
      openDurationSeconds: 0,
      scheduledDurationSeconds: 1800,
      flowRateLMin: 1.8, // Flow detected while CLOSED -> Leak!
      totalLitersToday: 120,
      lifetimeLiters: 4500,
    };

    const zone2 = {
      zoneId: 2 as const,
      zoneName: 'Zone B - Intercropped Legumes',
      state: 'CLOSED' as const,
      openDurationSeconds: 0,
      scheduledDurationSeconds: 1200,
      flowRateLMin: 0.0,
      totalLitersToday: 80,
      lifetimeLiters: 3200,
    };

    const leakCheck = evaluateDualZoneControls(zone1, zone2);
    expect(leakCheck.leakDetected).toBe(true);
    expect(leakCheck.safetyActions[0]).toContain('Leak detected on Zone 1');

    // Enclosure humidity breach test (>85%)
    const enclosureRes = evaluateEnclosureAndSolar(
      {
        internalTemperatureC: 38.0,
        internalRelativeHumidityPct: 92.0,
        ingressWaterDetected: true,
        fourGSignalDbm: -72,
        alertSealCompromised: true,
      },
      {
        solarVoltageV: 18.2,
        solarCurrentA: 3.5,
        solarPowerW: 63.7,
        batteryVoltageV: 12.8,
        batteryChargeCurrentA: 4.8,
        batteryStateOfChargePct: 88,
        chargeState: 'FLOAT',
        dailyEnergyGeneratedWh: 420,
      }
    );

    expect(enclosureRes.ingressWarning).toBe(true);
    expect(enclosureRes.alerts[0]).toContain('IP65 Enclosure seal breach');
  });
});

describe('8. Handheld AS7265x Spectrometer (Grain Moisture & Aflatoxin)', () => {
  test('parses 18-channel spectral vector and analyzes compliant maize sample', () => {
    // Normal dry maize sample:
    // Low moisture absorption (940/810 ratio ~0.8) -> ~11.2% moisture
    // Low blue fluorescence (435+460 vs 535+610) -> ~2.1 ppb aflatoxin
    const rawSpectralString =
      '120, 140, 160, 180, 240, 260, 310, 340, 380, 420, 460, 510, 560, 620, 640, 520, 510, 480';
    const channels = parseAS7265xSpectralVector(rawSpectralString);

    const result = analyzeGrainSample('SAMPLE-MZ-001', 'MAIZE', channels);
    expect(result.moisturePercent).toBeLessThan(13.5);
    expect(result.moisturePass).toBe(true);
    expect(result.aflatoxinPpb).toBeLessThan(4.0);
    expect(result.aflatoxinRiskTier).toBe('LOW');
    expect(result.exceedsRegulatoryThreshold).toBe(false);
    expect(result.recommendationEn).toContain('APPROVED FOR INTAKE');
  });

  test('flags high aflatoxin sample exceeding 10 ppb KEBS regulatory limit', () => {
    // Contaminated sample with high UV-excited blue fluorescence
    const contaminatedChannels = parseAS7265xSpectralVector([
      550, 850, 920, 600, 320, 340, 310, 320, 330, 350, 380, 400, 420, 450, 460, 480, 490, 390,
    ]);

    const result = analyzeGrainSample('SAMPLE-MZ-099', 'MAIZE', contaminatedChannels);
    expect(result.aflatoxinPpb).toBeGreaterThan(10.0);
    expect(result.aflatoxinRiskTier).toBe('HIGH');
    expect(result.exceedsRegulatoryThreshold).toBe(true);
    expect(result.recommendationSw).toContain('IMEKATALIWA');
    expect(result.recommendationEn).toContain('REJECTED: Aflatoxin exceeds regulatory limit');

    // Test OLED display payload generation
    const oled = generateSpectrometerOledPayload(result, 'SYNC_COMPLETE', 85);
    expect(oled.invertAlert).toBe(true);
    expect(oled.line2).toContain('REJECT');
    expect(oled.line3).toContain('KEBS REJECT');
  });
});
