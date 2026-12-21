/**
 * RillField — approved payout batch → provider dispatch orchestration.
 *
 * The mobile-money-payout edge function dispatches ONE payment per call
 * (idempotent on paymentId). A PayoutBatchRecord aggregates the org's
 * delivery advance liabilities, so dispatching a batch means one call per
 * delivery, each keyed `${batchCode}:${deliveryId}` — retries and webhook
 * replays collapse onto the same b2c_payments row server-side.
 *
 * Status mapping (honest, fail-closed):
 *   all provider-ACCEPTED        → batch 'disbursed' + disbursedAt
 *   any provider failure         → batch 'failed'
 *   otherwise (simulated/queued) → batch stays 'pending'
 *
 * When PAWAPAY_API_TOKEN is not configured server-side every call returns
 * simulated:true, so an approved batch correctly remains 'pending' — the
 * UI keeps showing the queued/not-connected state.
 */

import { useEnterpriseStore } from '../../store/useEnterpriseStore';
import { dispatchPayout, listPayoutRecords } from './payoutClient';
import { resolveOrgUuid } from '../enterprise/deliverySync';

export async function dispatchApprovedPayoutBatch(batchId: string): Promise<void> {
  const ent = useEnterpriseStore.getState();
  const batch = (ent.payoutBatches || []).find((b) => b.id === batchId);
  if (!batch || batch.status !== 'pending') return;

  const deliveries = ent.deliveries.filter(
    (d) => d.organizationId === batch.organizationId && d.totalAdvanceKes > 0
  );
  if (deliveries.length === 0) return;

  const organizationUuid = await resolveOrgUuid(batch.organizationId);

  let dispatched = 0;
  let simulated = 0;
  let failed = 0;

  // Sequential on purpose: B2C batches must not hammer the provider, and
  // ordering keeps idempotent retries deterministic.
  for (const d of deliveries) {
    const res = await dispatchPayout({
      paymentId: `${batch.batchCode}:${d.id}`,
      coopId: batch.organizationId,
      organizationId: organizationUuid ?? undefined,
      deliveryId: d.id,
      recipient: {
        phoneNumber: d.farmerPhone,
        name: d.farmerName,
        memberNumber: d.memberNumber,
      },
      amount: d.totalAdvanceKes,
      currency: 'KES',
      remarks: `RillField payout ${batch.batchCode}`,
      metadata: { batchId: batch.id, batchCode: batch.batchCode },
    });

    if (!res.ok) failed += 1;
    else if (res.simulated) simulated += 1;
    else if (res.dispatched) dispatched += 1;
    else failed += 1;
  }

  const nextStatus =
    failed > 0
      ? 'failed'
      : simulated > 0 || dispatched < deliveries.length
        ? 'pending'
        : 'disbursed';

  useEnterpriseStore
    .getState()
    .markPayoutBatchStatus(
      batch.id,
      nextStatus,
      nextStatus === 'disbursed' ? new Date().toISOString() : undefined
    );
}

// Payment statuses written by mobile-money-payout + pawapay-webhook.
const PAYOUT_SUCCESS = new Set(['DISPATCHED', 'PROCESSING', 'COMPLETED']);
const PAYOUT_FAILED = new Set(['FAILED', 'REVERSED']);

/**
 * Recompute a batch's status from the authoritative b2c_payments rows.
 * This is how webhook/provider updates (COMPLETED, REVERSED, …) flow back
 * into the local batch register — the batch itself is never trusted over
 * the per-payment records.
 */
export async function refreshPayoutBatchStatus(batchId: string): Promise<void> {
  const ent = useEnterpriseStore.getState();
  const batch = (ent.payoutBatches || []).find((b) => b.id === batchId);
  if (!batch || (batch.status !== 'pending' && batch.status !== 'disbursed')) return;

  const organizationUuid = await resolveOrgUuid(batch.organizationId);
  const { ok, records } = await listPayoutRecords({
    organizationId: organizationUuid ?? undefined,
    coopId: organizationUuid ? undefined : batch.organizationId,
  });
  if (!ok) return;

  const batchPayments = records.filter((r) => r?.metadata?.batchId === batchId);
  if (batchPayments.length === 0) return;

  const statuses = batchPayments.map((r) => String(r?.status ?? ''));
  const anyFailed = statuses.some((s) => PAYOUT_FAILED.has(s));
  const allSuccess = statuses.every((s) => PAYOUT_SUCCESS.has(s));

  const nextStatus = anyFailed ? 'failed' : allSuccess ? 'disbursed' : 'pending';
  if (nextStatus === batch.status) return;

  useEnterpriseStore
    .getState()
    .markPayoutBatchStatus(
      batch.id,
      nextStatus,
      nextStatus === 'disbursed' ? (batch.disbursedAt ?? new Date().toISOString()) : undefined
    );
}

/** Refresh every refreshable batch belonging to an org (mount/focus path). */
export async function refreshPendingPayoutBatches(orgId: string): Promise<void> {
  const batches = (useEnterpriseStore.getState().payoutBatches || []).filter(
    (b) => b.organizationId === orgId && (b.status === 'pending' || b.status === 'disbursed')
  );
  for (const b of batches) {
    await refreshPayoutBatchStatus(b.id).catch(() => {});
  }
}
