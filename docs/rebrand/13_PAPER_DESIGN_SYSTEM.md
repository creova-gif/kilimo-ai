# 13 — Paper Design System & Token Reconciliation

> Phase 6 scope: the visual system built in Paper, reconciled against the
> tokens already shipped in code. Companion file:
> `config/branding/rillstone-labs-tokens.json` (machine-readable mirror of the
> Paper token set).

## Source of truth split

| Artifact | Role |
|---|---|
| Paper file `01M7WK7WPJ9557Q2NYB3XXEJBZ` ("Rillstone Labs — Brand Identity & Design System") | Visual + editorial source of truth. 18 pages. **Single surviving file** — the separate file `01MACARCMP11QYCYYSDB8P7JQY` was consolidated into this one and archived (recoverable from Paper Archive). |
| `config/branding/rillstone-labs-tokens.json` | Engineering mirror of the Paper tokens. Hand-edited; keep in sync per change process below. |
| `docs/brand/kilimo-tokens.json` v1.1.0 | Legacy tokens — **superseded**; filename removal deferred per doc 12. |
| `constants/colors.ts` | Live app tokens — migrated to Rillstone values (`#2E6B3C` brandPrimary). |
| `website/app/globals.css` | Live site tokens — migrated to Rillstone values; mirrors Paper vars 1:1. |

## Paper file structure (18 pages)

The file is the rebranded original Kilimo kit — the legacy "Kilimo AI" kit was renamed and retokened in place, then the unique content from the second Rillstone file was ported in before that file was archived.

| Page | Contents | Basis |
|---|---|---|
| 00 Cover & Strategy | Master brand cover + strategy | rebranded from Kilimo kit |
| 01 Logo | Wordmark + mark construction | rebranded from Kilimo kit |
| 02 Color & Type | Palette + Instrument Serif/Inter/IBM Plex Mono | rebranded from Kilimo kit |
| 03 Applied | Brand-in-context comps | rebranded from Kilimo kit |
| 04 Website | Marketing page mock | rebranded from Kilimo kit |
| 05 Screens | 10 artboards: CropPalm app + AgroNudge assistant, 4 FarmMantle **Field** phone flows (intake, tasks/approvals, growers/credit, EUDR lots), field diagnosis, + 3 FarmMantle **desktop** screens (command center, approvals inbox, EUDR lot detail) | `app/(tabs)`, `app/enterprise/*` |
| 06 Motion & Interaction | Duration scale, easing, named patterns (sync-pulse, queue-tick) | |
| 07 Foundations | Grid, spacing, elevation primitives | |
| 08 Components | Buttons, status chips, inputs, card specs | mimics app + ERP surfaces |
| 09 Voice & Assets | Voice rules, bilingual pattern, asset spec | CLAUDE.md font mandate |
| 10 Engineering Handoff | Paper→code token map, stack, launch checklist | this doc |
| 11 Launch Assets & Governance | Launch checklist + governance | doc 12 |
| 12 Iconography | Lucide-only spec, canonical product icons | |
| 13 Social & Launch Templates | Social card templates | |
| 14 Brand Architecture | Master brand + product naming grammar, ✓ resolved-naming callout | docs 01–04; ported from archived file |
| 15 AgroNudge AI | AI answer card with provenance chips, failure states | `lib/ai` + knowledge_base RAG; ported |
| 16 FurrowMap & Data Viz | Basemap, layer legend, chart grammar | lib/iot, Copernicus surfaces; ported |
| 17 Offline & Sync States | Sync lifecycle state machine, queue rules | `lib/offline.ts`; ported |

## Token reconciliation — legacy → Rillstone

### Direct carries (unchanged values)

| Legacy token | Rillstone token | Note |
|---|---|---|
| `brand.accent` #D9A441 | `harvest` | Same hex; usage narrowed to verified/EUDR only |
| `brand.accentCool` #2E8C9E | `water` | Same hex |
| `semantic.success/warning/warningText/demo` | same | Same hexes |
| `surface.ochre`/`error`/`info` | `harvest`/`error`/`info` | Same hexes |

### Changed values

| Legacy | Rillstone | Delta |
|---|---|---|
| `brand.primary` #2E6F40 | `verdant-500` #2E6B3C | Slightly darker; cheap migration — visually indistinguishable in most contexts |
| `greenRamp.500` #2E6F40 | `verdant-500` #2E6B3C | Same delta; ramp regenerated around new base |
| `brand.shadow`/`greenRamp.900` #0A3D18 | `verdant-900` #0D2417 | Deeper bedrock |
| `semantic.error` #DC2626 | `error` #B4432F | Softened to match earthy palette (was already surface.error) |
| `surface.paper` #FAF9F4 | `bone` #F5F3EE | Warmer/darker ground |
| `surface.well` #F0EFE7 | `limestone` #EBE8DF | |
| `surface.muted` #6B6F66 | `flint` #5A6156 | Slightly darker — better AA margin |
| `surface.ink` #1A1C18 | `ink` #171A13 | |

### New in Rillstone (no legacy equivalent)

| Token | Purpose |
|---|---|
| `ivory` #FCFBF8, `humus` #23261E | Two-step neutral additions for card/heading hierarchy |
| `verdant-600` #275A34, `verdant-700` #1E4529 | Explicit hover + deep accent stops |
| `verdant-tint` #E3EDDE | Verified/success-tinted fills |
| `ai-tint` #E4EDE4 | Replaces `ai.suggestionSurface` rgba — flattened for RN compatibility |
| `harvest-text` #8A6414, `water-text` #1F6875 | AA-safe text variants of the two accent colors |
| `font.mono` IBM Plex Mono | New third typeface for data/telemetry/specs |
| `sync.*` group | Folded into semantic.* + status-chip grammar (page 06) |

### Dropped (deliberately)

- `neutral.bgDark`/`cardDark`/`textDark` dark-mode ramp — dark mode deferred to design-system v1.0; verdant-900 covers today's dark surfaces.
- `ai.suggestionBorder`/confidence trio — replaced by the ai-tint + provenance-chip pattern on page 09.

## Font reconciliation

| Role | Legacy | Rillstone |
|---|---|---|
| Display | InstrumentSerif | `font-display` Instrument Serif — unchanged |
| UI/body | Inter | `font-body` Inter — unchanged |
| Data | Inter 600/700 tabular-nums | `font-mono` IBM Plex Mono — NEW for telemetry/specs; Inter tabular remains acceptable for prices |

## Wiring status (honest)

- **First migration landed** on `feat/rebrand-website-docs`: `constants/colors.ts` brand tokens now carry Rillstone values (`brandPrimary` #2E6B3C, verdant ramp, neutrals incl. bone/limestone/sand/flint/humus/textInk), `Theme.ts` consumes them, `app.json` splash/icon backgrounds and `website/app/globals.css` surface group moved to Rillstone values. `rillstone-labs-tokens.json` is the declared source of truth for the site CSS; app tokens still live in `constants/colors.ts` (the JSON is a mirror, not imported at runtime).
- `docs/brand/kilimo-tokens.json` is **superseded** as of this migration; its filename rename/removal is still deferred (doc 12).
- The Paper screens are design targets, not shipped UI. Product mocks (pages 07/08) mimic real code surfaces for review purposes.

## Open questions carried forward

- "Rillstone" still needs formal trademark search (USPTO/CIPO/EUIPO) — informal knock-out sweep found no direct agtech use, but that's not legal clearance (doc 12 §1).
- Strata-mark logo is a concept; needs trademark + production artwork.
- i18n framework for Swahili-first copy — Paper pages show Swahili strings inline; no framework chosen in code.
- CI runner `kilimo-docker-runner` still offline — Paper↔code reconciliation verified by file inspection only.

## Change process

1. Visual change → propose on a new versioned Paper page (v0.x).
2. Token change → update this file's table + `rillstone-labs-tokens.json` in the same PR.
3. Product name change → `brand-registry.json` first, code second.
4. Any "live/real-time" UI copy → anti-fabrication review (CLAUDE.md).
