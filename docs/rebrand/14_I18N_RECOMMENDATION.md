# 14 — i18n Framework Recommendation

> Status: **approved + scaffolded** (Option A implemented).
> Prepared from a code audit on `feat/rebrand-website-docs`.

## Current state (audited)

- **253 inline Swahili strings** across `app/`, `components/`, `lib/` —
  hardcoded alongside English, no extraction layer.
- No `lib/i18n`, no `useTranslation`, no locale store; `locale` mentions in
  ~10 files are unrelated (store locales, device settings).
- No i18n dependency in `package.json` today.
- Swahili words `kilimo`/`soko`/`mkulima` are also **brand/product names**
  (RillField legacy names, CropStall surface) — extraction must distinguish
  language from brand (see doc 02 + `legacy-aliases.json`).
- `brand-registry.json` already declares `localizationKeys` for corporate +
  product names, anticipating a key-based system.

## Decision needed

Which i18n framework owns strings for RillField (RN/Expo) and FarmMantle
(RN-web surfaces) — and whether the marketing site (Next.js) shares the
same system or keeps its own.

## Options

| Option | Fit | Cost |
|---|---|---|
| **A — i18next + react-i18next + expo-localization** | Industry default. JSON resources per locale, namespacing, plural/context rules, `sw` plural forms supported. Works in Expo + web build unchanged. | ~3 days to scaffold; per-screen adoption incremental |
| **B — LinguiJS** | Compile-time catalogs, ICU messages, smallest runtime. | Heavier tooling; overkill for 2 locales |
| **C — Custom Zustand string maps** (house style already Zustand) | Zero deps, trivially offline-safe — but reinvents pluralization, interpolation, fallback logic | Cheap now, debt later |
| **D — Do nothing; ship Swahili-only strings** | Reality today: strings are already Swahili-first in farmer surfaces | English-speaking users get no path; marketing claims "bilingual" it can't honor |

## Recommendation: A (i18next)

- Expo guide is mature; `i18n.changeLanguage` maps cleanly onto the existing
  `themePreference`-style user setting in `useKilimoStore`.
- ICU MessageFormat covers Swahili plural + gender-free grammar without hacks.
- Namespaces split by product surface (`rillfield`, `soko`, `enterprise`,
  `agroid`) so the migration is per-route, not flag-day.
- Website can reuse `react-i18next` (Next.js app router) or `next-intl` —
  share the same JSON catalogs via `config/i18n/` so Swahili copy is
  authored once.

## Constraints the implementation must honor

1. **Anti-fabrication:** status words (`INASUBIRI`, `IMESAWASI`, `MFANO`)
   are trust vocabulary — translations get reviewed like code, not crowdsourced.
2. **Brand words are not translatable:** `kilimo`/`soko`/`mkulima` in brand
   context stay literal; extraction keys must be added by hand per screen,
   never by find/replace (doc 02 warning).
3. **Offline-first:** all catalogs bundled in-app; no remote string fetch.
4. **RTL is out of scope** — Swahili/English both LTR.
5. Strings in `lib/` (non-UI domain modules) stay English; user-facing copy
   lives in `app/`/`components/` — don't translate domain vocabulary.

## Proposed rollout

1. ~~Scaffold `config/i18n/` catalogs + `i18n.ts` init + `useT()` wrapper.~~ **Done** — `lib/i18n.ts` (i18next + bundled catalogs, follows `useKilimoStore.language` via subscription; `setAppLanguage()` is the single entry point), `config/i18n/{sw,en}/{common,home}.json`, init imported in `app/_layout.tsx`.
2. ~~Pilot one screen (`app/(tabs)/index.tsx` home — highest Swahili density).~~ **Done** — `_TrackRecords` component migrated to `t()` incl. the record data itself via `returnObjects`.
3. Harvest strings screen-by-screen; keep Swahili as source strings,
   English as the translation (Swahili is primary per brand brief).
   **Home screen complete** — all ~120 literal `language === 'sw'` pairs in
   `app/(tabs)/index.tsx` now resolve through `t()` (cropValue, organizer,
   growth, weather, crops.*, rag.*, insight.*, persona.* + flat keys).
   Intentionally left: `sw-TZ`/`en-TZ` locale tags and `titleSw`/`nameSw`
   domain-data fields (a data-model decision, not UI chrome). Remaining
   screens: `app/soko/*`, `app/enterprise/*`, and the ~40 single-ternary
   routes.
   **Tab screens complete** — `market` (126 literals + 4 hand-migrated
   templates incl. `getFixedT` for the language-toggle alert), `profile`
   (41 + delete-account alert), `ai` (40, `language` prop removed from
   ChatMessage/ExcelPreviewCard), `fields` (14).
   **All routes complete** — every `app/` route harvested via codemod +
   hand-converted interpolations. ~930 total keys across 9 namespaces:
   `common, home, market, profile, ai, fields, screens` (30 standalone
   routes), `enterprise` (6 ERP files), `soko` (4 marketplace files).
   Cataloged strings rebranded to Rillstone names alongside.
4. `verification`: Jest snapshot per screen in both locales.
   **Done** — `__tests__/i18n.test.ts` covers store sync, interpolation,
   `sw` fallback, sw/en key parity across all 9 namespaces, and a static
   audit asserting every literal `t()` call in every `app/` screen resolves
   in both catalogs (catches missing translations where they're used).

## Open questions for founder

- [ ] Confirm Swahili as *source* language for catalogs (recommended — it
  matches the user base and the brand).
- [ ] English toggle default: device locale vs explicit setting in Profile.
- [ ] Whether website adopts same catalogs (recommended) or `next-intl`.
- [ ] Translator/reviewer resource for `sw` strings — quality bar is the
  anti-fabrication standard, MT-only is a risk.
