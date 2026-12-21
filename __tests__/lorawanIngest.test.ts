import {
  decodeDraginoSoilPayload,
  decodeMilesightSoilPayload,
  decodeCompactWeatherPayload,
  aggregate15MinuteRollup,
  detectAgronomicAnomalies,
  processLoraUplinkWebhook,
  base64ToHex,
  hexToBase64,
  normalizeToHex,
  SoilTelemetrySample,
  AGRONOMIC_THRESHOLDS as _AGRONOMIC_THRESHOLDS,
} from '../lib/iot/lorawanIngest';

describe('LoRaWAN Telemetry Ingest & Agronomic Engine', () => {
  // ==========================================================================
  // 1. Dragino LSE01 Hex Payload Decoding
  // ==========================================================================
  describe('decodeDraginoSoilPayload', () => {
    it('decodes standard Dragino LSE01 payload with positive temperature', () => {
      // Byte 0-1: BatV = 0x0CE4 (3300 mV -> 3.3V)
      // Byte 2-3: Temp DS18B20 = 0x00F5 (245 -> 24.5°C)
      // Byte 4-5: Moisture = 0x015E (350 -> 35.0%)
      // Byte 6-7: Temp Soil = 0x00F5 (245 -> 24.5°C)
      // Byte 8-9: EC = 0x04B0 (1200 µS/cm -> 1.2 dS/m)
      // Byte 10: Status = 0x00
      const hexPayload = '0ce400f5015e00f504b000';

      const decoded = decodeDraginoSoilPayload(hexPayload);

      expect(decoded.batteryVoltageV).toBe(3.3);
      expect(decoded.soilTemperatureC).toBe(24.5);
      expect(decoded.soilMoisturePct).toBe(35.0);
      expect(decoded.soilEcDsM).toBe(1.2);
    });

    it("decodes negative temperatures correctly using two's complement", () => {
      // BatV: 3000 mV (0x0BB8 -> 3.0V)
      // Temp: -5.0°C (-50 in two's complement = 0xFFCE)
      // Moisture: 28.5% (285 = 0x011D)
      // Temp Soil: -5.0°C (0xFFCE)
      // EC: 850 µS/cm (0x0352 -> 0.85 dS/m)
      const hexPayload = '0bb8ffce011dffce0352';

      const decoded = decodeDraginoSoilPayload(hexPayload);

      expect(decoded.batteryVoltageV).toBe(3.0);
      expect(decoded.soilTemperatureC).toBe(-5.0);
      expect(decoded.soilMoisturePct).toBe(28.5);
      expect(decoded.soilEcDsM).toBe(0.85);
    });

    it('masks battery voltage upper status bits (0x3FFF mask)', () => {
      // In Dragino sensors, bit 14-15 may be reserved status flags
      // 0x4CE4 has bit 14 set, but battery is still 0x0CE4 (3300 mV = 3.3V)
      const hexPayload = '4ce400dc015b00dc04b0';

      const decoded = decodeDraginoSoilPayload(hexPayload);
      expect(decoded.batteryVoltageV).toBe(3.3);
      expect(decoded.soilTemperatureC).toBe(22.0);
      expect(decoded.soilMoisturePct).toBe(34.7);
    });

    it('decodes 8-byte compact payload format', () => {
      // Compact: Bat(2B), Temp(2B), Moisture(2B), EC(2B)
      // 0x0C80 (3200 mV = 3.2V)
      // 0x0104 (260 = 26.0°C)
      // 0x017C (380 = 38.0%)
      // 0x05DC (1500 µS/cm = 1.5 dS/m)
      const hexCompact = '0c800104017c05dc';

      const decoded = decodeDraginoSoilPayload(hexCompact);
      expect(decoded.batteryVoltageV).toBe(3.2);
      expect(decoded.soilTemperatureC).toBe(26.0);
      expect(decoded.soilMoisturePct).toBe(38.0);
      expect(decoded.soilEcDsM).toBe(1.5);
    });

    it('handles payload with 0x prefix and uppercase letters', () => {
      const hexPayload = '0X0CE400F5015E00F504B0';
      const decoded = decodeDraginoSoilPayload(hexPayload);
      expect(decoded.batteryVoltageV).toBe(3.3);
      expect(decoded.soilTemperatureC).toBe(24.5);
    });

    it('throws error on payload that is too short or malformed', () => {
      expect(() => decodeDraginoSoilPayload('0ce400')).toThrow(/Invalid Dragino payload length/);
      expect(() => decodeDraginoSoilPayload('0ce400f5015e00f504b')).toThrow(
        /Invalid Dragino payload length/
      );
      expect(() => decodeDraginoSoilPayload('0ce400f5015e00f504zz')).toThrow(
        /Invalid hex character/
      );
    });
  });

  // ==========================================================================
  // 2. 15-Minute Downsampling Rollup Engine
  // ==========================================================================
  describe('aggregate15MinuteRollup', () => {
    const baseTimestamp = new Date('2026-11-10T14:00:00.000Z').getTime();

    it('returns empty array when input is empty', () => {
      expect(aggregate15MinuteRollup([])).toEqual([]);
    });

    it('rolls up multiple high-frequency samples within a single 15-min bucket', () => {
      // 3 samples at 14:02, 14:07, and 14:14
      const samples: SoilTelemetrySample[] = [
        {
          deviceId: 'node-farm-alpha-01',
          timestamp: baseTimestamp + 2 * 60 * 1000, // 14:02
          soilMoisturePct: 20.0,
          soilTemperatureC: 22.0,
          soilEcDsM: 1.0,
          batteryVoltageV: 3.3,
        },
        {
          deviceId: 'node-farm-alpha-01',
          timestamp: baseTimestamp + 7 * 60 * 1000, // 14:07
          soilMoisturePct: 24.0,
          soilTemperatureC: 24.0,
          soilEcDsM: 1.2,
          batteryVoltageV: 3.2,
        },
        {
          deviceId: 'node-farm-alpha-01',
          timestamp: baseTimestamp + 14 * 60 * 1000, // 14:14
          soilMoisturePct: 22.0,
          soilTemperatureC: 26.0,
          soilEcDsM: 1.1,
          batteryVoltageV: 3.1,
        },
      ];

      const rollups = aggregate15MinuteRollup(samples);

      expect(rollups).toHaveLength(1);
      const r = rollups[0];
      expect(r.deviceId).toBe('node-farm-alpha-01');
      expect(r.timeBucketStart).toBe('2026-11-10T14:00:00.000Z');
      expect(r.sampleCount).toBe(3);

      // Moisture: avg = (20 + 24 + 22)/3 = 22.0, min = 20, max = 24
      expect(r.avgMoisturePct).toBe(22.0);
      expect(r.minMoisturePct).toBe(20.0);
      expect(r.maxMoisturePct).toBe(24.0);

      // Temp: avg = (22 + 24 + 26)/3 = 24.0
      expect(r.avgTempC).toBe(24.0);

      // EC: avg = (1.0 + 1.2 + 1.1)/3 = 1.1
      expect(r.avgEcDsM).toBe(1.1);

      // Battery: min = 3.1
      expect(r.minBatteryV).toBe(3.1);
    });

    it('splits samples crossing the 15-minute boundary into separate buckets (:00, :15)', () => {
      const samples: SoilTelemetrySample[] = [
        {
          deviceId: 'probe-01',
          timestamp: baseTimestamp + 14 * 60 * 1000, // 14:14 (Bucket 14:00)
          soilMoisturePct: 25.0,
          soilTemperatureC: 23.0,
          soilEcDsM: 1.0,
          batteryVoltageV: 3.2,
        },
        {
          deviceId: 'probe-01',
          timestamp: baseTimestamp + 16 * 60 * 1000, // 14:16 (Bucket 14:15)
          soilMoisturePct: 27.0,
          soilTemperatureC: 25.0,
          soilEcDsM: 1.1,
          batteryVoltageV: 3.19,
        },
        {
          deviceId: 'probe-01',
          timestamp: baseTimestamp + 29 * 60 * 1000, // 14:29 (Bucket 14:15)
          soilMoisturePct: 29.0,
          soilTemperatureC: 27.0,
          soilEcDsM: 1.2,
          batteryVoltageV: 3.18,
        },
      ];

      const rollups = aggregate15MinuteRollup(samples);

      expect(rollups).toHaveLength(2);
      expect(rollups[0].timeBucketStart).toBe('2026-11-10T14:00:00.000Z');
      expect(rollups[0].sampleCount).toBe(1);
      expect(rollups[0].avgMoisturePct).toBe(25.0);

      expect(rollups[1].timeBucketStart).toBe('2026-11-10T14:15:00.000Z');
      expect(rollups[1].sampleCount).toBe(2);
      expect(rollups[1].avgMoisturePct).toBe(28.0); // (27 + 29) / 2
      expect(rollups[1].minBatteryV).toBe(3.18);
    });

    it('segregates multiple devices within the same time window', () => {
      const samples: SoilTelemetrySample[] = [
        {
          deviceId: 'sensor-block-a',
          timestamp: baseTimestamp + 5 * 60 * 1000,
          soilMoisturePct: 30.0,
          soilTemperatureC: 22.0,
          soilEcDsM: 0.8,
          batteryVoltageV: 3.3,
        },
        {
          deviceId: 'sensor-block-b',
          timestamp: baseTimestamp + 6 * 60 * 1000,
          soilMoisturePct: 15.0,
          soilTemperatureC: 28.0,
          soilEcDsM: 2.2,
          batteryVoltageV: 2.7,
        },
      ];

      const rollups = aggregate15MinuteRollup(samples);

      expect(rollups).toHaveLength(2);
      expect(rollups[0].deviceId).toBe('sensor-block-a');
      expect(rollups[1].deviceId).toBe('sensor-block-b');
      expect(rollups[0].timeBucketStart).toBe(rollups[1].timeBucketStart);
    });
  });

  // ==========================================================================
  // 3. Agronomic Anomaly & Threshold Detector
  // ==========================================================================
  describe('detectAgronomicAnomalies', () => {
    const timestamp = Date.now();

    it('produces 0 alerts for normal soil and sensor readings', () => {
      const normalSample: SoilTelemetrySample = {
        deviceId: 'dragino-probe-01',
        timestamp,
        soilMoisturePct: 32.5,
        soilTemperatureC: 24.0,
        soilEcDsM: 1.2,
        batteryVoltageV: 3.3,
      };

      const alerts = detectAgronomicAnomalies(normalSample);
      expect(alerts).toHaveLength(0);
    });

    it('triggers CRITICAL WILTING_POINT alert when moisture < 18%', () => {
      const drySample: SoilTelemetrySample = {
        deviceId: 'dragino-probe-dry',
        timestamp,
        soilMoisturePct: 14.5, // < 18%
        soilTemperatureC: 26.0,
        soilEcDsM: 1.1,
        batteryVoltageV: 3.2,
      };

      const alerts = detectAgronomicAnomalies(drySample);

      expect(alerts).toHaveLength(1);
      const alert = alerts[0];
      expect(alert.type).toBe('WILTING_POINT');
      expect(alert.severity).toBe('CRITICAL');
      expect(alert.messageSw).toBe(
        'Unyevu wa udongo umeshuka chini ya 18% (Permanent Wilting Point). Washa umwagiliaji mara moja.'
      );
      expect(alert.messageEn).toContain('Permanent Wilting Point');
      expect(alert.recommendedAction).toContain('irrigation');
    });

    it('triggers WARNING HIGH_SALINITY alert when EC > 2.0 dS/m', () => {
      const salineSample: SoilTelemetrySample = {
        deviceId: 'dragino-probe-saline',
        timestamp,
        soilMoisturePct: 25.0,
        soilTemperatureC: 22.0,
        soilEcDsM: 2.45, // > 2.0 dS/m
        batteryVoltageV: 3.2,
      };

      const alerts = detectAgronomicAnomalies(salineSample);

      expect(alerts).toHaveLength(1);
      const alert = alerts[0];
      expect(alert.type).toBe('HIGH_SALINITY');
      expect(alert.severity).toBe('WARNING');
      expect(alert.messageSw).toBe(
        'Kiwango cha chumvi kwenye udongo kimezidi 2.0 dS/m. Osha udongo kwa maji safi (leaching).'
      );
      expect(alert.recommendedAction).toContain('leaching');
    });

    it('triggers WARNING BATTERY_LOW alert when voltage < 2.8V', () => {
      const lowBatSample: SoilTelemetrySample = {
        deviceId: 'dragino-probe-lowbat',
        timestamp,
        soilMoisturePct: 30.0,
        soilTemperatureC: 23.0,
        soilEcDsM: 1.0,
        batteryVoltageV: 2.65, // < 2.8V
      };

      const alerts = detectAgronomicAnomalies(lowBatSample);

      expect(alerts).toHaveLength(1);
      const alert = alerts[0];
      expect(alert.type).toBe('BATTERY_LOW');
      expect(alert.severity).toBe('WARNING');
      expect(alert.messageSw).toBe('Betri ya kihisi iko chini (2.8V). Badilisha betri.');
      expect(alert.recommendedAction).toContain('replace');
    });

    it('triggers WARNING HEAT_STRESS alert when temperature > 35°C', () => {
      const heatSample: SoilTelemetrySample = {
        deviceId: 'dragino-probe-hot',
        timestamp,
        soilMoisturePct: 25.0,
        soilTemperatureC: 38.5, // > 35°C
        soilEcDsM: 1.0,
        batteryVoltageV: 3.2,
      };

      const alerts = detectAgronomicAnomalies(heatSample);

      expect(alerts).toHaveLength(1);
      const alert = alerts[0];
      expect(alert.type).toBe('HEAT_STRESS');
      expect(alert.severity).toBe('WARNING');
      expect(alert.messageSw).toContain('35°C');
      expect(alert.recommendedAction).toContain('mulch');
    });

    it('triggers multiple simultaneous alerts when several thresholds are breached', () => {
      const criticalSample: SoilTelemetrySample = {
        deviceId: 'probe-emergency',
        timestamp,
        soilMoisturePct: 12.0, // Wilting point (<18)
        soilTemperatureC: 36.5, // Heat stress (>35)
        soilEcDsM: 2.8, // High salinity (>2.0)
        batteryVoltageV: 2.5, // Low battery (<2.8)
      };

      const alerts = detectAgronomicAnomalies(criticalSample);

      expect(alerts).toHaveLength(4);
      const types = alerts.map((a) => a.type);
      expect(types).toContain('WILTING_POINT');
      expect(types).toContain('HIGH_SALINITY');
      expect(types).toContain('BATTERY_LOW');
      expect(types).toContain('HEAT_STRESS');
    });
  });

  // ==========================================================================
  // 4. LoRaWAN Webhook Processing Pipeline
  // ==========================================================================
  describe('processLoraUplinkWebhook', () => {
    it('processes ChirpStack webhook with hex payload', () => {
      // 3.3V Bat, 24.5°C DS18B20, 35.0% Moisture, 24.5°C Soil, 1.2 dS/m EC
      const hexPayload = '0ce400f5015e00f504b0';
      const webhook = {
        devEui: 'a840410001823a45',
        deviceName: 'Dragino-LSE01-PlotB',
        fPort: 2,
        data: hexPayload,
        timestamp: 1731247200000,
      };

      const result = processLoraUplinkWebhook(webhook);

      expect(result.sample.deviceId).toBe('Dragino-LSE01-PlotB');
      expect(result.sample.timestamp).toBe(1731247200000);
      expect(result.sample.batteryVoltageV).toBe(3.3);
      expect(result.sample.soilTemperatureC).toBe(24.5);
      expect(result.sample.soilMoisturePct).toBe(35.0);
      expect(result.sample.soilEcDsM).toBe(1.2);
      expect(result.alerts).toHaveLength(0);
    });

    it('processes ChirpStack webhook with standard base64 payload', () => {
      // Normal payload: 0x0CE4 (3.3V), 0x00F5 (24.5°C), 0x015E (35.0%), 0x00F5 (24.5°C), 0x04B0 (1.2 dS/m)
      const hexPayload = '0ce400f5015e00f504b0';
      const base64Payload = hexToBase64(hexPayload);

      const webhook = {
        devEui: 'a840410001823a45',
        deviceName: 'Helium-Soil-Node-09',
        fPort: 2,
        data: base64Payload,
        timestamp: 1731247500000,
      };

      const result = processLoraUplinkWebhook(webhook);

      expect(result.sample.deviceId).toBe('Helium-Soil-Node-09');
      expect(result.sample.batteryVoltageV).toBe(3.3);
      expect(result.sample.soilMoisturePct).toBe(35.0);
      expect(result.alerts).toHaveLength(0);
    });

    it('detects and attaches anomaly alerts when webhook payload breaches threshold', () => {
      // Moisture: 14.0% (<18% wilting point) -> 0x008C
      // Bat: 3.1V (0x0C1C), Temp: 25°C (0x00FA), EC: 1.0 dS/m (0x03E8)
      const dryHex = '0c1c00fa008c00fa03e8';
      const webhook = {
        devEui: 'a840410001829999',
        fPort: 2,
        data: dryHex,
      };

      const result = processLoraUplinkWebhook(webhook);

      expect(result.sample.deviceId).toBe('a840410001829999'); // Fallback to devEui
      expect(result.sample.soilMoisturePct).toBe(14.0);
      expect(result.alerts).toHaveLength(1);
      expect(result.alerts[0].type).toBe('WILTING_POINT');
      expect(result.alerts[0].severity).toBe('CRITICAL');
    });

    it('throws error when webhook payload is missing or devEui is missing', () => {
      expect(() =>
        processLoraUplinkWebhook({
          devEui: '',
          fPort: 2,
          data: '0ce400f5015e00f504b0',
        })
      ).toThrow(/missing devEui/);

      expect(() =>
        processLoraUplinkWebhook({
          devEui: 'a840410001829999',
          fPort: 2,
          data: '',
        })
      ).toThrow(/missing payload data/);
    });
  });

  // ==========================================================================
  // 5. Utility & Multi-Sensor Support (Weather & Milesight)
  // ==========================================================================
  describe('Multi-Sensor Decoders & Utilities', () => {
    it('decodes compact weather station payload', () => {
      // Air temp: 28.5°C (285 = 0x011D)
      // Humidity: 65.2% (652 = 0x028C)
      // Rainfall: 12.4mm (124 = 0x007C)
      // Wind speed: 4.5 m/s (45 = 0x002D)
      const weatherHex = '011d028c007c002d';
      const weather = decodeCompactWeatherPayload(weatherHex);

      expect(weather.airTempC).toBe(28.5);
      expect(weather.relativeHumidityPct).toBe(65.2);
      expect(weather.rainfallMm).toBe(12.4);
      expect(weather.windSpeedMps).toBe(4.5);
    });

    it('decodes Milesight EM500 TLV soil sensor payload', () => {
      // Ch01 (Bat 100%): 01 75 64 (100% -> 3.6V)
      // Ch03 (Temp 24.5°C): 03 67 00 F5
      // Ch04 (Moisture 60 -> 30.0%): 04 68 3C
      // Ch05 (EC 1200 µS/cm -> 1.2 dS/m): 05 7B 04 B0
      const milesightHex = '017564036700f504683c057b04b0';
      const decoded = decodeMilesightSoilPayload(milesightHex);

      expect(decoded.batteryVoltageV).toBe(3.6);
      expect(decoded.soilTemperatureC).toBe(24.5);
      expect(decoded.soilMoisturePct).toBe(30.0);
      expect(decoded.soilEcDsM).toBe(1.2);
    });

    it('bidirectionally converts hex and base64 correctly', () => {
      const originalHex = '0ce400f5015e00f504b0';
      const b64 = hexToBase64(originalHex);
      const backToHex = base64ToHex(b64);
      expect(backToHex.toLowerCase()).toBe(originalHex.toLowerCase());
      expect(normalizeToHex(b64)).toBe(originalHex);
    });
  });
});
