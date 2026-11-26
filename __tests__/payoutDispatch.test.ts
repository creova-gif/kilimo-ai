/**
 * Approved payout_batch → provider dispatch orchestration.
 *
 * Verifies the honest status contract: a pending batch only becomes
 * 'disbursed' when every delivery is provider-ACCEPTED; simulated
 * (provider not configured) stays 'pending'; any failure → 'failed'.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('../lib/supabase', () => ({
  invokeAuthedFunction: jest.fn(),
  supabase: null,
}));

jest.mock('../lib/enterprise/deliverySync', () => ({
  resolveOrgUuid: jest.fn().mockResolvedValue('org-uuid-1'),
}));

import { invokeAuthedFunction } from '../lib/supabase';
import { useEnterpriseStore } from '../store/useEnterpriseStore';
import {
  dispatchApprovedPayoutBatch,
  refreshPayoutBatchStatus,
} from '../lib/payments/payoutDispatch';

const invoke = invokeAuthedFunction as jest.Mock;

function mockDispatchOutcome(kind: 'dispatched' | 'simulated' | 'failed') {
  invoke.mockImplementation(async (_fn: string, opts: { body: Record<string, unknown> }) => {
    const paymentId = opts.body.paymentId as string;
    if (kind === 'failed') {
      return { data: { record: { paymentId, status: 'FAILED' } }, error: { message: 'boom' } };
    }
    return {
      data: {
        record: { paymentId, status: kind === 'dispatched' ? 'DISPATCHED' : 'QUEUED' },
        dispatched: kind === 'dispatched',
        simulated: kind === 'simulated',
      },
      error: null,
    };
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  useEnterpriseStore.getState().resetToDefaults();
});

describe('dispatchApprovedPayoutBatch', () => {
  it('ignores non-pending batches and unknown ids', async () => {
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    useEnterpriseStore
      .getState()
      .markPayoutBatchStatus(batch.id, 'disbursed', new Date().toISOString());
    await dispatchApprovedPayoutBatch(batch.id);
    await dispatchApprovedPayoutBatch('batch-does-not-exist');
    expect(invoke).not.toHaveBeenCalled();
  });

  it('stays pending when the provider is not configured (simulated)', async () => {
    mockDispatchOutcome('simulated');
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    expect(batch.status).toBe('pending');

    await dispatchApprovedPayoutBatch(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('pending');
    expect(after?.disbursedAt).toBeUndefined();
    // One idempotent call per delivery with a batch-scoped paymentId.
    const deliveries = useEnterpriseStore
      .getState()
      .deliveries.filter((d) => d.organizationId === 'org-coop-01' && d.totalAdvanceKes > 0);
    expect(invoke).toHaveBeenCalledTimes(deliveries.length);
    expect(invoke).toHaveBeenCalledWith(
      'mobile-money-payout',
      expect.objectContaining({
        body: expect.objectContaining({
          action: 'dispatch',
          paymentId: expect.stringContaining(`${batch.batchCode}:`),
          amount: expect.any(Number),
        }),
      })
    );
  });

  it('marks disbursed only when every delivery is provider-accepted', async () => {
    mockDispatchOutcome('dispatched');
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');

    await dispatchApprovedPayoutBatch(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('disbursed');
    expect(after?.disbursedAt).toBeTruthy();
  });

  it('marks failed when any delivery dispatch fails', async () => {
    mockDispatchOutcome('failed');
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');

    await dispatchApprovedPayoutBatch(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('failed');
    expect(after?.disbursedAt).toBeUndefined();
  });
});

function mockListRecords(records: Array<Record<string, unknown>>) {
  invoke.mockImplementation(async (_fn: string, opts: { body: Record<string, unknown> }) => {
    if (opts.body.action === 'list') {
      return { data: { records }, error: null };
    }
    return { data: { record: { paymentId: 'x' } }, error: null };
  });
}

describe('refreshPayoutBatchStatus', () => {
  it('keeps pending while payments are still queued', async () => {
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    mockListRecords([
      { payment_id: 'p1', status: 'QUEUED', metadata: { batchId: batch.id } },
      { payment_id: 'p2', status: 'DISPATCHED', metadata: { batchId: batch.id } },
      { payment_id: 'other', status: 'COMPLETED', metadata: { batchId: 'batch-other' } },
    ]);

    await refreshPayoutBatchStatus(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('pending');
  });

  it('marks disbursed once every payment is provider-accepted or settled', async () => {
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    mockListRecords([
      { payment_id: 'p1', status: 'COMPLETED', metadata: { batchId: batch.id } },
      { payment_id: 'p2', status: 'DISPATCHED', metadata: { batchId: batch.id } },
    ]);

    await refreshPayoutBatchStatus(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('disbursed');
    expect(after?.disbursedAt).toBeTruthy();
  });

  it('regresses a disbursed batch to failed when a payment reverses', async () => {
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    useEnterpriseStore
      .getState()
      .markPayoutBatchStatus(batch.id, 'disbursed', new Date().toISOString());
    mockListRecords([
      { payment_id: 'p1', status: 'COMPLETED', metadata: { batchId: batch.id } },
      { payment_id: 'p2', status: 'REVERSED', metadata: { batchId: batch.id } },
    ]);

    await refreshPayoutBatchStatus(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('failed');
  });

  it('leaves the batch untouched when no payment rows reference it', async () => {
    const batch = useEnterpriseStore.getState().executeBatchPayout('org-coop-01');
    mockListRecords([{ payment_id: 'p9', status: 'COMPLETED', metadata: { batchId: 'batch-x' } }]);

    await refreshPayoutBatchStatus(batch.id);

    const after = useEnterpriseStore.getState().payoutBatches.find((b) => b.id === batch.id);
    expect(after?.status).toBe('pending');
  });
});
