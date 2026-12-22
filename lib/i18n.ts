import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { useKilimoStore, AppLanguage } from '../store/useKilimoStore';
import swCommon from '../config/i18n/sw/common.json';
import swHome from '../config/i18n/sw/home.json';
import enCommon from '../config/i18n/en/common.json';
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

// Catalogs are bundled in-app — no remote fetch (offline-first, doc 14).
// Swahili is the source language and fallback; English is the translation.
export const I18N_NAMESPACES = [
  'common',
  'home',
  'market',
  'profile',
  'ai',
  'fields',
  'screens',
  'enterprise',
  'soko',
] as const;
export type I18nNamespace = (typeof I18N_NAMESPACES)[number];

i18n.use(initReactI18next).init({
  resources: {
    sw: {
      common: swCommon,
      home: swHome,
      market: swMarket,
      profile: swProfile,
      ai: swAi,
      fields: swFields,
      screens: swScreens,
      enterprise: swEnterprise,
      soko: swSoko,
    },
    en: {
      common: enCommon,
      home: enHome,
      market: enMarket,
      profile: enProfile,
      ai: enAi,
      fields: enFields,
      screens: enScreens,
      enterprise: enEnterprise,
      soko: enSoko,
    },
  },
  lng: useKilimoStore.getState().language,
  fallbackLng: 'sw',
  defaultNS: 'common',
  ns: [...I18N_NAMESPACES],
  returnObjects: true,
  interpolation: { escapeValue: false },
});

// The Zustand `language` field stays the single source of truth (persisted,
// drives the existing `language === 'sw'` UI); i18next follows it both ways.
useKilimoStore.subscribe((state) => {
  if (state.language !== i18n.language) {
    i18n.changeLanguage(state.language);
  }
});

/** Re-render-safe t() bound to the app's namespaces. */
export function useT(ns: I18nNamespace = 'common') {
  return useTranslation(ns);
}

export function setAppLanguage(lang: AppLanguage) {
  useKilimoStore.getState().setLanguage(lang);
}

export default i18n;
