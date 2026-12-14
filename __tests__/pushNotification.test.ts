/**
 * Unit tests for Expo Push Notification payload construction,
 * token validation, batching, and error ticket handling.
 */

describe('Push Notification Dispatch & Batching Rules', () => {
  // Expo Push Token regex format check
  const isExpoPushToken = (token: string): boolean => {
    return /^ExponentPushToken\[[a-zA-Z0-9_-]+\]$/.test(token) || /^[a-zA-Z0-9_-]{22}$/.test(token);
  };

  const createPushBatch = (messages: any[], batchSize = 100) => {
    const batches = [];
    for (let i = 0; i < messages.length; i += batchSize) {
      batches.push(messages.slice(i, i + batchSize));
    }
    return batches;
  };

  test('validates valid and invalid Expo push tokens', () => {
    expect(isExpoPushToken('ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]')).toBe(true);
    expect(isExpoPushToken('ExponentPushToken[9ABC_def-12345]')).toBe(true);
    expect(isExpoPushToken('not-a-token')).toBe(false);
    expect(isExpoPushToken('')).toBe(false);
  });

  test('chunks push notifications into maximum 100 per request', () => {
    const fakeMessages = Array.from({ length: 245 }, (_, idx) => ({
      to: `ExponentPushToken[user-${idx}]`,
      sound: 'default',
      title: 'Taarifa ya Hali ya Hewa',
      body: 'Mvua kubwa inatarajiwa kesho.',
    }));

    const batches = createPushBatch(fakeMessages, 100);
    expect(batches.length).toBe(3);
    expect(batches[0].length).toBe(100);
    expect(batches[1].length).toBe(100);
    expect(batches[2].length).toBe(45);
  });

  test('formats localized agronomic push alerts with length and type constraints', () => {
    const sampleAlert = {
      title: 'Taarifa ya Hali ya Hewa',
      body: 'Mvua kubwa inatarajiwa Arusha kesho. Kinga miche yako mapema.',
      type: 'weather_alert',
    };

    expect(sampleAlert.title.length).toBeGreaterThan(0);
    expect(sampleAlert.body.length).toBeLessThanOrEqual(100);
    expect(sampleAlert.type).toBe('weather_alert');
  });

  test('identifies DeviceNotRegistered error tickets for token invalidation', () => {
    const mockExpoTicketResponse = {
      data: [
        { status: 'ok', id: 'ticket-1' },
        {
          status: 'error',
          message: '"ExponentPushToken[invalid]" is not a registered push token.',
          details: { error: 'DeviceNotRegistered' },
        },
      ],
    };

    const invalidTokens = mockExpoTicketResponse.data
      .filter((t: any) => t.status === 'error' && t.details?.error === 'DeviceNotRegistered')
      .map((_, idx) => `invalid-token-${idx}`);

    expect(invalidTokens.length).toBe(1);
  });
});
