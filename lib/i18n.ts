import i18n from 'i18next';
import { initReactI18next, useTranslation } from 'react-i18next';
import { useKilimoStore, AppLanguage } from '../store/useKilimoStore';
import swCommon from '../config/i18n/sw/common.json';
import swHome from '../config/i18n/sw/home.json';
import enCommon from '../config/i18n/en/common.json';
import enHome from '../config/i18n/en/home.json';

// Catalogs are bundled in-app — no remote fetch (offline-first, doc 14).
// Swahili is the source language and fallback; English is the translation.
export const I18N_NAMESPACES = ['common', 'home'] as const;
export type I18nNamespace = (typeof I18N_NAMESPACES)[number];

i18n.use(initReactI18next).init({
  resources: {
    sw: { common: swCommon, home: swHome },
    en: { common: enCommon, home: enHome },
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
