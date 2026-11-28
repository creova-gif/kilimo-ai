/**
 * Kilimo AI — Regression tests for the user_notifications pipeline
 *
 * The hook historically queried a non-existent `notifications` table and read
 * `n.content` (real column is `body`), leaving both the history fetch and the
 * realtime channel dead since day one. These tests pin the real table/column
 * contract so the regression cannot return silently.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
}));

jest.mock('expo-device', () => ({ isDevice: false }));

jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  getExpoPushTokenAsync: jest.fn(),
  setNotificationChannelAsync: jest.fn(),
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  scheduleNotificationAsync: jest.fn(),
  AndroidImportance: { MAX: 5 },
  SchedulableTriggerInputTypes: { TIME_INTERVAL: 'timeInterval' },
}));

jest.mock('../lib/supabase', () => {
  const limit = jest.fn();
  const order = jest.fn(() => ({ limit }));
  const eq = jest.fn(() => ({ order }));
  const select = jest.fn(() => ({ eq }));
  const from = jest.fn(() => ({ select }));
  const channelOn = jest.fn();
  const channel = jest.fn(() => ({
    on: channelOn.mockReturnThis(),
    subscribe: jest.fn(),
  }));
  return {
    __mocks: { from, select, eq, order, limit, channel, channelOn },
    supabase: {
      from,
      channel,
      removeChannel: jest.fn(),
      auth: {
        getSession: jest.fn(),
      },
    },
  };
});

const { __mocks } = jest.requireMock('../lib/supabase') as {
  __mocks: {
    from: jest.Mock;
    select: jest.Mock;
    eq: jest.Mock;
    order: jest.Mock;
    limit: jest.Mock;
    channel: jest.Mock;
    channelOn: jest.Mock;
  };
};

import { renderHook, waitFor } from '@testing-library/react-native';
import { supabase } from '../lib/supabase';
import { useKilimoStore } from '../store/useKilimoStore';
import { useNotifications } from '../hooks/useNotifications';

describe('useNotifications — user_notifications pipeline', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    useKilimoStore.getState().clearNotifications();
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({
      data: { session: { user: { id: 'user-1' } } },
    });
    __mocks.limit.mockResolvedValue({
      data: [
        {
          id: 'n-1',
          title: 'Market Alert',
          body: 'Maize prices rose 4% in Arusha',
          type: 'market',
          created_at: '2026-11-28T00:00:00Z',
        },
      ],
      error: null,
    });
  });

  it('queries the user_notifications table, not the dead notifications table', async () => {
    renderHook(() => useNotifications());
    await waitFor(() => expect(__mocks.from).toHaveBeenCalledWith('user_notifications'));
    expect(__mocks.from).not.toHaveBeenCalledWith('notifications');
  });

  it('hydrates the store from the real body column', async () => {
    renderHook(() => useNotifications());
    await waitFor(() => expect(useKilimoStore.getState().notifications.length).toBeGreaterThan(0));
    const notif = useKilimoStore.getState().notifications[0];
    expect(notif.title).toBe('Market Alert');
    expect(notif.body).toBe('Maize prices rose 4% in Arusha');
  });

  it('bounds the history fetch and scopes it to the session user', async () => {
    renderHook(() => useNotifications());
    await waitFor(() => expect(__mocks.limit).toHaveBeenCalledWith(20));
    expect(__mocks.eq).toHaveBeenCalledWith('user_id', 'user-1');
  });

  it('subscribes the realtime channel to user_notifications inserts', async () => {
    renderHook(() => useNotifications());
    await waitFor(() => expect(__mocks.channel).toHaveBeenCalledWith('public:user_notifications'));
    expect(__mocks.channelOn).toHaveBeenCalledWith(
      'postgres_changes',
      expect.objectContaining({ table: 'user_notifications', event: 'INSERT' }),
      expect.any(Function)
    );
  });

  it('does nothing without a session (fails closed, no crash)', async () => {
    (supabase.auth.getSession as jest.Mock).mockResolvedValue({ data: { session: null } });
    renderHook(() => useNotifications());
    // The history fetch returns before hitting .from() when no user exists.
    await new Promise((r) => setTimeout(r, 50));
    expect(__mocks.from).not.toHaveBeenCalledWith('user_notifications');
    expect(useKilimoStore.getState().notifications).toHaveLength(0);
  });
});
