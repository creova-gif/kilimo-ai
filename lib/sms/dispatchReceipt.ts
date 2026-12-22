/**
 * RillField — Instant Delivery Receipt SMS Dispatcher
 *
 * Dispatches instant Swahili / English delivery verification SMS to farmers
 * right after gross/tare deduction is locked at the collection scale.
 */

import { EnterpriseDelivery } from '../../store/useEnterpriseStore';
import { sendSms } from './index';
import {
  formatMoney,
  marketForDialCode,
  marketForDialString,
  phoneNormalize,
  MARKETS,
} from '../markets';

export interface ReceiptDispatchResult {
  ok: boolean;
  sanitizedPhone: string;
  smsBody: string;
  reason?: string;
}

/**
 * Normalizes East African phone numbers (Tanzania +255, Kenya +254, Uganda +256, Rwanda +250)
 * to E.164 format.
 */
export function sanitizeEastAfricaPhone(
  raw: string,
  defaultCountryPrefix: '+255' | '+254' = '+255'
): string {
  const cleaned = raw.replace(/[^0-9+]/g, '');
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const market = marketForDialString(cleaned) ?? marketForDialCode(defaultCountryPrefix);
  const normalized = phoneNormalize(cleaned, market);
  if (normalized) {
    return normalized;
  }
  if (cleaned.startsWith('0')) {
    return `${defaultCountryPrefix}${cleaned.slice(1)}`;
  }
  if (/^25[0456]/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return `${defaultCountryPrefix}${cleaned}`;
}

/**
 * Formats a concise (<160 char) physical delivery receipt in Swahili or English.
 */
export function formatReceiptSms(
  delivery: EnterpriseDelivery,
  coopName = 'Ushirika',
  language: 'sw' | 'en' = 'sw'
): string {
  const shortTicket = delivery.receiptChecksum
    ? delivery.receiptChecksum.slice(0, 8).toUpperCase()
    : delivery.id.slice(0, 8);
  const netKg = delivery.netWeightKg.toFixed(1);
  const grossKg = delivery.grossWeightKg.toFixed(1);
  const tareKg = delivery.tareWeightKg.toFixed(1);
  const gradeLabel = delivery.grade === 'grade_1_cherry' ? 'G1 Cherry' : 'Buni';

  if (language === 'sw') {
    return `RillField Risiti #${shortTicket}: Umewasilisha kg ${netKg} (${grossKg}-${tareKg} chombo), ${gradeLabel}. Malipo ya Awali: ${formatMoney(Math.round(delivery.totalAdvanceKes), MARKETS.KE, { form: 'code' })}. ${coopName}.`;
  }

  return `RillField Receipt #${shortTicket}: Delivered ${netKg}kg (${grossKg}-${tareKg} tare), ${gradeLabel}. Advance: ${formatMoney(Math.round(delivery.totalAdvanceKes), MARKETS.KE, { form: 'code' })}. ${coopName}.`;
}

/**
 * Dispatches the receipt SMS via the Africa's Talking / Supabase edge function channel.
 */
export async function dispatchDeliveryReceiptSms(
  delivery: EnterpriseDelivery,
  farmerPhone: string,
  coopName = 'Ushirika',
  language: 'sw' | 'en' = 'sw'
): Promise<ReceiptDispatchResult> {
  const sanitizedPhone = sanitizeEastAfricaPhone(farmerPhone);
  const smsBody = formatReceiptSms(delivery, coopName, language);

  const res = await sendSms({
    to: sanitizedPhone,
    body: smsBody,
    event: 'payment_received',
    meta: {
      deliveryId: delivery.id,
      receiptChecksum: delivery.receiptChecksum,
      memberNumber: delivery.memberNumber,
      netWeightKg: delivery.netWeightKg,
    },
  });

  return {
    ok: res.ok,
    sanitizedPhone,
    smsBody,
    reason: res.reason,
  };
}
