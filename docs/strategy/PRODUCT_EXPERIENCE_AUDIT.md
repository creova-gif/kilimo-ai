# Product Experience & Hardcoding Audit — Frontend, All Products + Website

**Date:** 2026-12-23 · **Scope:** `app/`, `components/`, `lib/`, `store/`,
`constants/`, `website/` on `main` @ 87f09d98
**Method:** static evidence pass on `main` + live-site check. No runtime/device
testing yet — that is Phase 2 of the master prompt.

This audit re-verifies the claims in the founder-provided "Product Experience
& AI-Native Platform Transformation" prompt pack against current `main`. Several
claims are **stale** — the rebrand and anti-fabrication sprints already landed.

---

## Verdict summary

| Claim in prompt pack | Verified status |
|---|---|
| "1,000+ hardcoded color literals" (Dec 16 audit) | **STALE.** 143 hex literals remain on `main`, and **all 143 live inside the two token files** (`constants/colors.ts`, `constants/Theme.ts`). Zero hex literals in `app/`, `components/`, `lib/`, `store/`. |
| `lib/ai-demo.ts` demo response engine | **CONFIRMED, but intentional.** Explicit Phase-1 fallback, gated by `aiConfigured()`/offline + `isDemoMode` store flag; UI surfaces `DemoBanner` + per-result demo notice. |
| `app/scan.tsx` hardcoded crop/device/fallback | **CONFIRMED — real P1.** `cropHint: 'Maize'` and a fabricated `Tecno Spark Go 2024` hardware profile are passed to `OnDeviceModelOrchestrator` on the unconfigured-AI path. |
| `app/iot-systems.tsx` simulated IoT | **CONFIRMED but honestly labeled.** Panels carry "simulation only, no device linked" copy — matches the anti-fabrication standard. |
| `store/useEnterpriseStore.ts` seed data | **CONFIRMED but provenance-tracked.** Seed records carry `source: 'seed' | 'server'` and a code comment requiring UI badges. Good pattern, badge coverage needs verification per-screen. |
| Incomplete marketing conversion journeys | **PARTIALLY STALE.** Website copy is restrained ("free for farmers", "custom-priced", pricing page explicitly covers "what beta means"). CTA/form-function audit still owed. |
| Oversized components / a11y / i18n gaps | **NOT YET VERIFIED** — needs the runtime pass. |

---

## Detailed findings

### P0 — none found in this pass

No fake metrics presented as live, no silent prod mock substitution found in
the files checked. The codebase's anti-fabrication standard (documented in
`CLAUDE.md` and enforced by `isDemoMode`/`DemoBanner`/`source` badges) is
mostly holding.

### P1 — real issues to fix

1. **`app/scan.tsx` fabricated device context** (~lines 213–227). When cloud
   AI is unconfigured, the app invents `Tecno Spark Go 2024 / 2GB RAM /
   Android 13` and a `'Maize'` crop hint, then feeds them to the on-device
   orchestrator and returns `demoDiagnosis()`. Fix direction: read the real
   device profile (`expo-device`/`expo-constants`) and the user's actual crop
   selection; if AI is unconfigured, show the unavailable state instead of a
   fabricated diagnosis — or keep demo mode strictly behind `isDemoMode`.

2. **`lib/ai-demo.ts` intent→response bank** — acceptable *only* while
   `isDemoMode`/unconfigured paths are clearly badged. Needs an audit that
   every consumer (AgroNudge chat, soil analysis, scan) renders the badge in
   every state, not just some.

3. **Seed-data badge coverage** — `useEnterpriseStore` marks seeds but the
   badge requirement is a comment, not enforcement. Verify every enterprise
   screen renders the badge for `source === 'seed'`.

### P2 — hygiene

4. **3 `rgba()` literals** in `app/(tabs)/ai.tsx` outside the token system —
   should route through `withAlpha()`/tokens.
5. **`app/iot-systems.tsx`** — simulation is labeled, but the screen is large
   (~2k lines) and mixes simulated panels with real telemetry plumbing;
   candidate for splitting sim vs. real device surfaces.
6. **Marketing site** — claims look honest; still needs a link/CTA/form
   functional pass (Prompt 07 scope).

### Stale claims corrected

- "Over 1,000 hardcoded color literals" — resolved by the rebrand; current
  count is 143, all inside token definitions. Recommend a CI lint rule
  (no hex literals outside `constants/`) to keep it at zero.
- "Simulated IoT presented as real" — mostly resolved by honest labels;
  residual risk is badge coverage, not intent.

---

## ds.gallery evaluation

**Real and usable as reference.** ds.gallery is a community directory of 13
design systems built as Paper files. Licenses:

- **MIT (safe pattern references):** Notra UI, coss ui, **Glaze**, **Lime**,
  **Quartz**, **Sodium**, Primer, shadcn/ui
- **Proprietary (reference only, no asset reuse):** Context.dev, Geist,
  Granola, Apple HIG

Recommended mapping (matches the prompt pack's own suggestion):

| Rillstone surface | Reference | Why |
|---|---|---|
| RillField / CropStall (consumer) | Lime | Warm, approachable consumer flows |
| FarmMantle / RillSignal (ops) | Sodium | Dense data tables, device states, monitoring |
| AgroNudge (AI) | Quartz (+ Notra UI for AI-answer blocks) | Agent tasks, sources, uncertainty |
| Focused actions | Glaze | Minimal chrome, one primary action |

These are **Paper design files, not code libraries** — use them to study
patterns, then express in Rillstone tokens. Do not clone visuals; the
Rillstone brand registry stays canonical.

---

## Proposed next steps (before pitch deck)

1. **Merge PR #218** (Cultivator app draft) — deadline Jan 10.
2. **Fix P1 #1** (`scan.tsx` device/crop fabrication) — small, high-trust fix.
3. **Badge-coverage sweep** for `isDemoMode` + `source:'seed'` — mechanical.
4. **Add CI guard:** ESLint/stylelint rule banning hex literals outside
   `constants/` — keeps the 143→0 win permanent.
5. **Runtime UX pass** (Prompt 01/07 scope): browser + Expo web walkthrough of
   onboarding → core loop per product, plus website CTA audit. This is the
   part static analysis can't cover.
6. **Pitch deck** — after 2–4 land, the deck can claim "tokenized design
   system, no fabricated data" truthfully.

Full master-prompt execution (Phases 1–6, all 9 specialized prompts) is a
program of work, not a single session — recommend treating the P0/P1 items
above as the immediate tranche and filing the rest as GitHub issues.
