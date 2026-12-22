jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import i18n, { setAppLanguage } from '../lib/i18n';
import { useKilimoStore } from '../store/useKilimoStore';
import swCommon from '../config/i18n/sw/common.json';
import enCommon from '../config/i18n/en/common.json';
import swHome from '../config/i18n/sw/home.json';
import enHome from '../config/i18n/en/home.json';
import swMarket from '../config/i18n/sw/market.json';
import enMarket from '../config/i18n/en/market.json';
import swProfile from '../config/i18n/sw/profile.json';
import enProfile from '../config/i18n/en/profile.json';
import swAi from '../config/i18n/sw/ai.json';
import enAi from '../config/i18n/en/ai.json';
import swFields from '../config/i18n/sw/fields.json';
import enFields from '../config/i18n/en/fields.json';
import swScreens from '../config/i18n/sw/screens.json';
import enScreens from '../config/i18n/en/screens.json';
import swEnterprise from '../config/i18n/sw/enterprise.json';
import enEnterprise from '../config/i18n/en/enterprise.json';
import swSoko from '../config/i18n/sw/soko.json';
import enSoko from '../config/i18n/en/soko.json';

const fs = require('fs');
const path = require('path');

const SW_CATALOGS: Record<string, any> = {
  common: swCommon,
  home: swHome,
  market: swMarket,
  profile: swProfile,
  ai: swAi,
  fields: swFields,
  screens: swScreens,
  enterprise: swEnterprise,
  soko: swSoko,
};
const EN_CATALOGS: Record<string, any> = {
  common: enCommon,
  home: enHome,
  market: enMarket,
  profile: enProfile,
  ai: enAi,
  fields: enFields,
  screens: enScreens,
  enterprise: enEnterprise,
  soko: enSoko,
};

function walkTsx(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walkTsx(p, out);
    else if (/\.tsx$/.test(entry.name)) out.push(p);
  }
  return out;
}

function hasKey(catalog: any, dotted: string): boolean {
  return dotted.split('.').reduce((o, k) => o?.[k], catalog) !== undefined;
}

function leafKeys(obj: any, prefix = ''): string[] {
  return Object.entries(obj).flatMap(([k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    return v && typeof v === 'object' ? leafKeys(v, key) : [key];
  });
}

describe('i18n', () => {
  beforeEach(() => setAppLanguage('sw'));

  it('initialises from the store language', () => {
    expect(i18n.language).toBe(useKilimoStore.getState().language);
  });

  it('follows store language changes', () => {
    setAppLanguage('en');
    expect(i18n.language).toBe('en');
    setAppLanguage('sw');
    expect(i18n.language).toBe('sw');
  });

  it('resolves interpolated strings in both locales', () => {
    expect(i18n.t('home:trackRecords.completedCount', { done: 2, total: 4 })).toBe(
      '2/4 zimekamilika'
    );
    setAppLanguage('en');
    expect(i18n.t('home:trackRecords.completedCount', { done: 2, total: 4 })).toBe('2/4 completed');
  });

  it('falls back to Swahili (source language) for missing keys', () => {
    setAppLanguage('en');
    // A key present only in sw should resolve to the sw string, not the key.
    (i18n.getResourceBundle('sw', 'home') as any).__testOnly = 'Jaribio';
    expect(i18n.t('home:__testOnly')).toBe('Jaribio');
    delete (i18n.getResourceBundle('sw', 'home') as any).__testOnly;
  });

  it('keeps sw/en catalogs in key parity across every namespace', () => {
    for (const ns of Object.keys(SW_CATALOGS)) {
      expect({ ns, keys: leafKeys(SW_CATALOGS[ns]).sort() }).toEqual({
        ns,
        keys: leafKeys(EN_CATALOGS[ns]).sort(),
      });
    }
  });

  it('resolves every t() call in every app screen in both locales', () => {
    const appDir = path.join(__dirname, '..', 'app');
    const missing: string[] = [];

    for (const file of walkTsx(appDir)) {
      const src = fs.readFileSync(file, 'utf8');
      const rel = path.relative(appDir, file);

      // Namespaces a bare t('key') may resolve against in this file:
      // every useT('ns') / getFixedT(lng, 'ns') declared here, plus 'common'
      // when useT() is called with no argument.
      const nss = new Set<string>();
      for (const m of src.matchAll(/useT\(\s*(?:['"]([^'"]+)['"])?\s*\)/g)) {
        nss.add(m[1] ?? 'common');
      }
      for (const m of src.matchAll(/getFixedT\([^,]+,\s*['"]([^'"]+)['"]/g)) {
        nss.add(m[1]);
      }

      for (const m of src.matchAll(/\bt\(\s*['"]([^'"]+)['"]/g)) {
        const raw = m[1];
        if (raw.includes(':')) {
          const [ns, ...rest] = raw.split(':');
          const key = rest.join(':');
          if (!hasKey(SW_CATALOGS[ns], key) || !hasKey(EN_CATALOGS[ns], key)) {
            missing.push(`${rel}: ${raw}`);
          }
        } else if (![...nss].some((ns) => hasKey(SW_CATALOGS[ns], raw))) {
          missing.push(`${rel}: ${raw} (namespaces in file: ${[...nss].join(', ') || 'none'})`);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
