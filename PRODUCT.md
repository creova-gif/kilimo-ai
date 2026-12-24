# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

Both ends of the B2B2F chain, confirmed equal priority:

- **Farmers** — from smallholders to commercial growers. Primary surface is the mobile app (RillField): scan, market listings, income ledger (Agro Ledger), Swahili-aware AI assistant, Agro ID attestation.
- **Commercial / enterprise / institutional buyers** — primary surface is the ERP-style web app (FarmMantle): intake, contracts, deliveries, enterprise lots, reconciliation, member management. Includes ERP resources for that segment.

## Product Purpose

An operating system for agriculture in East Africa: one system spanning farmer-facing tools, enterprise operations, and AI advisory. Success means a farmer's farm record, transaction history, and verification status travel with them, and enterprises can run real intake/contract workflows on the same data layer.

## Positioning

All three mechanisms are intended to hold simultaneously (confirmed by user):

1. **Full-stack farm OS** — one system spans farmer app → enterprise intake → AI advisor.
2. **Trust via provenance** — independently verifiable farm/transaction records (Agro ID, demo/sample data labeling, reconciliation).
3. **AI advisory moat** — grounded, bilingual (EN/SW) advisory rather than generic chatbot.

## Operating Context

- Low-bandwidth, intermittent-connectivity environments; offline sync is a first-class requirement (`lib/offline.ts`, sync queues).
- Bilingual: Swahili is the fallback locale; all user-facing strings exist in EN and SW.
- Enterprises run intake/contract workflows with real documents (deliveries, lots, reconciliation, IoT telemetry where devices exist).
- Product has an explicit anti-fabrication standard: simulated/demo data must be labeled; enforced in code review and CI.

## Capabilities and Constraints

- Expo/React Native mobile app + Next.js marketing site + web-exported app surfaces.
- Supabase backend (Postgres, Auth, Edge Functions, pgvector RAG knowledge base), 31+ migrations.
- Real RLS on all tables; edge functions include deliberately public verification endpoints.
- Hard constraint: no fabricated data presented as real — demo/sample content must carry MFANO/DEMO labeling; no fake device telemetry, checksums, or AI confidence.
- No registered product domain yet — `rillstonelabs.com` is unregistered (see `docs/rebrand/12_OUTSTANDING_DECISIONS.md`); website contact emails currently use that placeholder domain.

## Brand Commitments

- DESIGN.md ("CREOVA Luxury Agritech System") remains the incumbent design system of record: primary `#2E6B3C` verdant-500, shadow `#0D2417` verdant-900, Instrument Serif display + Inter/IBM Plex Mono per Rillstone tokens (`config/branding/rillstone-labs-tokens.json`).
- FurrowMark is the canonical logo mark (Paper brand kit, `paper:components/Ca1`); Rillstone Labs is the public brand; "CREOVA" names the design system, not necessarily the product mark.
- No hex/rgba literals outside `constants/` — enforced by ESLint `no-restricted-syntax`.

## Evidence on Hand

- `docs/strategy/PRODUCT_EXPERIENCE_AUDIT.md` — remediation audit with verified findings.
- Paper brand kit file (`01M7WK7WPJ9557Q2NYB3XXEJBZ`): FurrowMark, Button/Badge/Input components, 10-slide investor pitch deck.
- `docs/rebrand/` — outstanding brand decisions including unregistered domain.
- ~850 Jest tests, `control-kilimo` verification harness, Expo web export as CI gate.

## Product Principles

1. **Never fabricate.** Demo data is labeled; unconfigured services degrade honestly.
2. **Offline-first for farmers.** Intermittent connectivity is the norm, not the exception.
3. **One data layer, many surfaces.** Farmer app and enterprise web app share truth; nothing is siloed.
4. **Bilingual by default.** Swahili parity is required, not a translation afterthought.
5. **Trust is the product.** Provenance and verification are the wedge enterprises and farmers both need.

## Accessibility & Inclusion

- Target users include low-literacy, low-bandwidth contexts; bilingual EN/SW support is required.
- No formal WCAG certification claimed; accessibility work is scoped per-surface.
