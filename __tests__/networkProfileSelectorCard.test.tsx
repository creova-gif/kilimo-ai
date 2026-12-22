/**
 * RillField — NetworkProfileSelectorCard Component Tests
 *
 * Verifies interactive profile selection, live metric updates,
 * forced drop toggle, and benchmark execution with 2G bandwidth budget feedback.
 */

import React from 'react';
import { render, fireEvent, act, waitFor } from '@testing-library/react-native';
import { NetworkProfileSelectorCard } from '../components/network/NetworkProfileSelectorCard';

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

describe('NetworkProfileSelectorCard Component', () => {
  test('renders all 4 connectivity simulation profiles', () => {
    const { getByTestId, getByText } = render(<NetworkProfileSelectorCard />);

    expect(getByTestId('profile-btn-2G_EDGE')).toBeTruthy();
    expect(getByTestId('profile-btn-3G_RURAL')).toBeTruthy();
    expect(getByTestId('profile-btn-4G_URBAN')).toBeTruthy();
    expect(getByTestId('profile-btn-OFFLINE')).toBeTruthy();

    // Default 2G EDGE bandwidth metric
    expect(getByText('50 kbps')).toBeTruthy();
    expect(getByText('750 ms')).toBeTruthy();
    expect(getByText('12%')).toBeTruthy();
    expect(getByText('0.50 KES/MB')).toBeTruthy();
  });

  test('switches active profile and calls onProfileChange callback', () => {
    const onProfileChange = jest.fn();
    const { getByTestId, getByText } = render(
      <NetworkProfileSelectorCard onProfileChange={onProfileChange} />
    );

    // Switch to 4G Urban
    fireEvent.press(getByTestId('profile-btn-4G_URBAN'));

    expect(onProfileChange).toHaveBeenCalledWith(
      expect.objectContaining({
        type: '4G_URBAN',
        bandwidthKbps: 12000,
        baseLatencyMs: 45,
      })
    );

    expect(getByText('12 Mbps')).toBeTruthy();
    expect(getByText('45 ms')).toBeTruthy();
    expect(getByText('0.15 KES/MB')).toBeTruthy();
  });

  test('toggles forced packet drops for stress testing', () => {
    const { getByTestId } = render(<NetworkProfileSelectorCard />);
    const switchEl = getByTestId('forced-failure-toggle');

    expect(switchEl.props.value).toBe(false);
    fireEvent(switchEl, 'valueChange', true);
    expect(switchEl.props.value).toBe(true);
  });

  test('runs benchmark on standard payload and renders 2G BUDGET OK telemetry', async () => {
    const { getByTestId, getByText } = render(
      <NetworkProfileSelectorCard defaultProfile="4G_URBAN" />
    );

    const benchmarkBtn = getByTestId('benchmark-outbox-btn');

    await act(async () => {
      fireEvent.press(benchmarkBtn);
    });

    await waitFor(() => {
      expect(getByTestId('benchmark-result-card')).toBeTruthy();
      expect(getByTestId('budget-status-badge')).toBeTruthy();
    });

    expect(getByText('2G BUDGET OK')).toBeTruthy();
  });

  test('runs benchmark on oversized payload and renders BUDGET EXCEEDED with compression tips', async () => {
    const { getByTestId, getByText } = render(
      <NetworkProfileSelectorCard defaultProfile="2G_EDGE" />
    );

    // Select oversized payload mode
    const oversizedPill = getByText(/Kubwa mno|Oversized/);
    fireEvent.press(oversizedPill);

    const benchmarkBtn = getByTestId('benchmark-outbox-btn');

    await act(async () => {
      fireEvent.press(benchmarkBtn);
    });

    await waitFor(() => {
      expect(getByTestId('benchmark-result-card')).toBeTruthy();
      expect(getByText('BUDGET EXCEEDED')).toBeTruthy();
    });

    // Check compression suggestions
    expect(getByText(/Compress JSON keys/)).toBeTruthy();
    expect(getByText(/Strip high-resolution base64/)).toBeTruthy();
  });
});
