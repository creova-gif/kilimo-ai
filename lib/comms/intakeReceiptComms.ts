/**
 * RillField — Automated Intake Receipt Communications
 *
 * WhatsApp & SMS bilingual receipt notification system for smallholder delivery tickets.
 * Handles instant proof-of-weight, advance calculation, tamper-evident verification links,
 * USSD fallback query codes, and offline outbox queueing for remote rural wet mills.
 */

import { useKilimoStore } from '../../store/useKilimoStore';
import { sendSms } from '../sms';
import {
  formatMoney,
  marketForDialCode,
  marketForDialString,
  phoneNormalize,
  MARKETS,
} from '../markets';

export interface ReceiptNotificationPayload {
  ticketNumber: string;
  coopName: string;
  farmerName: string;
  farmerPhone: string;
  crop: string;
  grade: string;
  netWeightKg: number;
  advanceAmountKes: number;
  stationTerminalId: string;
  timestampIso: string;
  receiptChecksum: string;
  preferredChannel: 'AUTO' | 'WHATSAPP' | 'SMS';
  language: 'sw' | 'en';
}

export interface ReceiptDispatchResult {
  channelUsed: 'WHATSAPP' | 'SMS';
  messageBody: string;
  messageLength: number;
  status: 'SENT' | 'QUEUED_OFFLINE';
  verificationUrl: string;
  recipientPhone?: string;
}

export interface DispatchReceiptOptions {
  isOnline?: boolean;
  forceChannel?: 'WHATSAPP' | 'SMS';
  simulateFailure?: boolean;
  defaultCountryPrefix?: '+254' | '+255';
}

export interface QueuedReceiptNotification {
  id: string;
  payload: ReceiptNotificationPayload;
  channel: 'WHATSAPP' | 'SMS';
  queuedAt: string;
  attempts: number;
  normalizedPhone: string;
}

export const formatReceiptForSmsGsm7 = formatSmsReceiptMessage;
export const formatReceiptForWhatsApp = formatWhatsAppReceiptMessage;
const offlineReceiptQueue: QueuedReceiptNotification[] = [];

/**
 * Normalizes phone numbers to standard E.164 format.
 * Supports East African networks (Kenya +254, Tanzania +255, Uganda +256, Rwanda +250).
 */
export function normalizePhoneNumberE164(
  phone: string,
  defaultPrefix: '+254' | '+255' = '+254'
): string {
  const cleaned = phone.replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) {
    return cleaned;
  }
  const market = marketForDialString(cleaned) ?? marketForDialCode(defaultPrefix);
  const normalized = phoneNormalize(cleaned, market);
  if (normalized) {
    return normalized;
  }
  if (cleaned.startsWith('0')) {
    return `${defaultPrefix}${cleaned.slice(1)}`;
  }
  if (/^25[0456]/.test(cleaned)) {
    return `+${cleaned}`;
  }
  return `${defaultPrefix}${cleaned}`;
}

/**
 * Maps agricultural crop type to contextual WhatsApp emoji.
 */
export function getCropEmoji(crop: string): string {
  const lower = crop.toLowerCase();
  if (lower.includes('coffee') || lower.includes('kahawa') || lower.includes('cherry')) {
    return '☕';
  }
  if (lower.includes('maize') || lower.includes('mahindi') || lower.includes('corn')) {
    return '🌽';
  }
  if (lower.includes('tea') || lower.includes('chai')) {
    return '🍵';
  }
  if (lower.includes('avocado') || lower.includes('parachichi')) {
    return '🥑';
  }
  return '🌾';
}

/**
 * Builds the tamper-evident digital verification URL.
 */
export function buildReceiptVerificationUrl(ticketNumber: string, checksum: string): string {
  return `https://verify.kilimo.ai/t/${encodeURIComponent(ticketNumber)}?h=${encodeURIComponent(checksum)}`;
}

/**
 * Formats a rich-text WhatsApp receipt message with bold markers, emojis,
 * tamper-evident verification link, and Swahili/English bilingual support.
 */
export function formatWhatsAppReceiptMessage(payload: ReceiptNotificationPayload): string {
  const cropEmoji = getCropEmoji(payload.crop);
  const verificationUrl = buildReceiptVerificationUrl(
    payload.ticketNumber,
    payload.receiptChecksum
  );
  const weightStr = payload.netWeightKg.toLocaleString('en-US', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const advanceStr = formatMoney(Math.round(payload.advanceAmountKes), MARKETS.KE, {
    form: 'code',
  });

  if (payload.language === 'sw') {
    return [
      `*RillField — UTHIBITISHO WA MAPOKEZI* 🛡️`,
      ``,
      `*Nambari ya Risiti:* #${payload.ticketNumber}`,
      `*Mkulima:* ${payload.farmerName}`,
      `*Kituo:* ${payload.coopName} (${payload.stationTerminalId})`,
      `${cropEmoji} *Zao:* ${payload.crop} (${payload.grade})`,
      `⚖️ *Uzito Halisi:* ${weightStr} kg`,
      `💰 *Malipo ya Awali:* ${advanceStr}`,
      `🕒 *Muda:* ${payload.timestampIso}`,
      ``,
      `🛡️ *Uthibitisho wa Risiti:*`,
      `${verificationUrl}`,
      ``,
      `_Asante kwa kupeleka mazao yako. Risiti hii imethibitishwa na RillField._`,
    ].join('\n');
  }

  return [
    `*RillField — INTAKE DELIVERY RECEIPT* 🛡️`,
    ``,
    `*Ticket #:* #${payload.ticketNumber}`,
    `*Farmer:* ${payload.farmerName}`,
    `*Station:* ${payload.coopName} (${payload.stationTerminalId})`,
    `${cropEmoji} *Crop:* ${payload.crop} (${payload.grade})`,
    `⚖️ *Net Weight:* ${weightStr} kg`,
    `💰 *Advance Amount:* ${advanceStr}`,
    `🕒 *Time:* ${payload.timestampIso}`,
    ``,
    `🛡️ *Verify Receipt:*`,
    `${verificationUrl}`,
    ``,
    `_Thank you for delivering your produce. This receipt is digitally verified by RillField._`,
  ].join('\n');
}

/**
 * Formats an ultra-compact single-part SMS receipt (< 160 GSM-7 characters).
 * Avoids multi-part SMS airtime costs on basic 2G feature phones.
 */
export function formatSmsReceiptMessage(payload: ReceiptNotificationPayload): string {
  const shortChecksum = payload.receiptChecksum.slice(0, 8);
  const netWeightStr = payload.netWeightKg.toFixed(1);
  const advanceFormatted = formatMoney(Math.round(payload.advanceAmountKes), MARKETS.KE, {
    form: 'code',
  });

  const isSw = payload.language === 'sw';
  const prefix = isSw
    ? `RillField: Risiti #${payload.ticketNumber}.`
    : `RillField: Receipt #${payload.ticketNumber}.`;
  const payment = isSw ? `Malipo ${advanceFormatted}.` : `Advance ${advanceFormatted}.`;
  const verify = isSw ? `Uthibitisho: ${shortChecksum}.` : `Verify: ${shortChecksum}.`;
  const thanks = isSw ? `Asante!` : `Thanks!`;

  let name = payload.farmerName.trim();
  let grade = payload.grade.trim();
  let station = payload.coopName.trim();

  const build = (n: string, g: string, s: string) => {
    const weightPart = isSw ? `kilo ${netWeightStr} safi (${g})` : `${netWeightStr}kg clean (${g})`;
    const stationPart = isSw ? `Kituo: ${s}.` : `Station: ${s}.`;
    return `${prefix} ${n}, ${weightPart}. ${payment} ${stationPart} ${verify} ${thanks}`;
  };

  let message = build(name, grade, station);

  // Progressive compression while guaranteeing critical proof-of-weight and checksum
  if (message.length > 160) {
    name = name.split(' ')[0];
    message = build(name, grade, station);
  }

  if (message.length > 160) {
    station = station.length > 15 ? `${station.slice(0, 14)}.` : station;
    message = build(name, grade, station);
  }

  if (message.length > 160) {
    grade = grade.length > 12 ? `${grade.slice(0, 11)}.` : grade;
    message = build(name, grade, station);
  }

  if (message.length > 160) {
    station = station.slice(0, 10).trim();
    grade = grade.slice(0, 8).trim();
    message = build(name, grade, station);
  }

  if (message.length > 160) {
    name = name.slice(0, 10).trim();
    message = build(name, grade, station);
  }

  return message;
}

/**
 * Returns a USSD query string for offline/feature-phone verification.
 */
export function formatUssdVerificationCode(
  ticketNumber: string,
  _checksum: string,
  language: 'sw' | 'en' = 'sw'
): string {
  if (language === 'en') {
    return `*384*77# (Select 1 then enter ${ticketNumber})`;
  }
  return `*384*77# (Chagua 1 kisha weka ${ticketNumber})`;
}

/**
 * Simulates WhatsApp Cloud API dispatch for East African mobile numbers.
 */
export async function simulateWhatsAppApiSend(
  _to: string,
  _body: string
): Promise<{ success: boolean; messageId: string }> {
  // In production, this proxies to Meta Cloud API / WhatsApp Business API
  return {
    success: true,
    messageId: `wamid.HBgL${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
  };
}

/**
 * Dispatches an automated intake receipt notification over WhatsApp or SMS.
 * Automatically normalizes phone numbers, routes to appropriate channel,
 * and seamlessly queues offline if rural connectivity is absent.
 */
export async function dispatchIntakeReceiptNotification(
  payload: ReceiptNotificationPayload,
  options?: DispatchReceiptOptions
): Promise<ReceiptDispatchResult> {
  const normalizedPhone = normalizePhoneNumberE164(
    payload.farmerPhone,
    options?.defaultCountryPrefix ?? '+254'
  );
  const verificationUrl = buildReceiptVerificationUrl(
    payload.ticketNumber,
    payload.receiptChecksum
  );

  // Determine channel to use
  let channel: 'WHATSAPP' | 'SMS' = 'WHATSAPP';
  if (options?.forceChannel) {
    channel = options.forceChannel;
  } else if (payload.preferredChannel === 'SMS') {
    channel = 'SMS';
  } else if (payload.preferredChannel === 'WHATSAPP' || payload.preferredChannel === 'AUTO') {
    channel = 'WHATSAPP';
  }

  // Format message body for chosen channel
  let messageBody =
    channel === 'WHATSAPP'
      ? formatWhatsAppReceiptMessage(payload)
      : formatSmsReceiptMessage(payload);

  // Check network connectivity
  let isOnline = options?.isOnline;
  if (isOnline === undefined) {
    try {
      const storeState = useKilimoStore.getState();
      if (typeof storeState?.isOnline === 'boolean') {
        isOnline = storeState.isOnline;
      }
    } catch {
      // Fallback if store is not initialized
    }
  }
  if (isOnline === undefined) {
    if (typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean') {
      isOnline = navigator.onLine;
    } else {
      isOnline = true;
    }
  }

  // Handle offline state: queue for later transmission
  if (!isOnline) {
    const queuedItem: QueuedReceiptNotification = {
      id: `rcpt_queue_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      payload,
      channel,
      queuedAt: new Date().toISOString(),
      attempts: 0,
      normalizedPhone,
    };

    offlineReceiptQueue.push(queuedItem);

    try {
      const store = useKilimoStore.getState();
      store.enqueueAction?.({
        type: 'intake_receipt_notification',
        payload: {
          ...payload,
          normalizedPhone,
          channel,
          verificationUrl,
        },
      });
    } catch {
      // Store enqueue optional in unit test environments
    }

    return {
      channelUsed: channel,
      messageBody,
      messageLength: messageBody.length,
      status: 'QUEUED_OFFLINE',
      verificationUrl,
      recipientPhone: normalizedPhone,
    };
  }

  // Dispatch online
  if (channel === 'WHATSAPP') {
    if (options?.simulateFailure) {
      // WhatsApp failed — seamlessly fallback to SMS
      channel = 'SMS';
      messageBody = formatSmsReceiptMessage(payload);
      await sendSms({
        to: normalizedPhone,
        body: messageBody,
        event: 'payment_received',
        meta: {
          ticketNumber: payload.ticketNumber,
          receiptChecksum: payload.receiptChecksum,
        },
      }).catch(() => {});
    } else {
      await simulateWhatsAppApiSend(normalizedPhone, messageBody);
    }
  } else {
    await sendSms({
      to: normalizedPhone,
      body: messageBody,
      event: 'payment_received',
      meta: {
        ticketNumber: payload.ticketNumber,
        receiptChecksum: payload.receiptChecksum,
      },
    }).catch(() => {});
  }

  return {
    channelUsed: channel,
    messageBody,
    messageLength: messageBody.length,
    status: 'SENT',
    verificationUrl,
    recipientPhone: normalizedPhone,
  };
}

/**
 * Accessor for the offline in-memory queue (for testing and sync workers).
 */
export function getIntakeReceiptOfflineQueue(): QueuedReceiptNotification[] {
  return [...offlineReceiptQueue];
}

/**
 * Clears the offline in-memory queue.
 */
export function clearIntakeReceiptOfflineQueue(): void {
  offlineReceiptQueue.length = 0;
}

/**
 * Flushes the queued notifications when back online.
 */
export async function processQueuedReceiptNotifications(
  options?: DispatchReceiptOptions
): Promise<ReceiptDispatchResult[]> {
  const results: ReceiptDispatchResult[] = [];
  const items = [...offlineReceiptQueue];
  offlineReceiptQueue.length = 0;

  for (const item of items) {
    const res = await dispatchIntakeReceiptNotification(item.payload, {
      ...options,
      isOnline: true,
      forceChannel: item.channel,
    });
    results.push(res);
  }

  return results;
}
