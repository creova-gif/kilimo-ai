import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';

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
  useRouter: () => ({ back: jest.fn(), push: jest.fn() }),
}));

import {
  generateVraPrescription,
  calculateLimeRequirement,
  calculateFertilizerBlends,
  GridSample,
} from '../lib/precision/vraEngine';
import { VraPrescriptionCard } from '../components/precision/VraPrescriptionCard';
import PrecisionAgronomyScreen from '../app/precision/index';

describe('Mobile Precision Agronomy & VRA Suite', () => {
  const testSamples: GridSample[] = [
    { cell_id: 'c1', lat: -0.421, lon: 36.951, ndvi: 0.72 },
    { cell_id: 'c2', lat: -0.421, lon: 36.952, ndvi: 0.68 },
    { cell_id: 'c3', lat: -0.422, lon: 36.951, ndvi: 0.54 },
    { cell_id: 'c4', lat: -0.422, lon: 36.952, ndvi: 0.49 },
    { cell_id: 'c5', lat: -0.423, lon: 36.951, ndvi: 0.36 },
    { cell_id: 'c6', lat: -0.423, lon: 36.952, ndvi: 0.14 },
  ];

  // ─── 1. Soil pH & Lime Requirement Calculation ─────────────────────────────
  describe('Lime Requirement Calculation', () => {
    it('triggers critical lime requirement alert when soil pH < 4.8', () => {
      const result = calculateLimeRequirement(4.6, 1.5);

      expect(result.isRequired).toBe(true);
      expect(result.alertSeverity).toBe('CRITICAL');
      expect(result.rateKgPerHa).toBeGreaterThanOrEqual(1500);
      expect(result.totalLimeKg).toBe(Math.round(result.rateKgPerHa * 1.5));
      expect(result.bags50kg).toBe(Math.ceil(result.totalLimeKg / 50));
      expect(result.estimatedCostKes).toBe(result.totalLimeKg * 24);
      expect(result.recommendationEn).toContain('CRITICAL ALERT');
    });

    it('triggers warning lime requirement alert when 4.8 <= soil pH < 5.3', () => {
      const result = calculateLimeRequirement(5.0, 2.0);

      expect(result.isRequired).toBe(true);
      expect(result.alertSeverity).toBe('WARNING');
      expect(result.rateKgPerHa).toBeGreaterThan(0);
      expect(result.totalLimeKg).toBe(result.rateKgPerHa * 2.0);
    });

    it('does NOT trigger lime alert when soil pH >= 5.3 (optimal range)', () => {
      const resultOptimal = calculateLimeRequirement(5.8, 1.5);

      expect(resultOptimal.isRequired).toBe(false);
      expect(resultOptimal.rateKgPerHa).toBe(0);
      expect(resultOptimal.totalLimeKg).toBe(0);
      expect(resultOptimal.alertSeverity).toBe('OPTIMAL');
      expect(resultOptimal.recommendationEn).toContain('No agricultural lime required');
    });
  });

  // ─── 2. Fertilizer Blends & Budget Calculations ─────────────────────────────
  describe('Fertilizer Blends & Budget Calculations', () => {
    it('calculates DAP, CAN, NPK 17:17:17 and Lime blends with KES cost budget', () => {
      const prescription = generateVraPrescription('test_farm', 'coffee', testSamples, 0.25);
      const blendsResult = calculateFertilizerBlends(prescription, 4.8, 25);

      expect(blendsResult.targetYieldBagsPerHa).toBe(25);
      expect(blendsResult.blends.length).toBe(4); // DAP, CAN, NPK, Lime

      const dap = blendsResult.blends.find((b) => b.id === 'dap');
      expect(dap).toBeDefined();
      expect(dap?.totalKg).toBeGreaterThan(0);
      expect(dap?.pricePerKgKes).toBe(130);

      const lime = blendsResult.blends.find((b) => b.id === 'lime');
      expect(lime).toBeDefined();
      expect(lime?.totalKg).toBeGreaterThan(0);

      expect(blendsResult.totalInputCostKes).toBeGreaterThan(0);
    });

    it('modulates blend application rate when target yield increases', () => {
      const prescription = generateVraPrescription('test_farm', 'coffee', testSamples, 0.25);
      const baseline = calculateFertilizerBlends(prescription, 5.5, 20);
      const highYield = calculateFertilizerBlends(prescription, 5.5, 30);

      const baselineDap = baseline.blends.find((b) => b.id === 'dap')?.totalKg ?? 0;
      const highYieldDap = highYield.blends.find((b) => b.id === 'dap')?.totalKg ?? 0;

      expect(highYieldDap).toBeGreaterThan(baselineDap);
      expect(highYield.totalInputCostKes).toBeGreaterThan(baseline.totalInputCostKes);
    });
  });

  // ─── 3. VraPrescriptionCard Component Rendering ────────────────────────────
  describe('VraPrescriptionCard Component', () => {
    it('renders block title, acidic pH status, and lime requirement alert when pH < 5.3', () => {
      const onShareMock = jest.fn();

      const {
        getByTestId,
        getByText: _getByText,
        queryByTestId,
      } = render(
        <VraPrescriptionCard
          blockName="Block A · SL28 Arabica"
          soilPh={4.8}
          samples={testSamples}
          targetYieldBagsPerHa={25}
          onPressShare={onShareMock}
          language="en"
        />
      );

      expect(getByTestId('vra-block-title').props.children).toBe('Block A · SL28 Arabica');
      expect(getByTestId('soil-ph-value-text').props.children).toContain(4.8);

      // Lime alert must be present
      expect(getByTestId('lime-requirement-alert')).toBeTruthy();
      expect(getByTestId('lime-rate-per-ha')).toBeTruthy();
      expect(getByTestId('lime-total-dosage')).toBeTruthy();
      expect(getByTestId('lime-cost-kes')).toBeTruthy();

      // Optimal badge should NOT be present
      expect(queryByTestId('soil-ph-optimal-badge')).toBeNull();

      // Zones breakdown
      expect(getByTestId('vra-zone-high')).toBeTruthy();
      expect(getByTestId('vra-zone-medium')).toBeTruthy();
      expect(getByTestId('vra-zone-low')).toBeTruthy();

      // Fertilizer blends
      expect(getByTestId('fertilizer-blends-table')).toBeTruthy();
      expect(getByTestId('blend-item-dap')).toBeTruthy();
      expect(getByTestId('blend-item-can')).toBeTruthy();
      expect(getByTestId('blend-item-npk')).toBeTruthy();
      expect(getByTestId('blend-item-lime')).toBeTruthy();
      expect(getByTestId('total-input-cost-kes')).toBeTruthy();

      // Share button trigger
      const shareBtn = getByTestId('vra-share-prescription-btn');
      fireEvent.press(shareBtn);
      expect(onShareMock).toHaveBeenCalledTimes(1);
    });

    it('renders optimal pH badge and excludes lime alert when pH >= 5.3', () => {
      const { getByTestId, queryByTestId } = render(
        <VraPrescriptionCard
          blockName="Block B · Ruiru 11 Estate"
          soilPh={5.9}
          samples={testSamples}
          language="en"
        />
      );

      // Optimal badge must be present
      expect(getByTestId('soil-ph-optimal-badge')).toBeTruthy();
      // Lime alert must NOT be present
      expect(queryByTestId('lime-requirement-alert')).toBeNull();
      // Lime blend item should NOT be present
      expect(queryByTestId('blend-item-lime')).toBeNull();
    });
  });

  // ─── 4. PrecisionAgronomyScreen Route & Block Switching ─────────────────────
  describe('PrecisionAgronomyScreen Route', () => {
    it('renders block selector and updates prescription when switching blocks', () => {
      const {
        getByTestId,
        getByText: _getByText,
        queryByTestId,
      } = render(<PrecisionAgronomyScreen />);

      expect(getByTestId('precision-vra-screen')).toBeTruthy();
      expect(getByTestId('block-tab-block_a')).toBeTruthy();
      expect(getByTestId('block-tab-block_b')).toBeTruthy();

      // Initially on Block A (default pH 4.8 -> Lime alert present)
      expect(getByTestId('lime-requirement-alert')).toBeTruthy();

      // Switch to Block B (default pH 5.9 -> Optimal)
      const blockBTab = getByTestId('block-tab-block_b');
      fireEvent.press(blockBTab);

      // Lime alert should now be gone, and optimal badge present
      expect(queryByTestId('lime-requirement-alert')).toBeNull();
      expect(getByTestId('soil-ph-optimal-badge')).toBeTruthy();
    });

    it('adjusts target yield using stepper buttons', () => {
      const { getByTestId } = render(<PrecisionAgronomyScreen />);

      const yieldText = getByTestId('target-yield-bags-text');
      expect(yieldText.props.children).toBe(25);

      const increaseBtn = getByTestId('yield-increase-btn');
      fireEvent.press(increaseBtn);
      expect(getByTestId('target-yield-bags-text').props.children).toBe(27);

      const decreaseBtn = getByTestId('yield-decrease-btn');
      fireEvent.press(decreaseBtn);
      expect(getByTestId('target-yield-bags-text').props.children).toBe(25);
    });

    it('triggers share via SMS/WhatsApp button', () => {
      const { getByTestId } = render(<PrecisionAgronomyScreen />);

      const exportBtn = getByTestId('export-sms-whatsapp-btn');
      expect(exportBtn).toBeTruthy();
      fireEvent.press(exportBtn);
    });
  });
});
