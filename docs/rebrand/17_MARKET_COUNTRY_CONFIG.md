# 17 — Market / Country Configuration Design (draft for approval)

Status: **approved — founder sign-off received 2026-12-22** (per doc 12 §5:
"global config — currencies, time zones, mobile money, regulations —
needs a design pass; nothing fabricated").

## 1. Problem

Country assumptions are currently scattered as literals: `Tanzania` in
legal copy, `Dar es Salaam` in terms, Swahili strings, mobile-money flows,
currency display. Every new market means hunting strings. The registry's
`locales`/`localizationKeys` namespace is the declared target shape.

## 2. Proposal: `config/markets/<ISO-3166>.json`

One file per market; the app resolves a `market` at org/user level and
reads everything from it — nothing country-specific hardcoded.

```json
// config/markets/tz.json (illustrative — verify every field before seeding)
{
  "iso": "TZ",
  "name": { "en": "Tanzania", "sw": "Tanzania" },
  "locales": { "default": "sw", "available": ["sw", "en"] },
  "currency": { "code": "TZS", "symbol": "TSh", "decimals": 0 },
  "timezone": "Africa/Dar_es_Salaam",
  "phone": { "countryCode": "+255", "nsnLength": 9 },
  "mobileMoney": {
    "providers": ["mpesa", "airtel_money", "tigopesa"],
    "settlementRails": "vodacom_open_api"
  },
  "units": { "mass": "kg", "area": "ha", "volume": "l" },
  "regulatory": {
    "eudrExport": true,
    "dataResidency": "none-declared",
    "kycTier": "national-id"
  }
}
```

```json
// config/markets/ke.json (illustrative)
{
  "iso": "KE",
  "currency": { "code": "KES", "symbol": "KSh", "decimals": 0 },
  "timezone": "Africa/Nairobi",
  "locales": { "default": "sw", "available": ["sw", "en"] },
  "mobileMoney": { "providers": ["mpesa", "airtel_money"] },
  "regulatory": { "eudrExport": true }
}
```

A tiny resolver (`lib/markets.ts`): `marketForUser(user) → marketConfig`,
with `formatMoney`, `formatDate`, `phoneNormalize` helpers — the only
place these rules live. UI and edge functions consume helpers, never
literals.

## 3. What moves into the config (from literals today)

| Surface today | Moves to |
|---|---|
| `Dar es Salaam` in terms/privacy legal entity block | `markets.<iso>.legal.address` (per-entity legal address, distinct from operating market) |
| `TSh`/`KSh` display formatting | `currency` block + `formatMoney` |
| Swahili-first copy order | `locales.default` |
| M-Pesa / Airtel flow branching in escrow + payout code | `mobileMoney.providers` |
| Timezone assumptions in ledger/reporting | `timezone` |
| kg/ha units | `units` |

## 4. Explicitly out of scope for the design pass

- Translations themselves (i18next scaffold already landed — this config
  feeds `locales`, it doesn't replace dictionaries).
- Regulatory research per country — fields are declared with
  `none-declared`/`verify` sentinels until counsel/research confirms; the
  codebase must not assert compliance claims from config alone.
- Pricing/tax per market — separate decision.

## 5. Sequencing

1. ~~Land the two seed files (`tz.json`, `ke.json`) + `lib/markets.ts`
   resolver with tests, fields marked `verify` where unconfirmed.~~
   **Done** — `config/markets/{tz,ke}.json`, `lib/markets.ts`
   (`marketForCountry`/`marketForOrg`/`useActiveMarket`/`formatMoney`/
   `formatDate`/`phoneNormalize`), `__tests__/markets.test.ts` (7 tests).
2. ~~Sweep literals into the helpers (money, phone, timezone) — small PRs
   by surface, same discipline as the rebrand.~~ **Done** — `lib/` money
   + phone surface (pnl.ts, saccoUnderwriter, reconciliationEngine,
   receipt SMS/WhatsApp, thermalPrinter; `sanitizeEastAfricaPhone` and
   `normalizePhoneNumberE164` now delegate to `phoneNormalize`) and the
   `app/` display surface (121 sites across 31 files → `formatMoney`/
   `formatDate`/`localeTag` + `useActiveMarket`). New resolvers:
   `marketForDialCode`, `marketForDialString`, `marketForCurrency`;
   `formatMoney` gained `form: 'code'` for formal docs. Deliberately
   deferred: pre-formatted fixture data strings (`'TSh 572,000'` —
   needs a data-shape decision like `*Sw` fields), `*Kes`/`*Tzs`
   data-model field names, and `mobileMoneyGateway`'s 5-country
   normalizer (needs UG/GH/NG market configs first).
3. Legal/entity addresses stay a manual field — entity country (legal
   home) ≠ operating market; keep separate keys.
