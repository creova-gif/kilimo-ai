import React from 'react';
import { render, fireEvent, waitFor as _waitFor } from '@testing-library/react-native';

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

jest.mock('react-native-qrcode-svg', () => 'QRCode');

import {
  calculateAgroIdScore,
  getTierBadgeInfo,
  getDefaultCreditProfile,
  FarmerCreditProfile,
} from '../lib/agroid/scoreEngine';
import {
  generateDispatcherKeyPair,
  signWaybill,
  verifyWaybillPayload,
  WaybillPayload,
  SignedWaybill,
} from '../lib/crypto/waybillSigner';
import { COLORS } from '../constants/colors';
import { AgroIdPassportCard } from '../components/agroid/AgroIdPassportCard';
import { WaybillVerificationModal } from '../components/waybill/WaybillVerificationModal';

describe('Mobile RillBadge Credit Passport & Waybill Verification Suite', () => {
  // ─── 1. Scoring Engine & Credit Tier Calculation ───────────────────────────
  describe('RillBadge Scoring Engine Calculation', () => {
    it('calculates deterministic score between 300 and 850 for smallholder profile', () => {
      const profile = getDefaultCreditProfile('FARM-KE-001');
      const result = calculateAgroIdScore(profile);

      expect(result.farmer_id).toBe('FARM-KE-001');
      expect(result.total_score).toBeGreaterThanOrEqual(300);
      expect(result.total_score).toBeLessThanOrEqual(850);
      expect(['AAA', 'AA', 'A', 'B', 'C', 'D']).toContain(result.tier);
      expect(result.max_credit_limit_tzs).toBeGreaterThan(0);
      expect(result.breakdown.delivery_stability_score).toBeGreaterThan(0);
      expect(result.breakdown.tare_honesty_and_quality_score).toBeGreaterThan(0);
    });

    it('assigns provisional Tier C and cold start flag when no deliveries exist', () => {
      const coldProfile: FarmerCreditProfile = {
        farmer_id: 'FARM-NEW-002',
        deliveries: [],
        farm_capital: {
          verified_parcel: true,
          acreage: 2.0,
          tree_count: 500,
          average_tree_age_years: 5,
        },
        loan_history: {
          total_loans_issued: 0,
          loans_repaid_on_time: 0,
          historical_defaults_count: 0,
          current_overdue_balance: 0,
        },
      };

      const result = calculateAgroIdScore(coldProfile);
      expect(result.is_cold_start).toBe(true);
      expect(result.tier).toBe('C');
      expect(result.flags).toContain('COLD_START');
      expect(result.max_credit_limit_tzs).toBe(250_000);
    });

    it('penalizes score and flags anomaly when tare variance exceeds tolerance', () => {
      const fraudulentProfile: FarmerCreditProfile = {
        farmer_id: 'FARM-FRAUD-003',
        deliveries: [
          // 4kg tare on standard 1.5kg container (>10% anomaly rate)
          {
            delivery_id: 'del-01',
            timestamp: Date.now() - 86400000,
            net_kg: 200,
            tare_kg: 4.0,
            standard_tare_kg: 1.5,
            grade: 'A',
          },
          {
            delivery_id: 'del-02',
            timestamp: Date.now() - 172800000,
            net_kg: 220,
            tare_kg: 4.5,
            standard_tare_kg: 1.5,
            grade: 'A',
          },
          {
            delivery_id: 'del-03',
            timestamp: Date.now() - 259200000,
            net_kg: 210,
            tare_kg: 3.8,
            standard_tare_kg: 1.5,
            grade: 'A',
          },
        ],
        farm_capital: {
          verified_parcel: true,
          acreage: 2.0,
          tree_count: 400,
          average_tree_age_years: 6,
        },
        loan_history: {
          total_loans_issued: 1,
          loans_repaid_on_time: 1,
          historical_defaults_count: 0,
          current_overdue_balance: 0,
        },
      };

      const result = calculateAgroIdScore(fraudulentProfile);
      expect(result.flags).toContain('TARE_FRAUD_ANOMALY');
      // Tare honesty score is heavily penalized
      expect(result.breakdown.tare_honesty_and_quality_score).toBeLessThan(100);
    });

    it('penalizes historical defaults and active overdue loans', () => {
      const defaultProfile = getDefaultCreditProfile('FARM-DEFAULT-004', {
        loan_history: {
          total_loans_issued: 2,
          loans_repaid_on_time: 0,
          historical_defaults_count: 1,
          current_overdue_balance: 50000,
        },
      });

      const result = calculateAgroIdScore(defaultProfile);
      expect(result.flags).toContain('HISTORICAL_DEFAULT_PENALTY');
      expect(result.flags).toContain('ACTIVE_OVERDUE_BALANCE');
      expect(result.breakdown.penalties).toBeGreaterThanOrEqual(200);
    });

    it('returns appropriate tier badge metadata in Swahili and English', () => {
      const tierAAASw = getTierBadgeInfo('AAA', 'sw');
      expect(tierAAASw.label).toContain('Tier AAA');
      expect(tierAAASw.color).toBe(COLORS.brandPrimary);

      const tierAEn = getTierBadgeInfo('A', 'en');
      expect(tierAEn.label).toBe('Tier A · Strong');

      const tierDEn = getTierBadgeInfo('D', 'en');
      expect(tierDEn.label).toBe('Tier D · Restricted');
      expect(tierDEn.color).toBe(COLORS.red[500]);
    });
  });

  // ─── 2. AgroIdPassportCard Component Rendering ─────────────────────────────
  describe('AgroIdPassportCard Component', () => {
    it('renders farmer name, score, tier, and KES credit limit', () => {
      const profile = getDefaultCreditProfile('FARM-KE-2026-089');
      const scoreResult = calculateAgroIdScore(profile);

      const { getByTestId, getByText } = render(
        <AgroIdPassportCard
          farmerId="FARM-KE-2026-089"
          farmerName="Baraka Mwenda"
          coopName="Othaya Farmers Co-op"
          creditProfile={profile}
          scoreResult={scoreResult}
          language="en"
        />
      );

      expect(getByText('Baraka Mwenda')).toBeTruthy();
      expect(getByTestId('agroid-score-value')).toBeTruthy();
      expect(getByTestId('agroid-score-value').props.children).toBe(scoreResult.total_score);

      const expectedKes = Math.round(scoreResult.max_credit_limit_tzs / 20);
      expect(getByTestId('agroid-credit-limit-kes').props.children).toContain(
        expectedKes.toLocaleString()
      );
      expect(getByTestId('agroid-delivery-consistency')).toBeTruthy();
      expect(getByTestId('agroid-tare-honesty')).toBeTruthy();
    });

    it('triggers onPressVerifyWaybill when the action button is pressed', () => {
      const onVerifyMock = jest.fn();
      const { getByTestId } = render(
        <AgroIdPassportCard farmerId="FARM-TEST-005" onPressVerifyWaybill={onVerifyMock} />
      );

      const verifyBtn = getByTestId('agroid-inspect-waybill-btn');
      fireEvent.press(verifyBtn);
      expect(onVerifyMock).toHaveBeenCalledTimes(1);
    });

    it('opens check-in QR modal when QR button is pressed', () => {
      const {
        getByTestId,
        getByText,
        queryByTestId: _queryByTestId,
      } = render(<AgroIdPassportCard farmerId="FARM-TEST-006" language="en" />);

      const qrBtn = getByTestId('agroid-qr-checkin-btn');
      fireEvent.press(qrBtn);

      expect(getByText('RillBadge Check-In QR')).toBeTruthy();
      const closeBtn = getByTestId('close-qr-modal-btn');
      fireEvent.press(closeBtn);
    });
  });

  // ─── 3. Offline Ed25519 Waybill Cryptographic Verification ─────────────────
  describe('Waybill Offline Ed25519 Cryptographic Verification', () => {
    let keyPair: { privateKeyHex: string; publicKeyHex: string };
    let testPayload: WaybillPayload;

    beforeAll(async () => {
      keyPair = await generateDispatcherKeyPair();
      const nowSec = Math.floor(Date.now() / 1000);

      testPayload = {
        v: 1,
        waybill_id: 'WB-2026-TEST-0001',
        coop_id: 'COOP-OTHAYA',
        dispatcher_id: 'DISP-GATUGI-01',
        dispatcher_pk: keyPair.publicKeyHex,
        timestamp: nowSec,
        expiry: nowSec + 86400 * 3,
        lot_ids: ['LOT-01'],
        crop: 'Coffee Arabica',
        grade: 'Grade 1 Red Cherry',
        net_kg: 1250,
        bags_count: 21,
        truck_plate: 'KDA 482M',
        driver_name: 'James Mwangi',
        driver_license: 'DL-849201',
        origin_station: 'Gatugi Wet Mill Station',
        destination: 'Dormans Central Mill',
      };
    });

    it('successfully signs and cryptographically verifies an untampered waybill offline', async () => {
      const signed = await signWaybill(testPayload, keyPair.privateKeyHex);
      expect(signed.signature).toBeDefined();
      expect(signed.signature.length).toBe(128); // 64 bytes hex
      expect(signed.qr_data).toContain('KILIMO-WB:');

      const verification = await verifyWaybillPayload(
        signed.payload,
        signed.signature,
        keyPair.publicKeyHex
      );

      expect(verification.valid).toBe(true);
      expect(verification.payload?.waybill_id).toBe('WB-2026-TEST-0001');
      expect(verification.payload?.net_kg).toBe(1250);
    });

    it('rejects a waybill with a tampered net weight payload', async () => {
      const signed = await signWaybill(testPayload, keyPair.privateKeyHex);

      // Malicious tampering: changing weight from 1250kg to 2500kg
      const tamperedPayload: WaybillPayload = {
        ...signed.payload,
        net_kg: 2500,
      };

      const verification = await verifyWaybillPayload(
        tamperedPayload,
        signed.signature,
        keyPair.publicKeyHex
      );

      expect(verification.valid).toBe(false);
      expect(verification.error).toContain('Cryptographic signature verification failed');
    });

    it('rejects an expired waybill when expiry timestamp is in the past', async () => {
      const pastSec = Math.floor(Date.now() / 1000) - 1000;
      const expiredPayload: WaybillPayload = {
        ...testPayload,
        expiry: pastSec,
      };

      const signed = await signWaybill(expiredPayload, keyPair.privateKeyHex);
      const verification = await verifyWaybillPayload(
        signed.payload,
        signed.signature,
        keyPair.publicKeyHex
      );

      expect(verification.valid).toBe(false);
      expect(verification.isExpired).toBe(true);
      expect(verification.error).toContain('expired');
    });

    it('rejects a waybill signed with an unauthorized dispatcher key', async () => {
      const rogueKeyPair = await generateDispatcherKeyPair();
      const rogueSigned = await signWaybill(testPayload, rogueKeyPair.privateKeyHex);

      // Verifying against authorized keyPair.publicKeyHex
      const verification = await verifyWaybillPayload(
        rogueSigned.payload,
        rogueSigned.signature,
        keyPair.publicKeyHex
      );

      expect(verification.valid).toBe(false);
      expect(verification.error).toBeDefined();
    });
  });

  // ─── 4. WaybillVerificationModal Component Rendering ───────────────────────
  describe('WaybillVerificationModal Component', () => {
    let validSignedWaybill: SignedWaybill;
    let keyPair: { privateKeyHex: string; publicKeyHex: string };

    beforeAll(async () => {
      keyPair = await generateDispatcherKeyPair();
      const nowSec = Math.floor(Date.now() / 1000);

      const payload: WaybillPayload = {
        v: 1,
        waybill_id: 'WB-2026-OTHAYA-0082',
        coop_id: 'COOP-OTHAYA',
        dispatcher_id: 'DISP-GATUGI-01',
        dispatcher_pk: keyPair.publicKeyHex,
        timestamp: nowSec,
        expiry: nowSec + 86400 * 3,
        lot_ids: ['LOT-01'],
        crop: 'Coffee Arabica',
        grade: 'Grade 1 Red Cherry',
        net_kg: 1320,
        bags_count: 22,
        truck_plate: 'KDA 482M',
        driver_name: 'James Mwangi',
        driver_license: 'DL-849201',
        origin_station: 'Gatugi Wet Mill Station',
        destination: 'Dormans Central Mill Nairobi',
      };

      const signed = await signWaybill(payload, keyPair.privateKeyHex);
      validSignedWaybill = signed;
    });

    it('verifies untampered waybill and displays checksum, net weight, cherries/parchment ratio, and advance payout', async () => {
      const onCloseMock = jest.fn();

      const { getByTestId, findByTestId } = render(
        <WaybillVerificationModal
          visible={true}
          onClose={onCloseMock}
          waybill={validSignedWaybill}
          trustedPublicKeyHex={keyPair.publicKeyHex}
          advanceRateKes={110}
          advancePaymentStatus="disbursed"
          language="en"
        />
      );

      // Wait for asynchronous offline verification to complete
      const verifiedBadge = await findByTestId('waybill-verified-badge');
      expect(verifiedBadge).toBeTruthy();

      expect(getByTestId('waybill-id-header').props.children).toBe('WB-2026-OTHAYA-0082');
      expect(getByTestId('waybill-checksum-text')).toBeTruthy();
      expect(getByTestId('waybill-net-weight-text').props.children).toContain('1,320');
      expect(getByTestId('cherries-parchment-breakdown')).toBeTruthy();

      // Advance payout calculation: 1320kg * 110 KES = 145,200 KES
      const advanceAmountText = getByTestId('waybill-advance-amount-text');
      expect(advanceAmountText.props.children).toContain('145,200');

      const statusBadge = getByTestId('waybill-advance-status-badge');
      expect(statusBadge).toBeTruthy();
    });

    it('displays error badge when waybill signature has been tampered', async () => {
      const tamperedWaybill: SignedWaybill = {
        ...validSignedWaybill,
        payload: {
          ...validSignedWaybill.payload,
          net_kg: 9999, // tampered weight
        },
      };

      const { findByTestId } = render(
        <WaybillVerificationModal
          visible={true}
          onClose={jest.fn()}
          waybill={tamperedWaybill}
          trustedPublicKeyHex={keyPair.publicKeyHex}
        />
      );

      const invalidBadge = await findByTestId('waybill-invalid-badge');
      expect(invalidBadge).toBeTruthy();
    });
  });
});
