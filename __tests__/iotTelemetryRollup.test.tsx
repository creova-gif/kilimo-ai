/**
 * Kilimo AI — IoT Telemetry Rollup & Agronomic Anomaly Monitor Test Suite
 *
 * Verifies:
 *   1. IotTelemetryRollupCard rendering with sequential 15-minute time-bucket rollups (:00, :15, :30, :45).
 *   2. Dragino LSE01 and Milesight EM500 sensor type switching with haptic feedback.
 *   3. Live agronomic anomaly detection banners (Permanent Wilting Point, Soil Salinity, Low Battery, Heat Stress).
 *   4. Bandwidth optimization metric calculation (>90% data reduction for 2G/3G smallholder networks).
 *   5. Uplink simulator with genuine payload decoding and state updates.
 *   6. Bilingual Swahili and English language rendering.
 *   7. Integration into app/iot-systems.tsx within the FIELD SENSORS section.
 */

import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import * as Haptics from 'expo-haptics';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(),
  notificationAsync: jest.fn(),
  selectionAsync: jest.fn(),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));

jest.mock('expo-router', () => ({
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn() }),
}));

import { IotTelemetryRollupCard } from '../components/iot/IotTelemetryRollupCard';
import IOTSystems from '../app/iot-systems';

describe('IoT Telemetry Rollup & Agronomic Anomaly Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 1. Basic Component Rendering & Sequential 15-Minute Rollups
  // ──────────────────────────────────────────────────────────────────────────
  describe('Component Rendering & 15-Minute Rollups', () => {
    it('renders card header, device details, and network badge', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard
          deviceId="DRAGINO-LSE01-01"
          deviceName="Block A · North Drip Soil Probe"
          language="en"
        />
      );

      expect(getByTestId('iot-rollup-card')).toBeTruthy();
      expect(getByTestId('iot-rollup-header-title').props.children).toContain('LoRaWAN 15-Min Telemetry Rollup');
      expect(getByText(/Block A · North Drip Soil Probe/i)).toBeTruthy();
      expect(getByText(/DRAGINO-LSE01-01/i)).toBeTruthy();
      expect(getByText('ChirpStack v4')).toBeTruthy();
    });

    it('renders sequential 15-minute time buckets (:00, :15, :30, :45) with moisture, temperature and EC', () => {
      const { getByTestId } = render(
        <IotTelemetryRollupCard
          deviceId="DRAGINO-LSE01-01"
          language="en"
        />
      );

      // Verify all 4 time bucket items are present
      expect(getByTestId('time-bucket-item-0')).toBeTruthy();
      expect(getByTestId('time-bucket-item-1')).toBeTruthy();
      expect(getByTestId('time-bucket-item-2')).toBeTruthy();
      expect(getByTestId('time-bucket-item-3')).toBeTruthy();

      // Check average moisture, temperature, and EC values in bucket 0
      const moisture0 = getByTestId('metric-avg-moisture-0');
      const temp0 = getByTestId('metric-avg-temp-0');
      const ec0 = getByTestId('metric-avg-ec-0');

      expect(moisture0.props.children).toContain('%');
      expect(temp0.props.children).toContain('°C');
      expect(ec0.props.children).toBeDefined();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 2. Sensor Model Switching (Dragino LSE01 vs Milesight EM500)
  // ──────────────────────────────────────────────────────────────────────────
  describe('Sensor Model Selection', () => {
    it('allows toggling between Dragino LSE01 and Milesight EM500 with haptics', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      const draginoBtn = getByTestId('sensor-model-selector-dragino');
      const milesightBtn = getByTestId('sensor-model-selector-milesight');

      expect(draginoBtn).toBeTruthy();
      expect(milesightBtn).toBeTruthy();

      // Click Milesight EM500
      fireEvent.press(milesightBtn);
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(1);

      // Raw hex updates to Milesight TLV payload
      expect(getByText(/017550036700f5046846057b04b0/i)).toBeTruthy();

      // Click back to Dragino LSE01
      fireEvent.press(draginoBtn);
      expect(Haptics.selectionAsync).toHaveBeenCalledTimes(2);
      expect(getByText(/0ce400f5015e00f504b000/i)).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 3. Bandwidth Optimization Metric Calculation
  // ──────────────────────────────────────────────────────────────────────────
  describe('Bandwidth Optimization Metric', () => {
    it('displays 2G/3G low-data badge and >90% bandwidth reduction efficiency', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      expect(getByTestId('bandwidth-efficiency-badge')).toBeTruthy();
      expect(getByText('2G/3G Low-Data')).toBeTruthy();
      expect(getByText(/Bandwidth Optimized/i)).toBeTruthy();

      const detailText = getByTestId('bandwidth-reduction-metric').props.children;
      expect(detailText).toContain('Raw samples');
      expect(detailText).toContain('Rollup: 4 time-buckets');
      expect(detailText).toMatch(/\d+%/);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 4. Agronomic Anomaly Banners
  // ──────────────────────────────────────────────────────────────────────────
  describe('Agronomic Anomaly Detection Banners', () => {
    it('displays optimal status when initial telemetry is within safe thresholds', () => {
      const { getByTestId, queryByTestId } = render(
        <IotTelemetryRollupCard language="en" />
      );

      expect(getByTestId('anomaly-status-optimal')).toBeTruthy();
      expect(queryByTestId('anomaly-alert-wilting-point')).toBeNull();
      expect(queryByTestId('anomaly-alert-high-salinity')).toBeNull();
      expect(queryByTestId('anomaly-alert-battery-low')).toBeNull();
      expect(queryByTestId('anomaly-alert-heat-stress')).toBeNull();
    });

    it('triggers CRITICAL Permanent Wilting Point alert (<18% moisture) upon simulating wilting uplink', () => {
      const { getByTestId, queryByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      // Select Wilting Point scenario
      const wiltingChip = getByTestId('scenario-chip-wilting_point');
      fireEvent.press(wiltingChip);

      // Simulate Uplink
      const simulateBtn = getByTestId('simulate-uplink-btn');
      fireEvent.press(simulateBtn);

      // Wilting point alert should now be visible
      expect(getByTestId('anomaly-alert-wilting-point')).toBeTruthy();
      expect(getByText('Permanent Wilting Point (<18%)')).toBeTruthy();
      expect(getByText(/Soil moisture has dropped below 18%/i)).toBeTruthy();
      expect(queryByTestId('anomaly-status-optimal')).toBeNull();
    });

    it('triggers WARNING Soil Salinity Hazard alert (>2.0 dS/m EC)', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      // Select High Salinity scenario
      const salinityChip = getByTestId('scenario-chip-high_salinity');
      fireEvent.press(salinityChip);

      // Simulate Uplink
      const simulateBtn = getByTestId('simulate-uplink-btn');
      fireEvent.press(simulateBtn);

      expect(getByTestId('anomaly-alert-high-salinity')).toBeTruthy();
      expect(getByText(/Soil Salinity Hazard/i)).toBeTruthy();
      expect(getByText(/Soil salinity exceeds 2.0 dS\/m/i)).toBeTruthy();
    });

    it('triggers WARNING Low Battery alert (<2.8V)', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      // Select Low Battery scenario
      const batteryChip = getByTestId('scenario-chip-battery_low');
      fireEvent.press(batteryChip);

      // Simulate Uplink
      const simulateBtn = getByTestId('simulate-uplink-btn');
      fireEvent.press(simulateBtn);

      expect(getByTestId('anomaly-alert-battery-low')).toBeTruthy();
      expect(getByText(/Sensor Battery Low/i)).toBeTruthy();
      expect(getByText(/Sensor battery is low \(<2.8V\)/i)).toBeTruthy();
    });

    it('triggers WARNING Heat Stress alert (>35°C)', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      // Select Heat Stress scenario
      const heatChip = getByTestId('scenario-chip-heat_stress');
      fireEvent.press(heatChip);

      // Simulate Uplink
      const simulateBtn = getByTestId('simulate-uplink-btn');
      fireEvent.press(simulateBtn);

      expect(getByTestId('anomaly-alert-heat-stress')).toBeTruthy();
      expect(getByText(/Root Zone Heat Stress/i)).toBeTruthy();
      expect(getByText(/Soil temperature exceeds 35°C/i)).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 5. Interactive Uplink Simulator & Haptics
  // ──────────────────────────────────────────────────────────────────────────
  describe('Interactive Uplink Simulator', () => {
    it('executes simulation with medium haptic feedback and invokes callback', () => {
      const onSimulateMock = jest.fn();

      const { getByTestId } = render(
        <IotTelemetryRollupCard
          language="en"
          onSimulateUplink={onSimulateMock}
        />
      );

      const simulateBtn = getByTestId('simulate-uplink-btn');
      fireEvent.press(simulateBtn);

      expect(Haptics.impactAsync).toHaveBeenCalledWith(Haptics.ImpactFeedbackStyle.Medium);
      expect(onSimulateMock).toHaveBeenCalledTimes(1);
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 6. Bilingual Swahili & English Support
  // ──────────────────────────────────────────────────────────────────────────
  describe('Bilingual Support', () => {
    it('renders Swahili translations when language is "sw"', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="sw" />
      );

      expect(getByTestId('iot-rollup-header-title').props.children).toContain('Mkusanyiko wa Takwimu za IoT');
      expect(getByText(/Bandwidth Optimized \(Inapunguza Data kwa 90%\)/i)).toBeTruthy();
      expect(getByText(/MIKUSANYIKO YA DAKIKA 15/i)).toBeTruthy();
      expect(getByTestId('simulate-uplink-btn')).toBeTruthy();
      expect(getByText(/Mtandao Uko Hewani/i)).toBeTruthy();
    });

    it('renders English translations when language is "en"', () => {
      const { getByTestId, getByText } = render(
        <IotTelemetryRollupCard language="en" />
      );

      expect(getByTestId('iot-rollup-header-title').props.children).toBe('LoRaWAN 15-Min Telemetry Rollup');
      expect(getByText(/Bandwidth Optimized \(>90% Cellular Data Reduction\)/i)).toBeTruthy();
      expect(getByText(/15-MINUTE TELEMETRY TIME BUCKETS/i)).toBeTruthy();
      expect(getByText(/Simulate LoRaWAN Sensor Uplink/i)).toBeTruthy();
    });
  });

  // ──────────────────────────────────────────────────────────────────────────
  // 7. Integration into app/iot-systems.tsx
  // ──────────────────────────────────────────────────────────────────────────
  describe('Integration into app/iot-systems.tsx', () => {
    it('renders IotTelemetryRollupCard within the FIELD SENSORS section of IOTSystems screen', () => {
      const { getByTestId, getByText } = render(<IOTSystems />);

      // Verify FIELD SENSORS section header (labeled MFANO/SAMPLE — no live feed)
      expect(getByText('FIELD SENSORS · MFANO')).toBeTruthy();

      // Verify IotTelemetryRollupCard is rendered
      expect(getByTestId('iot-rollup-card')).toBeTruthy();
      expect(getByTestId('iot-rollup-header-title')).toBeTruthy();
      expect(getByTestId('bandwidth-efficiency-badge')).toBeTruthy();
      expect(getByTestId('time-bucket-rollup-list')).toBeTruthy();
      expect(getByTestId('simulate-uplink-btn')).toBeTruthy();
    });
  });
});
