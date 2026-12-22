# 03 — Rebranding Migration Plan

> Companion to `02_LEGACY_BRAND_INVENTORY.md` (what exists) and
> `05_BACKWARD_COMPATIBILITY.md` (what must not break).

## Phase status

| Phase | Scope | Status |
|-------|-------|--------|
| 0 | Repository audit & baseline | ✅ Complete — PR #155 |
| 1 | Central brand registry | ✅ Complete — PR #155 |
| 2 | User-facing app display strings | ✅ Complete — this branch |
| 3 | Marketing website + app metadata | ✅ Complete — this branch |
| 4 | Documentation & localization review | ✅ Complete — this branch |
| 5 | Design-system integration prep | ⏳ Tokens already consolidated (`constants/colors.ts`, `docs/brand/kilimo-tokens.json`); product-level theme overrides deferred to final brand kit |
| 6 | Regression & compatibility verification | ⏳ Local checks green; CI pending runner restore |
| 7 | Founder review & approval | ⏳ Awaiting review of PRs |
| 8 | Production migration | ⛔ Blocked until explicit founder approval |

## Rename map applied (layer 1 only)

| Legacy | New | Where applied |
|--------|-----|---------------|
| Kilimo AI / KILIMO AI | RillField (app) / Rillstone Labs Ltd. (legal) | `app/**`, `components/**`, `app.json` name, permission copy |
| Mkulima (product) | RillField | `app/(tabs)`, website `/mkulima`→`/rillfield` |
| Ushirika (product) | FarmMantle | `app/(tabs)/index.tsx` ERP surfaces, website `/ushirika`→`/farmmantle` |
| Sankofa AI | AgroNudge | `app/*`, `supabase/functions/openai-proxy`, `rag-chat` prompts |
| Agro-ID / Agro ID | RillBadge | `app/agro-id.tsx`, components, website |
| Soko (marketplace) | CropStall | Titles, escrow strings, website pricing |
| Mkulima (word) | — | **Not renamed** — generic Swahili for "farmer" in localized copy |

## Method: context-checked, not find-replace

`kilimo`, `soko`, `ushirika`, `mkulima` are Swahili words (agriculture,
market, cooperative, farmer). ~60% of raw occurrences are localized copy —
`Bima ya Kilimo` (crop insurance), `Soko la Arusha` (Arusha market),
`Afisa Ushirika` (co-op officer persona), `Mkulima Mdogo` (smallholder).
A naive global replace would corrupt Swahili strings. Every rename was
reviewed in context; Swahili-generic uses were left intact.

## Deliberately preserved

- Internal identifiers: `useKilimoStore`, `sankofaHistory`, `SankofaMessage`,
  `SankofaScreen`, `'sankofa'` tab key, `sokoStore`, `AgroID` types.
- Persisted keys: ~12 `kilimo-*` storage/session keys (renaming orphans
  existing installs' offline queues and state).
- Data formats: `KAI-` ID prefix, `KIL-` invite codes, `KILIMO-CAL` printer
  barcode, `'Sankofa AI Certified'` persisted value (now accepts both old and
  `'AgroNudge Certified'` — compatibility alias, not a breaking change).
- Infrastructure: bundle ID, package, scheme, slug, Supabase ref, EAS
  owner/projectId, edge function names, env vars, DB tables.

## CropStation gap (per brief §7)

**No desktop application exists in this repository.** CropStation is recorded
as `not_implemented` in the registry. Target architecture to define in a
separate epic: likely an Electron or Tauri shell over the FarmMantle web
screens, with offline operation and scale/printer peripheral integration
(`lib/hardware/` already abstracts ESC/POS + scale drivers for reuse). No
desktop framework was introduced — per the brief, none may be added without
approval.

## Rollback

Renames are display-string only and confined to `feat/global-brand-migration`.
Rollback = revert the branch / close the PRs. No data, schema, identifier,
or infrastructure change exists to roll back. See `11_RELEASE_AND_ROLLBACK_PLAN.md`.
