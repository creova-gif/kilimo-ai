jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

import i18n, { setAppLanguage } from '../lib/i18n';
import { useKilimoStore } from '../store/useKilimoStore';
import swCommon from '../config/i18n/sw/common.json';
import enCommon from '../config/i18n/en/common.json';
import swHome from '../config/i18n/sw/home.json';
import enHome from '../config/i18n/en/home.json';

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
    expect(i18n.t('home:trackRecords.completedCount', { done: 2, total: 4 })).toBe(
      '2/4 completed'
    );
  });

  it('falls back to Swahili (source language) for missing keys', () => {
    setAppLanguage('en');
    // A key present only in sw should resolve to the sw string, not the key.
    (i18n.getResourceBundle('sw', 'home') as any).__testOnly = 'Jaribio';
    expect(i18n.t('home:__testOnly')).toBe('Jaribio');
    delete (i18n.getResourceBundle('sw', 'home') as any).__testOnly;
  });

  it('keeps sw/en catalogs in key parity per namespace', () => {
    for (const [sw, en] of [
      [swCommon, enCommon],
      [swHome, enHome],
    ]) {
      expect(leafKeys(sw).sort()).toEqual(leafKeys(en).sort());
    }
  });
});
