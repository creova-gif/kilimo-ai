# 02 — Legacy Brand Inventory (Phase 0 Evidence Audit)

Repo-wide search for `Kilimo`, `Mkulima`, `Ushirika`, `Sankofa`, `Soko`,
`Agro-ID/AgroID` and slogan text. Counts exclude `node_modules`, `.git`,
`package-lock.json`, `attached_assets`, `dist`, `*.docx`.

## Totals

| Term(s) | Files | Occurrences |
|---|---|---|
| Kilimo / kilimo / KILIMO | ~610 | ~2,735 |
| Agro-ID / AgroID / agroid | ~89 | ~854 |
| Soko / soko | ~74 | ~566 |
| Sankofa / sankofa | ~86 | ~250 |
| Mkulima / mkulima | ~57 | ~133 |
| Ushirika / ushirika | ~51 | ~123 |
| Any new working name (Rillstone, RillField…) | 0 | 0 |

`kilimo` files by area: docs 283 · app 63 · lib 59 · supabase 44 · __tests__ 41
· components 20 · website 12 · .github 11 · .agents 11 · store 9 · simulations 9
· .cursor 9 · hooks 8 · scripts 6 · constants 4 · docker 3 · shims/services 1.

## The Swahili/language caveat (drives all classification)

`kilimo`=agriculture, `soko`=market, `ushirika`=cooperative, `mkulima`=farmer are
everyday Swahili words. Examples of NON-brand occurrences that must not be
rewritten:

- `mshauri wako wa kilimo` — "your agriculture advisor" (store greeting)
- `Mkulima Mdogo` — "smallholder farmer" (persona)
- `vyama vya ushirika`, `ERP ya ushirika`, `Afisa Ushirika` — generic "cooperative"
- `Soko la kimataifa` — "international market"
- `dawa sahihi za kilimo`, `kituo cha kilimo` — "agriculture" in agronomy copy

**Rule:** only proper-noun/product-entity usage is a brand surface. Bare
lowercase words inside Swahili copy are `HISTORICAL_REFERENCE`-adjacent language
— leave untouched.

## Classification by surface

### SAFE_TO_RENAME (display strings, code symbols)

- `"Kilimo AI"` user-facing literals — ~228 non-import code occurrences across
  app/components/lib/store/hooks/constants + `app.json` `"name"`, splash/permission
  copy (`NSCameraUsageDescription` etc. are Swahili strings mentioning KILIMO AI).
- `useKilimoStore` / `KilimoState` symbols — 110 files. Internal-only; safe
  alias rename (keep file path or re-export).
- Website copy & routes `/mkulima`, `/ushirika` (product pages) — display names.
- `Sankofa AI` in UI/prompts: `app/ai-admin.tsx` (system prompt + "Sankofa
  Chatbot Customizer"), `app/crop-library.tsx`, `app/onboarding.tsx` label,
  store greeting/demo strings, `'Sankofa AI Certified'` certification label.
- README.md, KILIMO_AI_PRD.md, CHANGELOG entries (annotate, don't rewrite history).
- `brand`/`tagline` fields in `docs/brand/kilimo-tokens.json` + BRAND_KIT.md.

### REQUIRES_COMPATIBILITY_ALIAS (rename safe only with alias)

- `useKilimoStore` import name if renamed (add `export { useKilimoStore as useAppStore }`-style bridge or keep both during transition).
- Deep links / share text containing `kilimoai://` or store naming.
- Email/SMS/push templates and notification copy (`lib/sms`, `process-notifications`).
- SEO/social metadata (`website/app/layout.tsx`, README badges, SITE_BASE_PATH env).

### REQUIRES_DATABASE_MIGRATION — **do not rename in this rebrand**

- Tables: `soko_listings`, `soko_offers`, `soko_fulfillments`, `agro_ledger`,
  `agro_ledger_summary` (view), `agro_profiles`, `verification_requests`,
  `market_listings`, `knowledge_base`, `user_notifications`, `tasks`.
- Columns/indexes: `agro_id`, `agro_id_verified`, `agro_id_idx`,
  `soko_offers_{seller,listing,buyer}_idx`, `soko_listings_status_idx`,
  `soko_listings_seller_idx`, `soko_fulfillments_offer_idx`.
- `soko-` and `agro`-prefixed identifiers inside migration SQL.
- Migration-file header comments say "KILIMO AI — …" — **historical; leave as
  historical annotation or prefix-note, never rewrite applied migration content.**

### REQUIRES_EXTERNAL_SERVICE_CHANGE — **out of scope / founder-only**

- EAS: `bundleIdentifier`/`package` `com.jaymafie.kilimoai`, `owner` `jaymafie`,
  `projectId` `1ee34dcc-aa20-4f85-988c-466261953362`, `slug` `kilimo-ai`,
  `scheme` `kilimoai` — store-identity changes (new app listing, re-signing).
- Supabase project ref `vwestumjbrpwlbsewupz` + its URL.
- Edge-function names (17): mint-agro-id, verify-agro-id, submit-verification,
  rag-chat, openai-proxy, process-notifications, sms-send, pawapay-webhook,
  mobile-money-payout, beta-admin, redeem-invite, delete-account,
  copernicus-statistics, knowledge-submit, knowledge-apply, iot-ingest.
- PawaPay webhook URL path secret, Africa's Talking sender, OpenWeather,
  Sentry DSN env names; `CRON_SECRET`, `OPENAI_API_KEY`, `GEMINI_API_KEY`.
- GitHub repo `creova-gif/rillstone-labs`, `SITE_BASE_PATH=/kilimo-ai`, Pages URL.

### Stable on-device identifiers — **do not rename** (or orphans user state)

`kilimo-ai-store`, `kilimo-farm-data`, `kilimo-farm-ops`, `kilimo-farm-twin-v1`,
`kilimo-soko-store`, `kilimo-enterprise-storage`, `kilimo-ledger-storage`,
`kilimo-contracts-store`, `kilimo-wallet-admin-v`, `kilimo_session_token`,
`kilimo_phone`, `kilimo_email`, `soko_sync`, `soko-` storage prefix.

### HISTORICAL_REFERENCE (annotate, don't change)

- `docs/archive/` (335 files), `docs/strategy/KILIMO_*`, `docs/transformation/`,
  KILIMO_AI_PRD.md, KILIMO_AI_AUDIT.md, kilimo-audit.docx, CHANGELOG history,
  applied-migration comment headers, `.agents/memory/`, prior-commit messages.
- `attached_assets/kilimo-screens/` historical screenshots.

### REGULATORY_REFERENCE / legal-hold (never touch content)

- `agro_ledger` legal-hold migrations (CRE-179/CRE-83), `lib/credit/legalHold.ts`,
  `scripts/assert-credit-real-data-off.js`, `docs/security/` triage records,
  verification/KYC flows (`submit-verification`, `verification_requests`).

### REQUIRES_FOUNDER_APPROVAL

- Any change to layers 3–5 (stable app IDs, DB, infra), repo rename, domain
  claims, production deploy, merging any PR, force-push.
- The name "Rillstone" itself (conflict flagged) and every product name.

## Not-implemented surface honesty

- **CropStation (desktop):** no Electron/Tauri/native desktop code — audit
  confirms absence. Registry marks it `not_implemented`; needs its own epic.
- **Rillstone Labs:** planned; only simulations/experiments/docs exist.
- **RillMap, RillSignal, LotSpoke:** `partially_implemented` — modules exist
  but are not standalone branded products today.

## Slogans / descriptions observed

- `"Farm smarter. Grow further."` (brand kit tagline)
- "AI-native operating system for agriculture" (positioning)
- `COFOUNDER_PITCH_AND_SYSTEM_OVERVIEW.md` — corporate narrative, update in Phase 4.
