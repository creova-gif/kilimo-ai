# Kilimo AI — Brand Identity Kit

**Version:** 1.0 (draft for review)
**Tagline:** *Farm smarter. Grow further.*
**Status:** Proposed — pending stakeholder sign-off. Paper MCP was rate-limited at authoring time; visual mockups to follow in Paper once quota resets.

---

## 1. Brand Strategy

### Positioning

Kilimo AI is the **AI-native operating system for agriculture** — one brand spanning the farmer app (Mkulima), the cooperative ERP (Ushirika), the Soko marketplace, and the data/credit layer (Agro ID + credit score). Unlike agri-fintech point solutions (Apollo-style credit, input marketplaces) or generic farm ERPs, Kilimo connects **field → cooperative → buyer → lender** on shared, verifiable data.

### Mission

Give every farmer — regardless of connectivity or literacy — an intelligent partner that turns their harvest into durable income, and give the organizations around them the operating system to make that possible.

### Vision

A world where a smallholder's first credit application is as data-rich as a corporate borrower's, because their harvest, deliveries, and identity are already verified on-chain-of-custody-grade records.

### Values

| Value | What it means in product |
|---|---|
| **Honest by default** | Demo data is labeled demo. No fabricated ratings, payouts, or "live" claims. (This is already a codebase invariant — the brand must match it.) |
| **Farmer-first, not farmer-only** | Optimized for low-end devices, offline, Swahili-first — but credible enough for co-op managers, exporters, and lenders. |
| **Data as dignity** | A farmer's records belong to them; Agro ID and credit score exist to unlock opportunity, not extract it. |
| **Grounded intelligence** | AI advice is explainable and agronomy-grounded (Sankofa RAG), never a black box. |

### Brand promise

> *"Your harvest, verified. Your future, financed."*

Secondary promise for enterprise: *"Run your co-op like a company. Serve your members like family."*

### Personality

**Innovative & smart** (selected), tempered by the category's need for trust:

- **Smart** — data-literate, precise, quietly confident. Numbers and evidence over adjectives.
- **Grounded** — agricultural roots; warm earth tones, not sterile SaaS blue.
- **Approachable** — a knowledgeable neighbor, not a consultant. Short sentences. Swahili-ready.
- **Premium but accessible** — the "CREOVA luxury agritech" design language already in `DESIGN.md`, never cold or exclusive.

**Personality spectrum:** innovative ↔ trustworthy · smart ↔ warm · premium ↔ accessible

### Competitive frame (broad agtech landscape)

| Competitor type | Their weakness | Kilimo's answer |
|---|---|---|
| Agri-fintech (credit-only) | Single-transaction relationship | Full farm operating record → better underwriting |
| Farm management apps | No cooperative/enterprise layer | Ushirika ERP + member registry in one system |
| Commodity marketplaces | No identity/verification | Agro ID + EUDR-grade lot provenance |
| Generic ERP | Ignores field reality | Offline-first, Swahili, low-bandwidth by design |

---

## 2. Brand Identity Kit

### 2.1 Logo concepts

Three directions. All assume a **symbol + wordmark** system; "Kilimo AI" set in Inter 700/800, "AI" optionally in brand green or a lighter weight for hierarchy.

| # | Concept | Description | Rationale | Verdict |
|---|---|---|---|---|
| **A** | **The Sprout Node** ⭐ | A two-leaf sprout whose stem resolves into a data node/point — leaf on top, connected nodes below. Geometric, single-color capable. | Literally merges "growth" and "AI/data." Works at 16px favicon size (sprout silhouette survives). Distinctive vs. every leaf-in-circle agri logo. | **Recommended** — best balance of meaning, scalability, ownability. |
| B | The Furrow | Three ascending parallel rows (field furrows) that double as a rising bar chart. | Strong "data-driven agriculture" story; very ownable. | Strong #2 — slightly more abstract, weaker at small sizes. |
| C | The Seed & Signal | A seed/ellipse with two signal arcs (like a broadcast/WiFi motif). | Emphasizes connectivity/offline-sync story. | Risk: reads "IoT connectivity," narrower than the brand. |

**Wordmark rules:**
- Primary lockup: symbol left, "Kilimo" in Inter ExtraBold, "AI" in brand green at same weight (or "Kilimo" black + "AI" green).
- Product suffixes sit smaller: *Kilimo AI — Mkulima*, *Kilimo AI — Ushirika*, *Soko by Kilimo AI*.
- Never set "AI" in a serif or script; never break "Kilimo AI" across lines.

**Usage rules:**
- **Clear space:** ≥ the height of the "K" stem on all sides.
- **Minimum size:** symbol 16px digital / 8mm print; full lockup 96px digital.
- **Misuse:** no stretching, no rotation, no recoloring outside approved palette, no placing on busy photography without the approved scrim, no adding taglines inside the mark, no "AI" recolored to gradients.

### 2.2 Color palette

Built on the existing CREOVA forest-green system in `constants/Theme.ts` + `DESIGN.md` — the audit shows it's already coherent and tokenized; the kit formalizes it and adds the missing semantic/UI layer.

**Core palette**

| Token | Name | HEX | RGB | Usage |
|---|---|---|---|---|
| `brand.primary` | Forest | `#2E6F40` | 46,111,64 | Primary actions, brand moments |
| `brand.primaryBright` | Sprout | `#3A8D52` | 58,141,82 | Dark-mode primary, links on dark |
| `brand.primaryDim` | Canopy | `#256035` | 37,96,53 | Pressed/hover states |
| `brand.shadow` | Deep Root | `#0A3D18` | 10,61,24 | Dark surfaces, shadow color |
| `brand.accent` | Harvest Gold | `#D9A441` | 217,164,65 | Premium highlights, awards, EUDR/verified marks — **use sparingly** |
| `brand.accentCool` | Sky/WATER | `#2E8C9E` | 46,140,158 | Water/irrigation features, info-adjacent accents |

**Neutrals** (existing, formalized)

| Token | Light | Dark | Notes |
|---|---|---|---|
| `bg` | `#F8FAF8` | `#080A08` | Warm off-white / matte near-black |
| `card` | `#FFFFFF` | `#121812` | Cards slightly lifted from bg |
| `text` | `#0F1F0F` | `#FCFCFA` | Near-black green-tinted / ivory |
| `textMuted` | `#4B5563` | `#9CA3AF` | Slate 600/400 — AA verified in code comments |
| `border` | `#D8EDD8` | `rgba(58,141,82,0.14)` | Green-tinted hairlines |

**Semantic colors**

| Token | HEX | Contrast on white | Contrast on `#080A08` | Usage |
|---|---|---|---|---|
| `success` | `#16A34A` | 3.3:1 (large/UI only) | ~5.0:1 | Synced, delivered, verified |
| `successText` | `#15803D` | 5.0:1 ✅ | — | Success *text* (AA) |
| `warning` | `#D97706` | 3.5:1 | ~4.6:1 | Pending, offline-queue, demo labels |
| `warningText` | `#B45309` | 5.0:1 ✅ | — | Warning text (AA) |
| `error` | `#DC2626` | 4.8:1 ✅ | ~4.0:1 | Errors, destructive actions |
| `info` | `#2563EB` | 5.2:1 ✅ | ~4.5:1 | Neutral information |
| `demo` | `#B45309` (amber) | — | — | **Required** marker for sample/simulated data — see honesty invariant |

> **WCAG note:** current `success #22c55e` fails AA for normal text on white (2.3:1). The kit splits each semantic color into a *UI* shade (icons, fills, large text ≥18px/14px-bold) and a *Text* shade (body-size text). Update `Theme.ts` accordingly.

### 2.3 Typography

Code reality (1,739 `fontFamily` usages audited): **Inter** carries the UI (weights 400–900), **Instrument Serif** is used for display headlines (~224 usages), **Instrument Sans** appears incidentally (~31 usages — consolidate or drop).

| Role | Font | Weights | Sizes (px) | Line height | Fallback |
|---|---|---|---|---|---|
| Display / headlines | **Instrument Serif** | 400 only | 28 / 34 / 40 / 48 | 1.15–1.25 | Georgia, 'Times New Roman', serif |
| UI / body | **Inter** | 400, 500, 600, 700, 800 | 12 / 14 / 16 / 18 / 20 | 1.4–1.5 | system-ui, -apple-system, 'Segoe UI', sans-serif |
| Data / numerals | **Inter** (tabular) | 600, 700 | 13–32 | 1.2 | `font-variant-numeric: tabular-nums` — critical for weight/price columns |
| Code / IDs | **Inter** or SF Mono | 500 | 12–13 | 1.4 | monospace |

**Hierarchy scale (mobile):**

| Token | Size | Weight | Use |
|---|---|---|---|
| `display` | 34 | Serif 400 | Hero, onboarding |
| `h1` | 28 | Serif 400 | Screen titles |
| `h2` | 22 | Inter 700 | Section headers |
| `h3` | 18 | Inter 600 | Card titles |
| `body` | 15–16 | Inter 400 | Body copy |
| `caption` | 12–13 | Inter 500 | Meta, timestamps |
| `label` | 11–12 | Inter 600, uppercase, +4% tracking | Badges, demo markers |

**Known inconsistency to fix:** `DESIGN.md` claims Inter for display; code uses Instrument Serif. **Decision needed:** keep Serif display (warmer, more premium, already dominant in code) and update `DESIGN.md` — recommended.

### 2.4 Iconography & illustration

- **Icon set:** Lucide (already the codebase standard — `lucide-react-native`). Rules: 1.5–2px stroke, rounded caps, 24px grid; never mix with Material/FontAwesome.
- **Feature illustrations:** flat, geometric, two-tone (forest + cream), consistent 4px corner radius; people shown working *with* the app, not posing with tablets.
- **Empty states:** one illustration per domain (farm, market, ledger, ERP), always paired with a real action — never decorative-only.

### 2.5 Imagery & photography direction

- **Field photography:** golden-hour East African smallholder contexts — real farms, real hands, real coffee/chai/maize. No stock-photo tractor-on-hill clichés.
- **Data imagery:** charts/NDVI/field maps styled in palette (forest on ivory, amber for highlights); satellite/aerial shots desaturated slightly so UI green pops.
- **People:** farmers as protagonists (close crops, weathered hands), co-op staff as professionals. No "white savior" framing.
- **Tone:** documentary warmth × precision. Every image should look like it could be on the cover of a *Farmer's Weekly* and a16z AgTech deck simultaneously.

### 2.6 Voice & tone

**Voice:** knowledgeable neighbor who happens to be very good with data. Warm, direct, evidence-first. Swahili is a first-class voice, not a translation.

| Context | Do | Don't |
|---|---|---|
| App notifications | "Mavuno yako yamefika — KES 12,400 imewekwa." | "Congratulations! Your transaction was successfully processed." |
| Errors | "Hakuna mtandao. Kazi yako imehifadhiwa na itasawazishwa mtandaoni." | "Error 500: Network request failed." |
| AI advice | "Kwa_ADDRESS, mvua inatarajiwa wiki 2 — punda mbegu sasa." | "Based on predictive analytics, optimal sowing window…" |
| Demo labels | "MFANO — data ya onyesho" / "SAMPLE" | Hiding demo status (violates honesty invariant) |
| Marketing (EN) | "Farm smarter. Grow further." | "Revolutionize your agricultural value chain with AI!" |

**Bilingual rule:** Swahili copy must be written natively, not translated. Current machine-translation issues (`Okoa`, mixed `HIGH`/`MEDIUM` enums) are tracked — needs a TZ native reviewer before public beta.

### 2.7 Applied examples

- **Mobile app home:** ivory background, forest-green hero card with Serif greeting ("Habari, Amina"), Inter data cards for price/ledger/tasks, amber `MFANO` chips where data is seeded.
- **ERP dashboard:** dark-mode-capable data-dense layout — forest sidebar, ivory data surface, tabular Inter numerals, Harvest Gold reserved for EUDR/verified badges only.
- **Soko listing:** photo-forward card, Inter price in tabular numerals, green verified seal (real Agro ID only — never on sample sellers), amber sample chip otherwise.

---

## 3. UI/UX Change Proposals

Audit basis: actual code in `app/`, `components/`, `constants/Theme.ts`, `DESIGN.md`, plus the honesty/perf passes already shipped on `enterprise-erp-dev`.

### Mobile app (`app/(tabs)/*`, `app/*.tsx`)

| Screen/Component | Current state | Proposed change | Reason |
|---|---|---|---|
| `app/(tabs)/market.tsx` | All listing sections `.map()` inside nested `ScrollView`s; mixed real + sample listings | Virtualize the Soko grid (`FlatList`/`FlashList`); separate sample listings into a labeled rail | Low-end device perf + brand clarity (sample vs real is a trust signal) |
| `constants/Theme.ts` semantic colors | `success #22c55e`, `warning #F59E0B` used for text | Split into UI/Text shades per §2.2 | WCAG AA failures on body-size text |
| `app/iot-systems.tsx` demo markers | Orange `(mfano)` text suffixes, ad-hoc | Standard `MFANO`/`SAMPLE` badge component using `label` type token + `demo` amber | Consistent honesty marker = brand trust signal |
| `app/insurance.tsx`, `app/vra-setup.tsx`, escrow modal | Just fixed honesty copy | Re-check all alert/dialog copy against §2.6 voice | Voice consistency pass |
| Font usage | Instrument Serif + Inter + stray InstrumentSans | Decide: keep Serif display (recommended), remove InstrumentSans or map it to Inter | 31 stray usages = inconsistency |
| `DESIGN.md` vs code | DESIGN.md says Inter display; code uses Serif | Update DESIGN.md to match code reality | Docs must describe the system, not an aspirational one |
| Raw hex literals | Scattered `#06B6D4` (cyan) in `lots.tsx`, orange demo colors | Migrate to `COLORS`/`useTheme()` tokens; add `brand.accentCool` only if water features stay | Token discipline = consistent rebrand execution |
| Empty states | Recently added several; style varies | Standardize: illustration + h3 + body + primary action, per §2.7 | Premium feel on the moments users hit most |

### ERP web app (`app/enterprise/*`)

| Screen/Component | Current state | Proposed change | Reason |
|---|---|---|---|
| `app/enterprise/index.tsx` | GlassCard-heavy dashboard, unbounded→now capped lists | Adopt data-table density for clerks: 13px Inter, tabular numerals, sticky headers; keep GlassCard for summary KPIs only | ERP users are professionals — density signals competence |
| Org/member pickers | Text-heavy cards | Add member avatar initials + Agro ID chip | Identity is the product's core promise |
| Sync status indicators | `syncStatus` strings | Standard badge set: synced (green) / queued (amber) / failed (red) with icons | Trust in offline-first = brand differentiator |
| EUDR/verification badges | Mixed implementations | Harvest Gold `#D9A441` reserved exclusively for verified/compliance marks | Scarcity makes the badge meaningful |
| Invite/redeem flow (`app/invite.tsx`) | Functional, plain | Branded success state: logo + "Ushirika imeunganishwa" + next-step guidance | First-run moment for every co-op — highest brand impact |
| Bilingual toggles | Strings inline per screen | Centralize copy in `lib/i18n` dictionaries (if not already) with brand voice review | Voice consistency + easier native review |

---

## 4. Website Proposal

The website **does not exist yet** (confirmed in ecosystem audit). This is the structure to build.

### Sitemap

```
/                          Home — brand promise + product split
/products
  /products/mkulima        Farmer app (Mkulima)
  /products/ushirika       Cooperative ERP
  /products/soko           Marketplace
  /products/agro-id        Identity & credit score
/how-it-works              Field → co-op → buyer → lender data flow
/pricing                   Mkulima free / Ushirika per-member / Soko commission
/customers                 Co-op & exporter stories (beta cohort)
/about                     Mission, team, East Africa roots
/security                  Data ownership, RLS, offline-first architecture
/blog|/resources           Agronomy + market intelligence content (Sankofa-powered)
/contact                   Demo request, partner inquiries
/beta                      Invite-code redemption + waitlist
```

### Key page layouts

**Home hero:**
- Headline: *"Farm smarter. Grow further."*
- Sub: *"Kilimo AI connects farmers, cooperatives, buyers, and lenders on one verified data platform — from seed to settlement."*
- Dual CTA: **"Get the farmer app"** (app stores, secondary) + **"See Ushirika for co-ops"** (primary — revenue audience)
- Visual: split-screen — farmer's phone (app UI) beside co-op dashboard, connected by a subtle data-flow line motif (the Sprout Node's nodes).

**Product pages:** one template, three instances — hero → problem → 3 feature blocks → screenshot/device frame → integration note ("works with Soko, Agro ID, credit score") → CTA.

**Pricing:** transparent three-tier — Mkulima (free), Ushirika (per active member/month), Soko (success fee). Annual toggle. No dark patterns; the honesty brand extends to pricing.

### Component library outline

Nav (mega-menu for products) · Hero (split + device frame) · Feature trio · Data-flow diagram · Testimonial/co-op card · Pricing table · FAQ accordion · CTA band · Footer (bilingual toggle EN/SW) · Demo badge component · App-store badges · Language selector.

All components consume `docs/brand/kilimo-tokens.json` — single source for web + mobile.

---

## 5. Design tokens

Canonical file: [`docs/brand/kilimo-tokens.json`](./kilimo-tokens.json). Mobile consumes via `constants/Theme.ts` (migration path noted inside); web consumes via CSS variables generated from the same JSON.

### Two palettes, one brand

The JSON carries two related palettes:

- **`color.brand` / `neutral` / `semantic` / `sync` / `ai`** — the app palette (cool neutrals, `#2E6F40` primary). Consumed by `constants/colors.ts` and the RN app.
- **`color.surface`** — the light marketing/editorial palette from the Paper brand kit (warm paper `#FAF9F4`, ink `#1A1C18`, forest `#1B4332`, moss `#2D6A4F`, ochre `#D9A441`). Consumed by `website/app/globals.css` and all Paper kit pages (02–11).

The Paper file (`01M7WK7WPJ9557Q2NYB3XXEJBZ`) is the visual source of truth for the surface palette; this JSON is the machine-readable mirror. When they disagree, update the JSON to match Paper — never invent a third value.

### Migration notes

1. `Theme.ts` already matches ~80% of this palette — changes are additive (accent colors, semantic text shades, demo token).
2. `DESIGN.md` needs updating to reflect Instrument Serif display type.
3. ERP web surfaces should import the same JSON → generate `tokens.css` at build time.
