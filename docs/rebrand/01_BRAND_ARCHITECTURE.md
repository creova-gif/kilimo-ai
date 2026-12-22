# 01 — Brand Architecture

> Status: **Provisional** — all names are working identities pending trademark clearance. See `12_OUTSTANDING_DECISIONS.md`.

## Corporate structure

```
Rillstone Labs  (parent company — legal entity: "Rillstone Labs Ltd.")
├── RillField        — Farmer mobile application      (ex Kilimo / Mkulima)
├── FarmMantle      — Agricultural ERP               (ex Ushirika)
├── CropStation     — Desktop workstation            (NOT IMPLEMENTED — gap)
├── AgroNudge       — Agricultural AI infrastructure (ex Sankofa AI)
├── RillSignal    — Equipment & IoT infrastructure
├── LotSpoke        — Supply chain traceability
├── RillBadge       — Agricultural identity          (ex Agro-ID / AgroID)
├── CropStall       — Agricultural marketplace       (ex Soko)
├── RillMap       — Geospatial intelligence
└── Rillstone Foundry — Applied research & development
```

Machine-readable source of truth: `config/branding/brand-registry.json` +
`legacy-aliases.json`. Product metadata (descriptions, taglines, legacy names,
implementation status) lives there — not scattered in copy.

## The five naming layers

The registry separates naming into five layers. **Only layer 1 is rebranded
in this migration.** Layers 2–5 are deliberately preserved.

| # | Layer | Examples | Migration action |
|---|-------|----------|------------------|
| 1 | Public display names | Screen titles, marketing copy, prompts | **Renamed** to working identities |
| 2 | Internal domain identifiers | `sankofaHistory`, `SankofaMessage`, `useKilimoStore`, `sokoStore` | **Preserved** — code churn with zero user benefit |
| 3 | Stable application identifiers | `com.jaymafie.kilimoai`, `kilimoai` scheme, `kilimo-ai` slug, EAS `jaymafie` | **Preserved** — renaming orphans installs / breaks store listings |
| 4 | Database identifiers | `soko_*`, `agro_*` tables, RLS policies, `verify-agro-id` endpoint | **Preserved** — requires DB migration + external contract change (out of scope) |
| 5 | Data-format identifiers | `KAI-` RillBadge IDs, `KIL-` invite codes, `KILIMO-CAL` printer barcodes, `kilimo-*` storage keys | **Preserved** — already minted in user data / persisted state |

## Implementation status (honest labeling)

Per the repo's anti-fabrication standard, the registry records real status:

- **Implemented:** RillField (mobile app), FarmMantle (ERP module), AgroNudge
  (AI module), RillBadge (identity flow), CropStall (marketplace module).
- **Partially implemented / in-module:** RillSignal, LotSpoke, RillMap —
  exist as modules inside the single app, not standalone products.
- **Not implemented:** CropStation (no desktop codebase exists — see
  `03_REBRANDING_MIGRATION_PLAN.md` § CropStation gap) and Rillstone Foundry
  (initiative, not software).

## Corporate name usage

- `Rillstone Labs` — trading name in UI/marketing.
- `Rillstone Labs Ltd.` — legal entity form in terms, privacy, and legal
  notices (`app/terms.tsx`, `app/privacy.tsx`, `app/legal/*`).
- Contact emails remain `legal@kilimo.ai` / `privacy@kilimo.ai` — placeholder
  domains pending founder decision (recorded in registry + doc 12).

## Naming governance

All user-facing names carry `namingStatus: provisional` in the registry.
"Rillstone" itself has a known potential trademark conflict — the registry is
the single point where a final-name substitution would be applied.
