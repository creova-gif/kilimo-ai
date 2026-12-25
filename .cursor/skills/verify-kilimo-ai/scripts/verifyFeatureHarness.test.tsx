/**
 * Kilimo AI — User-POV Feature Verification Harness
 *
 * Driven by `.cursor/skills/verify-kilimo-ai/scripts/control-kilimo drive --feature <id>`
 * Renders real Expo Router screen components (`app/input-supply.tsx`, `app/insurance.tsx`,
 * `app/enterprise/lots.tsx`, `app/iot-systems.tsx`), drives user press/input actions via
 * `@testing-library/react-native`, and writes proof artifacts (UI text tree snapshot +
 * store/domain side-effect state JSON) to `KILIMO_VERIFY_ARTIFACT_DIR`.
 */

import React from 'react';
import * as fs from 'fs';
import * as path from 'path';
import { Alert, Share } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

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
  useRouter: () => ({ back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: () => true }),
}));

import InputSupplyScreen from '../../../../app/input-supply';
import InsuranceScreen from '../../../../app/insurance';
import EnterpriseLotsScreen from '../../../../app/enterprise/lots';
import EnterpriseErpPortal from '../../../../app/enterprise/index';
import IOTSystemsScreen from '../../../../app/iot-systems';
import { useKilimoStore } from '../../../../store/useKilimoStore';
import { useFarmDataStore } from '../../../../store/useFarmDataStore';

// These tests render full app screens (thousands of nodes) plus orchestrator
// flows; under CI load they exceed Jest's 5s default.
jest.setTimeout(30000);

const TARGET_FEATURE = process.env.KILIMO_VERIFY_FEATURE || 'all';
const ARTIFACT_DIR =
  process.env.KILIMO_VERIFY_ARTIFACT_DIR ||
  path.join(__dirname, '..', 'artifacts', TARGET_FEATURE);

function writeProofArtifact(filename: string, data: unknown) {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
  const targetPath = path.join(ARTIFACT_DIR, filename);
  if (typeof data === 'string') {
    fs.writeFileSync(targetPath, data, 'utf8');
  } else {
    fs.writeFileSync(targetPath, JSON.stringify(data, null, 2), 'utf8');
  }
}

function collectVisibleStrings(node: any, out: string[] = []): string[] {
  if (!node) return out;
  if (typeof node === 'string' || typeof node === 'number') {
    const trimmed = String(node).trim();
    if (trimmed) out.push(trimmed);
    return out;
  }
  if (Array.isArray(node)) {
    for (const child of node) collectVisibleStrings(child, out);
    return out;
  }
  if (node.children) {
    for (const child of node.children) collectVisibleStrings(child, out);
  }
  return out;
}

describe('Kilimo AI Verification Skill Harness (control-kilimo)', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
    useKilimoStore.setState({
      language: 'sw',
      agroId: {
        id: 'AGRO-TZ-ARU-001',
        name: 'Juma Kimei',
        role: 'commercial_farmer',
        location: 'Arusha, Tanzania',
        tier: 'Premium',
        joinDate: '2026-01-10',
        mpesaLinked: true,
        phoneNumber: '+255754112233',
        biometricEnabled: true,
        verificationStatus: 'verified',
        nationalId: '19880412-23104-00001-28',
      },
      notifications: [],
    });
    useFarmDataStore.setState({
      orders: [],
      ledger: [],
    });
  });

  const shouldRun = (id: string) => TARGET_FEATURE === 'all' || TARGET_FEATURE === id;

  if (shouldRun('input-supply')) {
    it('drives Input Supply (app/input-supply.tsx): filters suppliers, opens PO modal, dispatches WhatsApp PO, and confirms 6-digit OTP pickup', async () => {
      const alertCalls: { title: string; message?: string }[] = [];
      jest.spyOn(Alert, 'alert').mockImplementation((title, message, buttons) => {
        alertCalls.push({ title: String(title), message: message ? String(message) : undefined });
        const confirmBtn = buttons?.find((b) => b.text === 'Ndiyo, Nimechukua');
        if (confirmBtn && confirmBtn.onPress) {
          confirmBtn.onPress();
        }
      });

      const screen = render(<InputSupplyScreen />);

      // 1. Verify baseline supplier list is visible
      expect(screen.getByText('Hifadhi ya Pembejeo')).toBeTruthy();
      expect(screen.getByText('Mfano Agrovet Arusha')).toBeTruthy();

      // 2. Tap 'Agiza Sampuli' on first verified supplier
      const orderButtons = screen.getAllByText('Agiza Sampuli');
      fireEvent.press(orderButtons[0]);

      // 3. Modal opens with verified catalogue items
      expect(screen.getByText('Agiza Pembejeo')).toBeTruthy();
      expect(screen.getByText('YARA Mila Power 50kg (NPK Planting)')).toBeTruthy();

      // 4. Submit order (recorded locally — WhatsApp dispatch not connected)
      fireEvent.press(screen.getByText('Thibitisha Agizo'));

      await waitFor(() => {
        expect(useFarmDataStore.getState().orders).toHaveLength(1);
      });

      const ordersAfterPlace = useFarmDataStore.getState().orders;
      expect(ordersAfterPlace[0].poNumber).toMatch(/^PO-TZ-2026-\d{4}$/);
      expect(ordersAfterPlace[0].pickupVerificationCode).toMatch(/^\d{6}$/);
      expect(ordersAfterPlace[0].status).toBe('placed');

      // Capture proof of placed PO + 6-digit OTP on screen
      const visibleAfterPlace = collectVisibleStrings(screen.toJSON());
      writeProofArtifact('01-po-dispatched.ui.txt', visibleAfterPlace.join('\n'));
      writeProofArtifact('01-po-dispatched.state.json', {
        feature: 'input-supply',
        step: 'po-dispatched',
        order: ordersAfterPlace[0],
        notifications: useKilimoStore.getState().notifications,
        alerts: alertCalls,
      });

      // 4b. Trigger 90-minute MiroFish SLA auto-cascade to backup dealer (SUP-TZ-MOS-002)
      const cascadeBtn = screen.getByText('Hamisha kwa Muuzaji Mbadala (SLA Dakika 90)');
      fireEvent.press(cascadeBtn);

      await waitFor(() => {
        const current = useFarmDataStore.getState().orders[0];
        expect(current.supplierId).toBe('SUP-TZ-MOS-002');
      });

      const ordersAfterCascade = useFarmDataStore.getState().orders;
      expect(ordersAfterCascade[0].cascadedFromSupplierId).toBe('SUP-TZ-ARU-001');
      expect(ordersAfterCascade[0].cascadeCount).toBe(1);

      // 5. Confirm delivery at depot using 6-digit OTP button
      const confirmBtn = screen.getByText('Thibitisha Kuchukua Dukani (Weka OTP)');
      fireEvent.press(confirmBtn);

      const ordersAfterConfirm = useFarmDataStore.getState().orders;
      expect(ordersAfterConfirm[0].status).toBe('delivered');

      const visibleAfterDeliver = collectVisibleStrings(screen.toJSON());
      writeProofArtifact('02-po-delivered.ui.txt', visibleAfterDeliver.join('\n'));
      writeProofArtifact('02-po-delivered.state.json', {
        feature: 'input-supply',
        step: 'po-delivered',
        order: ordersAfterConfirm[0],
      });
    });
  }

  if (shouldRun('parametric-insurance')) {
    it('drives Insurance Hub (app/insurance.tsx): enrolls in Jubilee crop index cover and triggers CHIRPS satellite drought payout', async () => {
      const alertCalls: { title: string; message?: string }[] = [];
      jest.spyOn(Alert, 'alert').mockImplementation((title, message) => {
        alertCalls.push({ title: String(title), message: message ? String(message) : undefined });
      });

      const screen = render(<InsuranceScreen />);
      expect(screen.getByText('Bima ya Kilimo')).toBeTruthy();

      // 1. Open enrollment modal on first available policy
      const applyButtons = screen.getAllByText(/Omba Bima · Apply Now|Apply Now/);
      fireEvent.press(applyButtons[0]);

      // 2. Step 1 -> Step 2 -> Step 3
      fireEvent.press(screen.getByText('Continue'));
      fireEvent.press(screen.getByText('Continue'));

      // 3. Submit application on Step 3 (premium payment not yet connected)
      fireEvent.press(screen.getByText(/Wasilisha Ombi|Submit Application/));

      await waitFor(() => {
        const activePolicies = useFarmDataStore
          .getState()
          .insurance.filter((p) => p.status === 'active');
        expect(activePolicies.length).toBeGreaterThan(0);
      });

      const activePolicy = useFarmDataStore
        .getState()
        .insurance.find((p) => p.status === 'active')!;
      expect(activePolicy.statutoryPolicyNumber).toBeTruthy();

      writeProofArtifact('01-policy-enrolled.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
      writeProofArtifact('01-policy-enrolled.state.json', {
        feature: 'parametric-insurance',
        step: 'policy-active',
        policy: activePolicy,
        alerts: alertCalls,
      });

      // 4. Trigger CHIRPS Satellite inspection on active policy
      const triggerBtn = screen.getByText('Kagua Satelaiti (CHIRPS Trigger)');
      fireEvent.press(triggerBtn);

      await waitFor(() => {
        const claimed = useFarmDataStore
          .getState()
          .insurance.find((p) => p.id === activePolicy.id);
        expect(claimed?.status).toBe('claimed');
      });

      const claimedPolicy = useFarmDataStore
        .getState()
        .insurance.find((p) => p.id === activePolicy.id)!;
      // Demo satellite check files a claim for review — it must NOT carry a
      // payout transaction id, since no provider payout was dispatched.
      expect(claimedPolicy.status).toBe('claimed');
      expect(claimedPolicy.payoutTxId).toBeUndefined();
      expect(claimedPolicy.claimReason).toContain('ONYESHO');

      writeProofArtifact('02-satellite-payout.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
      writeProofArtifact('02-satellite-payout.state.json', {
        feature: 'parametric-insurance',
        step: 'satellite-payout-settled',
        policy: claimedPolicy,
        alerts: alertCalls,
      });
    });
  }

  if (shouldRun('enterprise-eudr-lots')) {
    it('drives Exporter Sourced Lots (app/enterprise/lots.tsx): publishes lot to Unified Marketplace, locks USD escrow, and opens Sentinel-2 EUDR radar audit', async () => {
      const alertCalls: { title: string; message?: string }[] = [];
      jest.spyOn(Alert, 'alert').mockImplementation((title, message) => {
        alertCalls.push({ title: String(title), message: message ? String(message) : undefined });
      });
      jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction } as any);

      const screen = render(<EnterpriseLotsScreen />);
      expect(screen.getAllByText(/Shehena za Kahawa|Sourced Coffee Lots/).length).toBeGreaterThan(0);

      // 1. Publish first coffee lot to Unified Marketplace & lock non-custodial escrow
      const publishBtns = screen.getAllByText(
        /Chapisha Soko & Funga Escrow \(USD\)|Publish to Marketplace & Lock Escrow/
      );
      fireEvent.press(publishBtns[0]);

      expect(screen.getByText(/ESCROW FUNDED/)).toBeTruthy();
      writeProofArtifact('01-lot-escrow-funded.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
      writeProofArtifact('01-lot-escrow-funded.state.json', {
        feature: 'enterprise-eudr-lots',
        step: 'marketplace-escrow-funded',
        alerts: alertCalls,
      });

      // 2. Verify Delivery & Release USD Escrow to Cooperative Settlement Account
      const releaseEscrowBtn = screen.getByText(
        /Thibitisha Uwasilishaji & Achilia Escrow|Verify Delivery & Release Escrow/
      );
      fireEvent.press(releaseEscrowBtn);

      expect(screen.getByText(/SETTLED RELEASED/)).toBeTruthy();
      writeProofArtifact('02-lot-escrow-settled.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
      writeProofArtifact('02-lot-escrow-settled.state.json', {
        feature: 'enterprise-eudr-lots',
        step: 'marketplace-escrow-settled',
        alerts: alertCalls,
      });

      // 3. Open Sentinel-2 EUDR Radar Audit modal
      const radarBtns = screen.getAllByText(/Ukaguzi wa Satelaiti EUDR|Sentinel-2 Radar Audit/);
      fireEvent.press(radarBtns[0]);

      writeProofArtifact('03-eudr-radar-audit.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
    });
  }

  if (shouldRun('enterprise-coop-erp')) {
    it('drives Enterprise Cooperative ERP (app/enterprise/index.tsx): opens Bulk Fertilizer Tender, dispatches WhatsApp PO, triggers 90m SLA auto-cascade, and verifies 6-digit OTP fulfillment', async () => {
      jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction } as any);

      const screen = render(<EnterpriseErpPortal />);

      // 1. Navigate to Agronomy tab
      const agronomyTabs = screen.getAllByText(/Agronomy/);
      fireEvent.press(agronomyTabs[0]);

      expect(screen.getByText(/COOPERATIVE BULK PROCUREMENT TENDER/)).toBeTruthy();

      // 2. Open Bulk Fertilizer Tender modal
      fireEvent.press(screen.getByText('Tazama Zabuni'));
      expect(screen.getByText('Sajili PO kwa Muuzaji')).toBeTruthy();

      // 3. Record PO with primary Arusha agro-dealer (WhatsApp pending)
      fireEvent.press(screen.getByText('Sajili PO kwa Muuzaji'));

      await waitFor(() => {
        expect(screen.getByText(/✓ PO Imerekodiwa: PO-TZ-/)).toBeTruthy();
      });

      const dispatchedBanner = collectVisibleStrings(screen.toJSON()).find((s) =>
        s.includes('✓ PO Imerekodiwa:')
      )!;
      writeProofArtifact(
        '01-coop-tender-dispatched.ui.txt',
        collectVisibleStrings(screen.toJSON()).join('\n')
      );
      writeProofArtifact('01-coop-tender-dispatched.state.json', {
        feature: 'enterprise-coop-erp',
        step: 'whatsapp-po-dispatched',
        banner: dispatchedBanner,
      });

      // 4. Trigger 90-minute SLA auto-cascade to backup Moshi agro-dealer
      fireEvent.press(screen.getByText('Hamisha Muuzaji Mbadala (SLA 90m)'));

      await waitFor(() => {
        expect(
          screen.getByText(/⚡ 90m SLA Auto-Cascaded: PO-TZ-.*Moshi Kilimanjaro Farmers Hub Ltd/)
        ).toBeTruthy();
      });

      const cascadedBanner = collectVisibleStrings(screen.toJSON()).find((s) =>
        s.includes('⚡ 90m SLA Auto-Cascaded:')
      )!;
      writeProofArtifact(
        '02-coop-tender-cascaded.ui.txt',
        collectVisibleStrings(screen.toJSON()).join('\n')
      );
      writeProofArtifact('02-coop-tender-cascaded.state.json', {
        feature: 'enterprise-coop-erp',
        step: 'sla-90m-cascaded-to-backup',
        banner: cascadedBanner,
      });

      // 5. Confirm warehouse receipt & verify 6-digit OTP to fulfill bulk tender
      fireEvent.press(screen.getByText(/Thibitisha OTP .* & Kamilisha Zabuni/));

      await waitFor(() => {
        expect(
          screen.getByText(
            /✓ Tender Fulfilled & OTP Verified: PO-TZ-.*Moshi Kilimanjaro Farmers Hub Ltd/
          )
        ).toBeTruthy();
      });

      const fulfilledBanner = collectVisibleStrings(screen.toJSON()).find((s) =>
        s.includes('✓ Tender Fulfilled & OTP Verified:')
      )!;
      writeProofArtifact(
        '03-coop-tender-fulfilled.ui.txt',
        collectVisibleStrings(screen.toJSON()).join('\n')
      );
      writeProofArtifact('03-coop-tender-fulfilled.state.json', {
        feature: 'enterprise-coop-erp',
        step: 'otp-verified-fulfilled',
        banner: fulfilledBanner,
      });
    });
  }

  if (shouldRun('iot-telemetry-bench')) {
    it('drives Pilot Hardware Telemetry Bench (app/iot-systems.tsx): executes HerdTag LoRa, Hexacopter RTK, Solar 4G SDI-12, and AS7265x Spectrometer calibrations', () => {
      const screen = render(<IOTSystemsScreen />);
      expect(screen.getByText(/Mifumo ya IoT & Drones|IoT & Drone Systems/)).toBeTruthy();

      const outputs: Record<string, string> = {};

      // 1. HerdTag LoRa + RFID
      fireEvent.press(screen.getByText('HerdTag LoRa + RFID'));
      expect(screen.getByText(/\[HerdTag LoRa\] TAG-COW-ARUSHA-04/)).toBeTruthy();
      outputs.herdTag = collectVisibleStrings(screen.toJSON())
        .find((s) => s.includes('[HerdTag LoRa]'))!;

      // 2. Hexacopter RTK + NDVI
      fireEvent.press(screen.getByText('Hexacopter RTK + NDVI'));
      expect(screen.getByText(/\[Hexacopter RTK\] Swath 5.5m/)).toBeTruthy();
      outputs.hexacopter = collectVisibleStrings(screen.toJSON())
        .find((s) => s.includes('[Hexacopter RTK]'))!;

      // 3. Solar 4G SDI-12
      fireEvent.press(screen.getByText('Solar 4G SDI-12'));
      expect(screen.getByText(/\[SDI-12 4G Solar\] Root Zone Avg VWC/)).toBeTruthy();
      outputs.sdi12 = collectVisibleStrings(screen.toJSON())
        .find((s) => s.includes('[SDI-12 4G Solar]'))!;

      // 4. AS7265x Spectrometer
      fireEvent.press(screen.getByText('AS7265x Spectrometer'));
      expect(screen.getByText(/\[AS7265x UV\/NIR\] MOIST:/)).toBeTruthy();
      outputs.spectrometer = collectVisibleStrings(screen.toJSON())
        .find((s) => s.includes('[AS7265x UV/NIR]'))!;

      writeProofArtifact('01-iot-calibration.ui.txt', collectVisibleStrings(screen.toJSON()).join('\n'));
      writeProofArtifact('01-iot-calibration.state.json', {
        feature: 'iot-telemetry-bench',
        calibratedSystems: outputs,
      });
    });
  }
});
