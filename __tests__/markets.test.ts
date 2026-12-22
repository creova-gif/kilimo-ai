jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import {
  MARKETS,
  DEFAULT_MARKET,
  marketForCountry,
  marketForOrg,
  formatMoney,
  formatDate,
  localeTag,
  phoneNormalize,
  marketForDialCode,
  marketForDialString,
  marketForCurrency,
} from '../lib/markets';

describe('markets', () => {
  it('seeds TZ and KE from config', () => {
    expect(MARKETS.TZ.currency.code).toBe('TZS');
    expect(MARKETS.KE.currency.code).toBe('KES');
    expect(MARKETS.TZ.mobileMoney.providers).toContain('mpesa');
    expect(MARKETS.KE.mobileMoney.providers).not.toContain('tigopesa');
  });

  it('marks unconfirmed regulatory/legal fields with sentinels', () => {
    for (const m of Object.values(MARKETS)) {
      expect(m.regulatory.dataResidency).toBe('none-declared');
      expect(m.legal.entityAddress).toMatch(/^verify/);
    }
  });

  it('resolves market by country iso (case-insensitive) and falls back to TZ', () => {
    expect(marketForCountry('ke').iso).toBe('KE');
    expect(marketForCountry('UG').iso).toBe('TZ'); // unseeded → default
    expect(marketForCountry(undefined).iso).toBe('TZ');
    expect(marketForOrg({ country: 'KE' }).iso).toBe('KE');
    expect(marketForOrg(null)).toBe(DEFAULT_MARKET);
  });

  it('formats money with the market symbol and decimals', () => {
    expect(formatMoney(18240, MARKETS.TZ)).toBe('TSh 18,240');
    expect(formatMoney(4200, MARKETS.KE)).toBe('KSh 4,200');
    expect(formatMoney(-1500, MARKETS.TZ)).toBe('−TSh 1,500');
    expect(formatMoney(0)).toBe('TSh 0');
  });

  it('builds locale tags and formats dates in the market timezone', () => {
    expect(localeTag(MARKETS.TZ)).toBe('sw-TZ');
    expect(localeTag(MARKETS.TZ, 'en')).toBe('en-TZ');
    expect(localeTag(MARKETS.KE)).toBe('sw-KE');
    const formatted = formatDate('2026-06-15T21:30:00Z', MARKETS.TZ, {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    // 21:30 UTC on Jun 15 is 00:30 Jun 16 in Africa/Dar_es_Salaam (+3)
    expect(formatted).toMatch(/16/);
  });

  it('normalizes Tanzanian phone numbers to E.164', () => {
    const tz = MARKETS.TZ;
    expect(phoneNormalize('0712123456', tz)).toBe('+255712123456');
    expect(phoneNormalize('255712123456', tz)).toBe('+255712123456');
    expect(phoneNormalize('+255 712 123 456', tz)).toBe('+255712123456');
    expect(phoneNormalize('0712', tz)).toBeNull(); // too short
    expect(phoneNormalize('07121234567', tz)).toBeNull(); // too long
  });

  it('normalizes Kenyan phone numbers with the KE country code', () => {
    const ke = MARKETS.KE;
    expect(phoneNormalize('0712123456', ke)).toBe('+254712123456');
    expect(phoneNormalize('+254712123456', ke)).toBe('+254712123456');
  });

  it('formats money in ISO-code form for formal documents', () => {
    expect(formatMoney(18240, MARKETS.TZ, { form: 'code' })).toBe('TZS 18,240');
    expect(formatMoney(4200, MARKETS.KE, { form: 'code' })).toBe('KES 4,200');
    expect(formatMoney(-500, MARKETS.KE, { form: 'code' })).toBe('−KES 500');
  });

  it('resolves markets by dial code, dial string, and currency code', () => {
    expect(marketForDialCode('+254')).toBe(MARKETS.KE);
    expect(marketForDialCode('+255')).toBe(MARKETS.TZ);
    expect(marketForDialCode('+999')).toBe(MARKETS.TZ); // fallback
    expect(marketForDialString('+254 700 111 222')).toBe(MARKETS.KE);
    expect(marketForDialString('254700111222')).toBe(MARKETS.KE);
    expect(marketForDialString('0712345678')).toBeNull();
    expect(marketForCurrency('KES')).toBe(MARKETS.KE);
    expect(marketForCurrency('tzs')).toBe(MARKETS.TZ);
    expect(marketForCurrency('XXX')).toBe(MARKETS.TZ); // fallback
  });
});
