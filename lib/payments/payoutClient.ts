/**
 * Kilimo AI — client for the mobile-money-payout edge function.
 *
 * The edge function is the only component that talks to PawaPay; secrets
 * never reach the client. When the function reports `simulated: true`
 * (no PAWAPAY_API_TOKEN configured server-side), callers MUST keep showing
 * the honest "queued / not connected to a live telco" state — never
 * upgrade it to "dispatched" or "paid".
 */

import { invokeAuthedFunction } from '../supabase';
import type { B2CPaymentRecord } from './mobileMoneyGateway';

export interface PayoutDispatchResult {
  ok: boolean;
  /** True only when the provider accepted the payout (PawaPay ACCEPTED). */
  dispatched: boolean;
  /** True when the server recorded the payout but no live provider is configured. */
  simulated: boolean;
  record?: Partial<B2CPaymentRecord> & {
    status?: string;
    /** Server b2c_payments.metadata — carries batchId/batchCode for batch rollups. */
    metadata?: Record<string, unknown>;
  };
  error?: string;
}

export async function dispatchPayout(request: {
  paymentId: string;
  coopId: string;
  organizationId?: string;
  deliveryId?: string;
  recipient: { phoneNumber: string; name?: string; memberNumber?: string };
  amount: number;
  currency?: string;
  remarks?: string;
  metadata?: Record<string, unknown>;
}): Promise<PayoutDispatchResult> {
  const { data, error } = await invokeAuthedFunction('mobile-money-payout', {
    body: { action: 'dispatch', ...request },
  });

  if (error) {
    return {
      ok: false,
      dispatched: false,
      simulated: false,
      error: error.message ?? 'invoke_failed',
    };
  }
  const payload = data as {
    record?: PayoutDispatchResult['record'];
    dispatched?: boolean;
    simulated?: boolean;
    duplicate?: boolean;
    error?: string;
  } | null;

  if (!payload?.record) {
    return {
      ok: false,
      dispatched: false,
      simulated: false,
      error: payload?.error ?? 'empty_response',
    };
  }

  return {
    ok: true,
    dispatched: payload.dispatched === true,
    simulated: payload.simulated === true,
    record: payload.record,
  };
}

export async function listPayoutRecords(filter: {
  organizationId?: string;
  coopId?: string;
  limit?: number;
}): Promise<{ ok: boolean; records: PayoutDispatchResult['record'][]; error?: string }> {
  const { data, error } = await invokeAuthedFunction('mobile-money-payout', {
    body: { action: 'list', ...filter },
  });
  if (error) return { ok: false, records: [], error: error.message ?? 'invoke_failed' };
  const payload = data as { records?: PayoutDispatchResult['record'][] } | null;
  return { ok: true, records: payload?.records ?? [] };
}

export async function fetchPayoutStatus(paymentId: string): Promise<{
  ok: boolean;
  status?: string;
  record?: PayoutDispatchResult['record'];
  error?: string;
}> {
  const { data, error } = await invokeAuthedFunction('mobile-money-payout', {
    body: { action: 'status', paymentId },
  });
  if (error) return { ok: false, error: error.message ?? 'invoke_failed' };
  const payload = data as { record?: PayoutDispatchResult['record'] } | null;
  return {
    ok: !!payload?.record,
    status: payload?.record?.status,
    record: payload?.record,
    error: payload?.record ? undefined : 'not_found',
  };
}
