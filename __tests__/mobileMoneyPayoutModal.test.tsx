/**
 * Kilimo AI — Mobile Money B2C Advance Payout Modal Unit Test Suite
 *
 * Verifies:
 *   1. Rendering modal with prefilled farmer details (name, member number, advance amount).
 *   2. Operator carrier resolution (Safaricom M-Pesa vs Airtel Money vs MTN MoMo vs Vodacom M-Pesa).
 *   3. Fee deduction math and net amount calculation per telco pricing tiers.
 *   4. Amount preset selection (100% full, 50% half, 25% quarter, and custom amount).
 *   5. Supervisor 4-digit PIN confirmation lock and successful payment dispatch.
 *   6. Circuit breaker warning display when single transaction or daily cap is exceeded.
 *   7. Offline outbox queueing fallback with Swahili status message.
 *   8. Integration with fast intake weighbridge screen (app/enterprise/fast-intake.tsx).
 */

import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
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

import {
  MobileMoneyPayoutModal,
  DeliveryPayoutData,
  getProviderDisplayInfo,
} from '../components/payments/MobileMoneyPayoutModal';
import { MobileMoneyGateway } from '../lib/payments/mobileMoneyGateway';
import { useKilimoStore } from '../store/useKilimoStore';
import FastIntakeScreen from '../app/enterprise/fast-intake';

describe('Mobile Money B2C Advance Payout Modal', () => {
  let testGateway: MobileMoneyGateway;

  const mockDelivery: DeliveryPayoutData = {
    deliveryId: 'del_test_2026_001',
    farmerName: 'Wanjiku Mwangi',
    farmerPhone: '0712345678',
    memberNumber: 'OTH-402',
    netWeightKg: 50.0,
    advanceAmountKes: 5500,
    crop: 'Kahawa (Coffee Arabica)',
  };

  beforeEach(() => {
    testGateway = new MobileMoneyGateway('test_secret_2026');
    useKilimoStore.setState({
      language: 'sw',
      isOffline: false,
      isOnline: true,
      syncQueue: [],
    });
    jest.clearAllMocks();
  });

  test('renders modal with prefilled farmer details and gross advance amount', () => {
    const handleClose = jest.fn();
    const handleDispatched = jest.fn();

    const { getByText, getByTestId } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={handleClose}
        onPaymentDispatched={handleDispatched}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    // Verify farmer name and member number
    expect(getByText('Wanjiku Mwangi')).toBeTruthy();
    expect(getByText(/OTH-402/)).toBeTruthy();

    // Verify phone input pre-fill
    const phoneInput = getByTestId('farmer-phone-input');
    expect(phoneInput.props.value).toBe('0712345678');

    // Verify prefilled carrier badge (0712 -> Safaricom M-Pesa)
    expect(getByText('Safaricom M-Pesa')).toBeTruthy();

    // Verify Gross amount
    const grossEl = getByTestId('breakdown-gross-amount');
    expect(grossEl).toBeTruthy();
    expect(grossEl.props.children).toContain('5,500');
  });

  test('resolves carrier operator dynamically as operator edits phone number', () => {
    const { getByTestId, getByText } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={jest.fn()}
        onPaymentDispatched={jest.fn()}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    const phoneInput = getByTestId('farmer-phone-input');

    // Initial Kenya Safaricom (0712...)
    expect(getByText('Safaricom M-Pesa')).toBeTruthy();

    // Edit to Kenya Airtel (0733...)
    fireEvent.changeText(phoneInput, '0733123456');
    expect(getByText('Airtel Money Kenya')).toBeTruthy();

    // Edit to Uganda MTN (+256772...)
    fireEvent.changeText(phoneInput, '+256772123456');
    expect(getByText('MTN MoMo')).toBeTruthy();

    // Edit to Tanzania Vodacom (+255754...)
    fireEvent.changeText(phoneInput, '+255754123456');
    expect(getByText('Vodacom M-Pesa')).toBeTruthy();
  });

  test('calculates tiered carrier fee and net disbursement correctly', () => {
    const { getByTestId } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={jest.fn()}
        onPaymentDispatched={jest.fn()}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    // For 5,500 KES on MPESA_KE, Safaricom tier (5001-10000) fee is 55 KES
    // Net to farmer = 5,500 - 55 = 5,445 KES
    const grossEl = getByTestId('breakdown-gross-amount');
    const feeEl = getByTestId('breakdown-fee-amount');
    const netEl = getByTestId('breakdown-net-amount');

    expect(grossEl.props.children).toContain('5,500');
    expect(feeEl.props.children).toContain('55');
    expect(netEl.props.children).toContain('5,445');
  });

  test('switches amount and recalculates net on 50% and 100% preset selection', () => {
    const { getByTestId } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={jest.fn()}
        onPaymentDispatched={jest.fn()}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    // Initial 100% full advance: 5,500 KES -> Fee 55 KES -> Net 5,445 KES
    expect(getByTestId('breakdown-net-amount').props.children).toContain('5,445');

    // Tap 50% preset: 50% of 5,500 = 2,750 KES
    // MPESA_KE tier for 2,750 (2501-5000) fee is 33 KES
    // Net to farmer = 2,750 - 33 = 2,717 KES
    const preset50Btn = getByTestId('preset-50');
    fireEvent.press(preset50Btn);

    expect(getByTestId('breakdown-gross-amount').props.children).toContain('2,750');
    expect(getByTestId('breakdown-fee-amount').props.children).toContain('33');
    expect(getByTestId('breakdown-net-amount').props.children).toContain('2,717');

    // Tap 100% preset: back to 5,500 KES
    const preset100Btn = getByTestId('preset-100');
    fireEvent.press(preset100Btn);

    expect(getByTestId('breakdown-gross-amount').props.children).toContain('5,500');
    expect(getByTestId('breakdown-fee-amount').props.children).toContain('55');
    expect(getByTestId('breakdown-net-amount').props.children).toContain('5,445');
  });

  test('validates supervisor PIN authorization and dispatches payment successfully', async () => {
    const handleClose = jest.fn();
    const handleDispatched = jest.fn();

    const { getByTestId, queryByTestId, getByText } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={handleClose}
        onPaymentDispatched={handleDispatched}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    const pinInput = getByTestId('supervisor-pin-input');
    const dispatchBtn = getByTestId('dispatch-payout-button');

    // Try without PIN
    fireEvent.press(dispatchBtn);
    expect(getByTestId('supervisor-pin-error')).toBeTruthy();
    expect(queryByTestId('payout-success-banner')).toBeNull();

    // Try with incorrect PIN
    fireEvent.changeText(pinInput, '9999');
    fireEvent.press(dispatchBtn);
    expect(getByTestId('supervisor-pin-error')).toBeTruthy();
    expect(queryByTestId('payout-success-banner')).toBeNull();

    // Enter correct supervisor PIN (1234)
    fireEvent.changeText(pinInput, '1234');
    fireEvent.press(dispatchBtn);

    // Expect success banner to be displayed
    await waitFor(() => {
      expect(getByTestId('payout-success-banner')).toBeTruthy();
    });

    // Check idempotency key displayed
    const idempKeyEl = getByTestId('payout-idempotency-key');
    expect(idempKeyEl.props.children).toContain('idemp_b2c_coop_othaya_del_test_2026_001_5500');

    // Check notification badge
    expect(getByTestId('notification-badge')).toBeTruthy();

    // Finish payout
    const finishBtn = getByTestId('finish-payout-button');
    fireEvent.press(finishBtn);

    expect(handleDispatched).toHaveBeenCalledTimes(1);
    expect(handleDispatched.mock.calls[0][0].status).toBe('DISPATCHED');
    expect(handleDispatched.mock.calls[0][0].netDisbursed).toBe(5445);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  test('displays circuit breaker warning when single transaction limit is exceeded', () => {
    // Configure circuit breaker with max single limit of 4,000 KES
    testGateway.setCircuitBreaker('coop_othaya', {
      maxSingleTransaction: 4000,
      maxDailyAmount: 1000000,
    });

    const { getByTestId } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={jest.fn()}
        onPaymentDispatched={jest.fn()}
        deliveryData={mockDelivery} // 5,500 KES > 4,000 KES
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    const warningEl = getByTestId('circuit-breaker-warning');
    expect(warningEl).toBeTruthy();

    // Dispatch button should be disabled
    const dispatchBtn = getByTestId('dispatch-payout-button');
    expect(dispatchBtn.props.accessibilityState?.disabled || dispatchBtn.props.disabled).toBe(true);
  });

  test('falls back to offline outbox queueing when network is unavailable', async () => {
    useKilimoStore.setState({ isOffline: true, isOnline: false });

    const handleDispatched = jest.fn();

    const { getByTestId, getByText } = render(
      <MobileMoneyPayoutModal
        visible={true}
        onClose={jest.fn()}
        onPaymentDispatched={handleDispatched}
        deliveryData={mockDelivery}
        coopId="coop_othaya"
        currency="KES"
        gateway={testGateway}
      />
    );

    const pinInput = getByTestId('supervisor-pin-input');
    const dispatchBtn = getByTestId('dispatch-payout-button');

    fireEvent.changeText(pinInput, '1234');
    fireEvent.press(dispatchBtn);

    await waitFor(() => {
      expect(getByTestId('payout-success-banner')).toBeTruthy();
    });

    // Check offline status badge
    expect(getByTestId('offline-status-badge')).toBeTruthy();
    expect(getByText(/Imehifadhiwa Nje ya Mtandao/)).toBeTruthy();

    // Verify store sync queue has received the payout
    const syncQueue = useKilimoStore.getState().syncQueue;
    expect(syncQueue.length).toBe(1);
    expect(syncQueue[0].type).toBe('b2c_payout');
    expect((syncQueue[0].payload as any).idempotencyKey).toContain('idemp_b2c_coop_othaya');
  });

  test('getProviderDisplayInfo returns accurate metadata for all operators', () => {
    expect(getProviderDisplayInfo('MPESA_KE').name).toBe('Safaricom M-Pesa');
    expect(getProviderDisplayInfo('AIRTEL_KE').name).toBe('Airtel Money Kenya');
    expect(getProviderDisplayInfo('VODACOM_TZ').name).toBe('Vodacom M-Pesa');
    expect(getProviderDisplayInfo('TIGO_TZ').name).toBe('Tigo Pesa');
    expect(getProviderDisplayInfo('MTN_UG').name).toBe('MTN MoMo');
    expect(getProviderDisplayInfo('PAWAPAY_B2C').name).toBe('PawaPay B2C');
  });

  test('fast intake screen integrates Mobile Money payout trigger and updates receipt state', async () => {
    const { getByTestId, getByText, queryByTestId } = render(<FastIntakeScreen />);

    // Fast intake screen renders
    expect(getByTestId('gross-weight-input')).toBeTruthy();

    // Enter gross weight: 51.5 kg (tare is 1.5 -> net is 50.0 kg -> advance is 5,500 KES)
    fireEvent.changeText(getByTestId('gross-weight-input'), '51.5');

    // Submit physical intake delivery
    const submitBtn = getByTestId('submit-delivery-btn');
    fireEvent.press(submitBtn);

    // Post-intake receipt modal should be visible
    await waitFor(() => {
      expect(getByText('Upimaji Umekamilika!')).toBeTruthy();
    });

    // Check "Lipa kwa M-Pesa / MoMo" button is rendered
    const momoBtn = getByTestId('open-mobile-money-payout-btn');
    expect(momoBtn).toBeTruthy();
    expect(getByText('Lipa kwa M-Pesa / MoMo')).toBeTruthy();

    // Tap "Lipa kwa M-Pesa / MoMo"
    fireEvent.press(momoBtn);

    // Payout modal should open
    await waitFor(() => {
      expect(getByTestId('farmer-phone-input')).toBeTruthy();
      expect(getByTestId('supervisor-pin-input')).toBeTruthy();
    });

    // Enter supervisor PIN and dispatch
    fireEvent.changeText(getByTestId('supervisor-pin-input'), '1234');
    fireEvent.press(getByTestId('dispatch-payout-button'));

    // Check success banner in payout modal
    await waitFor(() => {
      expect(getByTestId('payout-success-banner')).toBeTruthy();
    });

    // Finish payout modal
    fireEvent.press(getByTestId('finish-payout-button'));

    // Payout modal closes and receipt modal updates with disbursed status
    await waitFor(() => {
      expect(queryByTestId('payout-success-banner')).toBeNull();
      expect(getByText(/Hali ya M-Pesa \/ MoMo:/)).toBeTruthy();
      expect(getByText(/Imelipwa/)).toBeTruthy();
    });
  });
});
