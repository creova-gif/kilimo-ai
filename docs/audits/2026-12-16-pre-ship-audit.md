# Kilimo AI — Pre-Ship Audit (2026-12-16)

Scope: full pre-ship review — repo onboarding DX, mobile app surface, web ERP,
design system, docs, error handling. Method: `/devex-review` adapted to a
product (not developer-facing) surface; live browser drives via gstack browse
against Expo web export (:8899) and marketing site (:8900), plus code audit.

Branch audited: `dev` @ `29d628e5` (fixes landed during audit: `4164489f`,
`29d628e5`).

## DX Scorecard

```
+====================================================================+
|              PRE-SHIP AUDIT — SCORECARD                            |
+====================================================================+
| Dimension            | Score  | Evidence | Method   |
|----------------------|--------|----------|----------|
| Getting Started      | 7/10   | lint was red, now green; typecheck+tests pass | TESTED   |
| App Surfaces (API analog: edge fns + stores) | 6/10 | inconsistent json() helpers, snake_case codes OK | PARTIAL |
| Error Messages       | 5/10   | Alert.alert no-op on web; raw AuthApiError in console; approvals hang (fixed) | TESTED |
| Documentation        | 6/10   | docs/ tree extensive; CHANGELOG thin; CONTRIBUTING contradicts AGENTS flow | TESTED |
| Upgrade Path         | 4/10   | no user-facing migration/update docs; EAS autoIncrement only | INFERRED |
| Dev Environment      | 6/10   | .env.example, eas.json, CI exists but billing-blocked | INFERRED |
| Community/Growth     | 3/10   | marketing site has no waitlist/signup capture | TESTED   |
| DX Measurement       | 7/10   | control-kilimo harness + verify-kilimo-ai skill + 836 tests | INFERRED |
+--------------------------------------------------------------------+
| TTHW (clone→web export) | ~15 min | node_modules present; npm ci skipped | TESTED |
| Overall               | 5.5/10 |                       |          |
+====================================================================+
```

## Fixed during this audit

1. **Android production build unblocked** — EAS build `c4a61c59` failed at
   `:app:mergeReleaseResources`: 17 files in `assets/images/` were JPEG data
   with `.png` extensions; AAPT2 rejects them. Re-encoded in place (commit
   `4164489f`). New build `924293bd` **FINISHED** — AAB versionCode 6.
   Artifact: https://expo.dev/artifacts/eas/fsvq-x5nTfmZ4IKVGpLmeKlnMpX31OpVY6CNBRadzFc.aab
2. **Lint green** — `npm run lint` had 310 warnings vs CI's `--max-warnings 0`.
   `eslint --fix` + manual unused-var cleanup → 0 problems (commit `29d628e5`).
   CI will pass lint once GitHub Actions billing is fixed.
3. **Approvals screen hang** — `hydrateApprovals()` returned early without
   setting `hydrated: true` for demo orgs / missing client / unresolved UUID,
   leaving `/enterprise/approvals` on "Loading approvals…" forever. Fixed
   (`lib/enterprise/approvals.ts`).

## Findings (open)

### Blocking ship

- **GitHub Actions billing** — every `dev` push fails in ~5s: "recent account
  payments have failed or spending limit needs to be increased" (creova-solutions
  org). CI cannot validate anything until billing is fixed.
- **iOS production build never ran** — needs Apple Developer account.
- **Edge-function secrets** still pending user input.
- **Google Play service account** needed for `eas submit`.

### High

- **Bare `Buffer.*` usage** in ~13 lib files (`lib/iot/lorawanIngest.ts`,
  `lib/iot/hardwareTelemetryFleet.ts`, `lib/payments/mobileMoneyGateway.ts`,
  `lib/credit/saccoUnderwriter.ts`, `lib/enterprise/multiTerminalSequencer.ts`,
  `lib/compliance/*`, `lib/offline.ts`, `lib/net.ts`, `lib/excelParser.ts`,
  `lib/diseaseDetector.ts`, `lib/network/outboxProfiler.ts`, `lib/pdf/pnl.ts`).
  Hermes has no `Buffer` — any code path that executes these crashes the app.
  The crypto fix (`b3a70f27`) covered some; these remain.
- **Design-token drift** — canonical tokens (`docs/brand/kilimo-tokens.json`,
  `DESIGN.md`) vs ~1,000+ hardcoded hex literals in app code. Brand green is
  inconsistent three ways: `#22d15a` (CLAUDE.md rule), `#2E6F40` (token primary),
  `#3a8d52` (website `--primary`). Worst files: `app/(tabs)/index.tsx` (139),
  `app/enterprise/index.tsx` (122), `SaccoPreQualificationModal.tsx` (89).
  Enterprise screens alone carry ~460 hex literals despite partial theme use.

### Medium

- **Demo mode unreachable** — `enterDemoMode`/`exitDemoMode`, `DemoBanner`,
  `lib/demo/demoData.ts`, and `demoBypassBtn` styles all exist, but **no UI
  element calls `enterDemoMode`**. Dead production code; also blocked browser
  auditing until state was injected via localStorage.
- **ERP i18n gaps** — `operations.tsx`, `approvals.tsx`, `contracts.tsx` are
  English-only while `lots.tsx` (68), `index.tsx` (18), `intake.tsx` (15),
  `reconciliation.tsx` (8), `fast-intake.tsx` (8) are bilingual sw/en.
- **`Alert.alert` is a no-op on web** — all error paths in onboarding and
  enterprise screens use RN `Alert.alert`; web users see nothing on failure.
- **Raw errors in console** — `AuthApiError: Email address "test@example.com"
  is invalid` logged with full stack; GoTrueClient multi-instance warning;
  `[expo-notifications]` web warnings; `ERR_CONNECTION_RESET` pageerror on load.
- **Edge-function inconsistency** — 16 functions, two different `json()` helper
  signatures (`(req, body, status)` vs `(body, status, req)`), snake_case error
  codes (fine) but no shared contract.
- **God files** — `app/enterprise/index.tsx` is 3,783 lines; `contracts.tsx`
  1,668; `fast-intake.tsx` 1,624; `lots.tsx` 2,217; `onboarding.tsx` 2,144.
- **Web bundle** — Expo web export JS bundle ~8 MB single file.
- **Marketing site has no capture form** — every CTA routes to `/about` or
  `/pricing`; "Get early access"/"Join the beta" lead nowhere actionable.

### Low / notes

- `CONTRIBUTING.md` says "branch from main" — contradicts AGENTS.md
  `feature/* → dev → staging → main`.
- `CHANGELOG.md` covers only 0.4.0/0.5.0; package.json still `0.1.0`.
- control-kilimo harness: 3 PASS, `enterprise-coop-erp` artifact-only,
  `parametric-insurance` Jest 5s timeout (7008ms) — likely flake, unconfirmed.
- Expo doctor: 1 check failed during EAS build (non-blocking).
- 53 Dependabot vulnerabilities on default branch (1 critical, 35 high).
- Auth gate verified working: `/enterprise` redirects to `/onboarding` when
  unauthenticated; demo orgs labeled `·demo` and reconciliation screen
  honestly marks sample data.

## GSTACK REVIEW REPORT

| Review | Trigger | Why | Runs | Status | Findings |
|--------|---------|-----|------|--------|----------|
| CEO Review | `/plan-ceo-review` | Scope & strategy | 0 | — | not run |
| Codex Review | `/codex review` | Independent 2nd opinion | 0 | — | not run |
| Eng Review | `/plan-eng-review` | Architecture & tests | 0 | — | not run |
| Design Review | `/plan-design-review` | UI/UX gaps | 0 | — | token drift found via audit |
| DX Review | `/devex-review` | Developer experience gaps | 1 | DONE | scorecard above; 3 fixes shipped |

- **UNRESOLVED:** GitHub Actions billing, Apple Developer account, edge-function
  secrets, Play service account, Buffer polyfill decision, design-token
  consolidation, demo-mode entry point, ERP i18n coverage.
- **VERDICT:** devex-review complete — Android AAB built (v6), lint green,
  approvals hang fixed. Ship still blocked on billing + credentials +
  Buffer.* Hermes risk.
