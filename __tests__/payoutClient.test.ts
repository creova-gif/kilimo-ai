import { dispatchPayout, fetchPayoutStatus } from '../lib/payments/payoutClient';
import { invokeAuthedFunction } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  invokeAuthedFunction: jest.fn(),
}));

const invoke = invokeAuthedFunction as jest.Mock;

const baseRequest = {
  paymentId: 'b2c_del_1_123',
  coopId: 'coop_1',
  recipient: { phoneNumber: '0712345678', name: 'Neema', memberNumber: 'M-1' },
  amount: 5500,
  currency: 'KES',
};

beforeEach(() => jest.clearAllMocks());

describe('dispatchPayout', () => {
  it('reports dispatched only when the server says the provider accepted', async () => {
    invoke.mockResolvedValue({
      data: { record: { paymentId: 'b2c_del_1_123', status: 'DISPATCHED' }, dispatched: true },
      error: null,
    });
    const res = await dispatchPayout(baseRequest);
    expect(res.ok).toBe(true);
    expect(res.dispatched).toBe(true);
    expect(res.simulated).toBe(false);
    expect(invoke).toHaveBeenCalledWith('mobile-money-payout', {
      body: expect.objectContaining({ action: 'dispatch', paymentId: 'b2c_del_1_123' }),
    });
  });

  it('reports simulated when no live provider is configured server-side', async () => {
    invoke.mockResolvedValue({
      data: { record: { paymentId: 'b2c_del_1_123', status: 'QUEUED' }, simulated: true },
      error: null,
    });
    const res = await dispatchPayout(baseRequest);
    expect(res.ok).toBe(true);
    expect(res.dispatched).toBe(false);
    expect(res.simulated).toBe(true);
  });

  it('fails closed on invoke errors — never upgrades to dispatched', async () => {
    invoke.mockResolvedValue({ data: null, error: { message: 'not_authenticated', status: 401 } });
    const res = await dispatchPayout(baseRequest);
    expect(res.ok).toBe(false);
    expect(res.dispatched).toBe(false);
  });

  it('fails closed on empty/malformed responses', async () => {
    invoke.mockResolvedValue({ data: null, error: null });
    const res = await dispatchPayout(baseRequest);
    expect(res.ok).toBe(false);
    expect(res.dispatched).toBe(false);
  });
});

describe('fetchPayoutStatus', () => {
  it('returns the stored status', async () => {
    invoke.mockResolvedValue({
      data: { record: { paymentId: 'b2c_del_1_123', status: 'COMPLETED' } },
      error: null,
    });
    const res = await fetchPayoutStatus('b2c_del_1_123');
    expect(res.ok).toBe(true);
    expect(res.status).toBe('COMPLETED');
  });
});
