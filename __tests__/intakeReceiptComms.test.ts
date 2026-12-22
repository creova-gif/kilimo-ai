/**
 * RillField — Automated Intake Receipt Communications Test Suite
 *
 * Verifies:
 * 1. WhatsApp message formatting with rich markers, contextual emojis (☕/🌽, ⚖️, 💰, 🛡️),
 *    tamper-evident verification URL, and Swahili/English bilingual toggles.
 * 2. Ultra-compact SMS message formatting adhering to the strict <= 160 GSM-7 character limit.
 * 3. USSD fallback code generation.
 * 4. E.164 phone number normalization for East African networks.
 * 5. Online dispatching and offline queueing behavior when disconnected.
 */

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  ReceiptNotificationPayload,
  formatWhatsAppReceiptMessage,
  formatSmsReceiptMessage,
  formatUssdVerificationCode,
  normalizePhoneNumberE164,
  getCropEmoji,
  dispatchIntakeReceiptNotification,
  getIntakeReceiptOfflineQueue,
  clearIntakeReceiptOfflineQueue,
  processQueuedReceiptNotifications,
} from '../lib/comms/intakeReceiptComms';
import { useKilimoStore } from '../store/useKilimoStore';

// Mock SMS sender to avoid live network edge calls during testing
jest.mock('../lib/sms', () => ({
  sendSms: jest.fn().mockResolvedValue({ ok: true }),
}));

describe('Intake Receipt Communications Suite', () => {
  const baseCoffeePayload: ReceiptNotificationPayload = {
    ticketNumber: 'STA-0042',
    coopName: 'Moshi Coffee Cooperative',
    farmerName: 'Juma Bakari',
    farmerPhone: '+254 712 345 678',
    crop: 'Coffee Cherry',
    grade: 'Grade 1 AA',
    netWeightKg: 110.5,
    advanceAmountKes: 12155,
    stationTerminalId: 'TERM-01',
    timestampIso: '2026-11-10T14:30:00Z',
    receiptChecksum: 'e3b0c44298fc1c149afbf4c8996fb924',
    preferredChannel: 'AUTO',
    language: 'sw',
  };

  const baseMaizePayload: ReceiptNotificationPayload = {
    ...baseCoffeePayload,
    ticketNumber: 'STA-0099',
    crop: 'Maize',
    grade: 'Grade A Dry',
    netWeightKg: 450.0,
    advanceAmountKes: 22500,
    language: 'en',
  };

  beforeEach(() => {
    clearIntakeReceiptOfflineQueue();
    useKilimoStore.setState({ isOnline: true, syncQueue: [] });
    jest.clearAllMocks();
  });

  describe('Crop Contextual Emojis', () => {
    it('returns coffee cup emoji for coffee varieties', () => {
      expect(getCropEmoji('Coffee Cherry')).toBe('☕');
      expect(getCropEmoji('Kahawa Arabica')).toBe('☕');
      expect(getCropEmoji('Wet Mill Cherry')).toBe('☕');
    });

    it('returns maize corn emoji for maize varieties', () => {
      expect(getCropEmoji('Maize')).toBe('🌽');
      expect(getCropEmoji('Mahindi Safi')).toBe('🌽');
      expect(getCropEmoji('Yellow Corn')).toBe('🌽');
    });

    it('returns tea emoji for tea crops', () => {
      expect(getCropEmoji('Green Tea')).toBe('🍵');
      expect(getCropEmoji('Chai')).toBe('🍵');
    });

    it('returns default agricultural emoji for other produce', () => {
      expect(getCropEmoji('Sorghum')).toBe('🌾');
      expect(getCropEmoji('Millet')).toBe('🌾');
    });
  });

  describe('WhatsApp Receipt Message Formatting', () => {
    it('includes all required data points, verification URL, bold markers, and emojis in Swahili', () => {
      const message = formatWhatsAppReceiptMessage(baseCoffeePayload);

      // Bold markers
      expect(message).toContain('*RillField — UTHIBITISHO WA MAPOKEZI*');
      expect(message).toContain('*Nambari ya Risiti:* #STA-0042');
      expect(message).toContain('*Mkulima:* Juma Bakari');
      expect(message).toContain('*Kituo:* Moshi Coffee Cooperative (TERM-01)');
      expect(message).toContain('*Uzito Halisi:* 110.5 kg');
      expect(message).toContain('*Malipo ya Awali:* KES 12,155');
      expect(message).toContain('*Muda:* 2026-11-10T14:30:00Z');

      // Emojis: coffee (☕), scale (⚖️), money bag (💰), shield (🛡️)
      expect(message).toContain('☕');
      expect(message).toContain('⚖️');
      expect(message).toContain('💰');
      expect(message).toContain('🛡️');

      // Tamper-evident verification link
      expect(message).toContain(
        'https://verify.kilimo.ai/t/STA-0042?h=e3b0c44298fc1c149afbf4c8996fb924'
      );

      // Swahili closing text
      expect(message).toContain('Asante kwa kupeleka mazao yako');
    });

    it('renders English text when language is set to "en" with maize emoji', () => {
      const message = formatWhatsAppReceiptMessage(baseMaizePayload);

      // English labels
      expect(message).toContain('*RillField — INTAKE DELIVERY RECEIPT*');
      expect(message).toContain('*Ticket #:* #STA-0099');
      expect(message).toContain('*Farmer:* Juma Bakari');
      expect(message).toContain('*Crop:* Maize (Grade A Dry)');
      expect(message).toContain('🌽');
      expect(message).toContain('⚖️ *Net Weight:* 450.0 kg');
      expect(message).toContain('💰 *Advance Amount:* KES 22,500');
      expect(message).toContain('🛡️ *Verify Receipt:*');
      expect(message).toContain(
        'https://verify.kilimo.ai/t/STA-0099?h=e3b0c44298fc1c149afbf4c8996fb924'
      );
      expect(message).toContain('Thank you for delivering your produce');
    });
  });

  describe('SMS Receipt Message Constraints (< 160 GSM-7 characters)', () => {
    it('formats an ultra-compact single-part SMS in Swahili under 160 characters', () => {
      const sms = formatSmsReceiptMessage(baseCoffeePayload);

      expect(sms).toContain('RillField: Risiti #STA-0042');
      expect(sms).toContain('Juma Bakari');
      expect(sms).toContain('kilo 110.5 safi (Grade 1 AA)');
      expect(sms).toContain('Malipo KES 12,155');
      expect(sms).toContain('Kituo: Moshi Coffee Cooperative');
      expect(sms).toContain('Uthibitisho: e3b0c442');
      expect(sms).toContain('Asante!');

      // Strictly single-part GSM length
      expect(sms.length).toBeLessThanOrEqual(160);
    });

    it('formats an ultra-compact single-part SMS in English under 160 characters', () => {
      const sms = formatSmsReceiptMessage(baseMaizePayload);

      expect(sms).toContain('RillField: Receipt #STA-0099');
      expect(sms).toContain('Juma Bakari');
      expect(sms).toContain('450.0kg clean (Grade A Dry)');
      expect(sms).toContain('Advance KES 22,500');
      expect(sms).toContain('Station: Moshi Coffee Cooperative');
      expect(sms).toContain('Verify: e3b0c442');
      expect(sms).toContain('Thanks!');

      // Strictly single-part GSM length
      expect(sms.length).toBeLessThanOrEqual(160);
    });

    it('strictly enforces <= 160 characters even with exceptionally long names and cooperative titles', () => {
      const longPayload: ReceiptNotificationPayload = {
        ...baseCoffeePayload,
        farmerName: 'Bartholomew Kiprotich Arap Rotich Cheruiyot',
        coopName: 'Great Rift Valley Smallholder Agricultural Cooperative Society LTD',
        grade: 'Specialty Arabica Washed Grade AA Extra Bold',
        ticketNumber: 'STA-999999-LONG',
        advanceAmountKes: 1250000,
        netWeightKg: 12543.8,
      };

      const sms = formatSmsReceiptMessage(longPayload);

      expect(sms.length).toBeLessThanOrEqual(160);
      expect(sms).toContain('RillField: Risiti #STA-999999-LONG');
      expect(sms).toContain('Uthibitisho: e3b0c442');
    });

    it('contains only standard ASCII / GSM-7 characters without UCS-2 emojis in SMS', () => {
      const sms = formatSmsReceiptMessage(baseCoffeePayload);

      // Verify no high Unicode emojis (like ☕, 💰, ⚖️) exist in the SMS body
      // GSM 7-bit character codes are within 0x00 - 0x7F
      const nonAscii = /[^\x20-\x7E\r\n]/g;
      expect(nonAscii.test(sms)).toBe(false);
    });
  });

  describe('USSD Verification Code Generation', () => {
    it('generates the default Swahili USSD query code', () => {
      const ussd = formatUssdVerificationCode('STA-0042', 'e3b0c442');
      expect(ussd).toBe('*384*77# (Chagua 1 kisha weka STA-0042)');
    });

    it('generates the English USSD query code when specified', () => {
      const ussd = formatUssdVerificationCode('STA-0042', 'e3b0c442', 'en');
      expect(ussd).toBe('*384*77# (Select 1 then enter STA-0042)');
    });
  });

  describe('Phone Number Normalization (E.164)', () => {
    it('normalizes Kenyan local mobile numbers to E.164', () => {
      expect(normalizePhoneNumberE164('0712345678', '+254')).toBe('+254712345678');
      expect(normalizePhoneNumberE164('0112345678', '+254')).toBe('+254112345678');
      expect(normalizePhoneNumberE164('254712345678')).toBe('+254712345678');
      expect(normalizePhoneNumberE164('+254 712 345 678')).toBe('+254712345678');
    });

    it('normalizes Tanzanian local mobile numbers to E.164', () => {
      expect(normalizePhoneNumberE164('0754123456', '+255')).toBe('+255754123456');
      expect(normalizePhoneNumberE164('255754123456')).toBe('+255754123456');
    });
  });

  describe('Notification Dispatcher & Offline Queueing', () => {
    it('dispatches to WhatsApp when online with AUTO or WHATSAPP preferred channel', async () => {
      const result = await dispatchIntakeReceiptNotification(baseCoffeePayload, {
        isOnline: true,
      });

      expect(result.status).toBe('SENT');
      expect(result.channelUsed).toBe('WHATSAPP');
      expect(result.messageBody).toContain('*RillField — UTHIBITISHO WA MAPOKEZI*');
      expect(result.messageLength).toBe(result.messageBody.length);
      expect(result.verificationUrl).toBe(
        'https://verify.kilimo.ai/t/STA-0042?h=e3b0c44298fc1c149afbf4c8996fb924'
      );
    });

    it('dispatches via SMS when channel is explicitly preferred as SMS', async () => {
      const smsPayload: ReceiptNotificationPayload = {
        ...baseCoffeePayload,
        preferredChannel: 'SMS',
      };

      const result = await dispatchIntakeReceiptNotification(smsPayload, {
        isOnline: true,
      });

      expect(result.status).toBe('SENT');
      expect(result.channelUsed).toBe('SMS');
      expect(result.messageBody).toContain('RillField: Risiti #STA-0042');
      expect(result.messageLength).toBeLessThanOrEqual(160);
    });

    it('falls back seamlessly to SMS if WhatsApp dispatch encounters a delivery failure', async () => {
      const result = await dispatchIntakeReceiptNotification(baseCoffeePayload, {
        isOnline: true,
        simulateFailure: true,
      });

      expect(result.status).toBe('SENT');
      expect(result.channelUsed).toBe('SMS');
      expect(result.messageBody).toContain('RillField: Risiti #STA-0042');
      expect(result.messageLength).toBeLessThanOrEqual(160);
    });

    it('queues notification offline when device is disconnected', async () => {
      const result = await dispatchIntakeReceiptNotification(baseCoffeePayload, {
        isOnline: false,
      });

      expect(result.status).toBe('QUEUED_OFFLINE');
      expect(result.channelUsed).toBe('WHATSAPP');
      expect(result.verificationUrl).toContain('https://verify.kilimo.ai/t/STA-0042');

      // Verify in-memory queue inspection
      const queued = getIntakeReceiptOfflineQueue();
      expect(queued.length).toBe(1);
      expect(queued[0].payload.ticketNumber).toBe('STA-0042');
      expect(queued[0].normalizedPhone).toBe('+254712345678');

      // Verify persistence into global store sync queue
      const storeQueue = useKilimoStore.getState().syncQueue;
      const receiptSyncItem = storeQueue.find((i) => i.type === 'intake_receipt_notification');
      expect(receiptSyncItem).toBeDefined();
      expect(receiptSyncItem?.payload.ticketNumber).toBe('STA-0042');
    });

    it('flushes queued notifications when reconnecting online', async () => {
      // 1. Queue two items offline
      await dispatchIntakeReceiptNotification(baseCoffeePayload, { isOnline: false });
      await dispatchIntakeReceiptNotification(baseMaizePayload, { isOnline: false });

      expect(getIntakeReceiptOfflineQueue().length).toBe(2);

      // 2. Process queue back online
      const flushedResults = await processQueuedReceiptNotifications({ isOnline: true });

      expect(flushedResults.length).toBe(2);
      expect(flushedResults[0].status).toBe('SENT');
      expect(flushedResults[1].status).toBe('SENT');
      expect(getIntakeReceiptOfflineQueue().length).toBe(0);
    });
  });
});
