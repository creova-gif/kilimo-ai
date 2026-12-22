import tz from '../config/markets/tz.json';
import ke from '../config/markets/ke.json';
import { useEnterpriseStore } from '../store/useEnterpriseStore';

// One file per market; the app resolves a market at org/user level and
// reads everything from it — nothing country-specific hardcoded (doc 17).
// Fields marked `verify`/`none-declared` are unconfirmed sentinels, not
// compliance claims.
export interface MarketConfig {
  iso: string;
  name: { en: string; sw: string };
  locales: { default: 'sw' | 'en'; available: ('sw' | 'en')[] };
  currency: { code: string; symbol: string; decimals: number };
  timezone: string;
  phone: { countryCode: string; nsnLength: number };
  mobileMoney: { providers: string[]; settlementRails: string };
  units: { mass: string; area: string; volume: string };
  regulatory: { eudrExport: boolean; dataResidency: string; kycTier: string };
  legal: { entityAddress: string };
}

export const MARKETS: Record<string, MarketConfig> = {
  TZ: tz as MarketConfig,
  KE: ke as MarketConfig,
};

/** Farmer app is Tanzania-first; org-less contexts resolve here. */
export const DEFAULT_MARKET: MarketConfig = MARKETS.TZ;

export function marketForCountry(iso?: string | null): MarketConfig {
  return MARKETS[(iso ?? '').toUpperCase()] ?? DEFAULT_MARKET;
}

export function marketForOrg(org?: { country?: string } | null): MarketConfig {
  return marketForCountry(org?.country);
}

/** Active-enterprise-org market, falling back to the farmer default. */
export function useActiveMarket(): MarketConfig {
  const orgs = useEnterpriseStore((s) => s.organizations);
  const activeOrgId = useEnterpriseStore((s) => s.activeOrgId);
  return marketForOrg(orgs.find((o) => o.id === activeOrgId));
}

/** BCP-47 tag for date/number formatting in this market. */
export function localeTag(market: MarketConfig, lang?: 'sw' | 'en'): string {
  const lng = lang ?? market.locales.default;
  return `${lng}-${market.iso}`;
}

/** `formatMoney(18240, TZ)` → `TSh 18,240`; `formatMoney(4200, KE)` → `KSh 4,200`. */
export function formatMoney(amount: number, market: MarketConfig = DEFAULT_MARKET): string {
  const grouped = Math.abs(amount).toLocaleString('en-US', {
    minimumFractionDigits: market.currency.decimals,
    maximumFractionDigits: market.currency.decimals,
  });
  return `${amount < 0 ? '−' : ''}${market.currency.symbol} ${grouped}`;
}

export function formatDate(
  date: Date | string | number,
  market: MarketConfig = DEFAULT_MARKET,
  options: Intl.DateTimeFormatOptions = {},
  lang?: 'sw' | 'en'
): string {
  return new Date(date).toLocaleDateString(localeTag(market, lang), {
    timeZone: market.timezone,
    ...options,
  });
}

/**
 * Normalize a raw dial string to E.164 for the market's country code, or
 * null when the national number can't be salvaged. Handles `0712…`,
 * `255712…`, `+255 712 …`, and already-E.164 inputs.
 */
export function phoneNormalize(raw: string, market: MarketConfig = DEFAULT_MARKET): string | null {
  const digits = raw.replace(/[^\d+]/g, '');
  const d = digits.replace(/^\+/, '').replace(/\D/g, '');
  const cc = market.phone.countryCode.replace('+', '');
  let nsn = d;
  if (d.startsWith(cc)) nsn = d.slice(cc.length);
  else if (d.startsWith('0')) nsn = d.slice(1);
  if (nsn.length !== market.phone.nsnLength) return null;
  return `${market.phone.countryCode}${nsn}`;
}
