# Kilimo AI — Creative Direction & Competitive Benchmark Report

Deliverable #3. Two lenses: (a) the six design-reference sites from the
Wappalyzer exports, analyzed for *craft patterns* Kilimo should adopt;
(b) agricultural-technology competitors, analyzed for *product-positioning*
gaps Kilimo can own. Inspiration only — no proprietary identity or UI is
copied, and no competitor capability is claimed for Kilimo.

## 1. Design-reference analysis (Wappalyzer exports)

All six references converge on the same production stack:

| Site | Framework | UI layer | Motion | Hosting |
|---|---|---|---|---|
| linear.app | Next.js + React | styled-components, MobX | Framer Motion | Google Cloud / Cloudflare |
| factory.com | Next.js + React | Radix UI + Tailwind | GSAP | Vercel |
| conductor.build | Next.js + React | Radix/shadcn + Tailwind + Base UI | — | Vercel |
| cognition.com | Next.js + React | Tailwind + Base UI | — | AWS + Vercel |
| higgsfield.ai | Next.js (SPA-ish) | Tailwind + Base UI | Framer Motion, Three.js | AWS + Vercel |
| paper.design | Next.js + React | Tailwind + Base UI | — | Vercel |

### What they share (the "premium SaaS" signature)

1. **Next.js on Vercel** — fast TTFB, edge caching, preview deploys.
2. **Utility-first styling** (Tailwind) + **headless primitives** (Radix/Base UI/shadcn) — consistent a11y for free.
3. **Motion as information** — Framer Motion/GSAP used for state transitions and scroll storytelling, never decoration for its own sake.
4. **Dark canvas + editorial serif display type** — the Linear/Cognition/Higgsfield look: deep neutral background, one serif for headlines/stat numerals, sans for UI.
5. **Product-real screenshots over illustration** — interfaces shown inside device frames or cropped panels, not stock art.
6. **Typography does the heavy lifting** — tight tracking on labels, generous whitespace, mono for IDs/codes.

### Mapping to Kilimo

- Kilimo's website should be **Next.js + Tailwind + Radix/Base UI on Vercel** — matching both the reference stack and the wappalyzer evidence. (Repo currently has *no* website; this is a greenfield build decision, not a migration.)
- The forest/dark palette + Instrument Serif display + Inter UI already matches the "editorial serif on dark canvas" pattern — Direction A in the Paper A/B/C board.
- Motion budget: Framer Motion for hero/section reveals and KPI count-ups; `prefers-reduced-motion` respected; no WebGL/Three.js for v1 (Higgsfield-level polish is a later investment).

## 2. Ag-tech competitor landscape

Analysis is structural — based on publicly known product positioning,
not hands-on evaluation. Capabilities below are *their* claims, not ours.

| Competitor | Segment | Strength | Gap Kilimo can own |
|---|---|---|---|
| **John Deere Operations Center** | Large agribusiness | Deep equipment telemetry, precision ag | Enterprise-heavy, US-centric, no East African co-op workflows, no mobile-money payout rails |
| **Climate FieldView** | Row-crop growers | Season planning, field scouting | US crops only; no cooperative finance, no EUDR deforestation traceability |
| **CropX** | Soil/irrigation sensors | Hardware + analytics | Sensor-first; no member financial layer, no marketplace |
| **Farmers Business Network (FBN)** | US grain | Input purchasing co-op | Input-buying only; no produce offtake, credit, or traceability |
| **SAP / Odoo Agri** | Generic ERP | Breadth | No African field realities — offline-first intake, M-Pesa, Swahili, low-bandwidth |
| **Apollo Agriculture** | Smallholder credit+inputs | Credit scoring at scale | Input distribution focus; no wet-mill operations, no EUDR export traceability |
| **iProcure / DigiFarm** | Agri-input supply chain | Inventory, procurement | Upstream only; no farmer-facing app or marketplace |
| **Twiga / Sokowatch** | Fresh-produce commerce | Market linkage | No ERP, no credit ledger, no compliance traceability |

### Kilimo's defensible position

The overlap nobody else covers: **wet-mill/cooperative operations +
member credit (Agro ID) + EUDR traceability + mobile-money payouts +
offline-first field capture**, in one product, for East African
co-operatives. Ushirika is not "another ERP" — it's the only system where
a clerk's scale ticket, a member's credit band, a lot's deforestation
evidence, and a payout decision share one audited data model.

### Positioning guardrails (from the honesty audit)

- Do **not** claim live IoT telemetry, predictive agronomy, or real-time
  market data — none are implemented. Marketing must match the
  capability matrix in `ERP_IA_AND_CAPABILITY_GAP.md` §2.
- EUDR features are *traceability tooling*, not a compliance guarantee —
  copy must say "evidence packaging," not "EUDR certified."
- Credit features are *decision-support bands*, not lending — no credit
  approval claims until the legal/activation path ships.

## 3. Creative-direction verdict

Direction A (Agricultural Intelligence) remains the recommendation,
now reinforced by the reference analysis: dark forest canvas, Harvest
Gold reserved for verified/premium moments, serif display numerals,
Inter for operational UI. Direction B's data-table density is adopted
inside the ERP; Direction C's warmth is adopted in the farmer app.
See Paper file `01M7WK7WPJ9557Q2NYB3XXEJBZ`, page `00`.

## 4. Website stack recommendation

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router) | Matches all six references; SSR/SSG for marketing SEO |
| Styling | Tailwind CSS | Token-mapped to `kilimo-tokens.json` via CSS variables |
| Primitives | Radix UI or Base UI | A11y-correct dialogs/menus/popovers (WCAG 2.2 AA target) |
| Motion | Framer Motion | Hero reveals, scroll storytelling; respects reduced-motion |
| Hosting | Vercel | Same as references; preview deploys per PR |
| Content | MDX or Sanity | Blog/resources later; start with typed TSX pages |

The website is a separate deployable — it does not share the Expo
codebase. Shared surface = design tokens only.
