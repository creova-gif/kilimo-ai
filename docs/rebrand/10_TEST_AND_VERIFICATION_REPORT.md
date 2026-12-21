# 10 — Test & Verification Report

## Local verification (post-rename)

| Check | Command | Result |
|-------|---------|--------|
| Typecheck | `npm run typecheck` (`tsc --noEmit`) | ✅ pass |
| Lint | `npm run lint` | ✅ pass (39 prettier warnings auto-fixed → 0) |
| Unit/integration tests | `npm run test` | ✅ 845/845 (83 suites) |
| Expo web build | `npx expo export --platform web --clear` | ✅ `dist/` emitted |
| Website build | `website: npm run build` | ✅ 11 routes, static export |
| Website typecheck | `website: npm run typecheck` | ✅ pass |

## Test updates necessitated by renames

- `__tests__/hardwareScaleAndIoT.test.ts` — calibration-slip assertion now
  expects `RILLFIELD PILOT CALIBRATION` (printer uppercases headers; the
  `* KILIMO-CAL-2026 *` barcode is a preserved data-format identifier).
- `__tests__/enterpriseErp.test.ts` — `Kilimo Risiti`/`Kilimo Receipt` →
  RillField.
- All other brand-assertion updates made where tests asserted display strings.

## Legacy-name detection pass (post-change)

Residual hits for old names are all intentional:

- Swahili-generic words (`Bima ya Kilimo`, `Soko la Arusha`, `Afisa Ushirika`,
  `Mkulima Mdogo`) — language, not brand.
- Internal identifiers (`useKilimoStore`, `sankofaHistory`, `sokoStore`,
  `AgroID` types) — layer-2 preserved.
- Data formats (`KAI-`, `KIL-`, `KILIMO-CAL`) and storage keys (`kilimo-*`) —
  layer-5 preserved.
- `simulations/mirofish/*.json` — historical artifacts, intentionally frozen.
- The `'Sankofa AI Certified'` compat check — deliberate alias.
- Filenames: `verify-agro-id`, `kilimo-tokens.json`, `useKilimoStore.ts`,
  this repo's slug — preserved identifiers.

## CI status caveat

The self-hosted runner `kilimo-docker-runner` is **offline** — recent
Validate workflow jobs die in ~8–10s. All checks above were run **locally**
and pass; CI green cannot be demonstrated until the runner is restored.
Main-branch CI history shows the same runner-pickup failure signature —
investigated independently and confirmed unrelated to this migration.

## Not runnable locally (documented, not skipped silently)

- Live-DB integration / tenant-isolation / offline-sync end-to-end against a
  real Supabase — requires the live backend; covered by RLS policies being
  untouched (no attack-surface change).
- EAS mobile build — requires EAS credentials; app-layer typecheck + web
  export passed.
