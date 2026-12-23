# 11 — Release & Rollback Plan

## Release path (per repo workflow)

`feat/*` → **main**
(dev/staging retired 2026-12-22 — dev was promoted into main via PR #191 and
deleted; main is now the sole protected trunk. Founder approval still
required before Phase 8 production.)

## Rollback — low risk by design

This migration changed **presentation strings only**. There is no schema
change, no identifier change, no data change, no infrastructure change.
Therefore rollback is a code-level revert, not a data recovery.

| Mechanism | Scope |
|-----------|-------|
| Close the PRs / revert the branch | Full rollback of all renames |
| Revert individual commits | Per-area rollback (mobile app / ERP / AI / website+docs) |
| `git revert <commit>` on `dev` | Post-merge rollback |

## What needs no rollback plan

- **No data migration** — nothing written, transformed, or deleted.
- **No identifier change** — installs, deep links, store listings unaffected.
- **No infra change** — no deploy/config/env touched.
- **Compat aliases forward-compatible** — accepting both `'Sankofa AI
  Certified'` and `'AgroNudge Certified'` works whether the code rolls back
  or not.

## Rollback verification

Reverting the display-string commits restores the prior strings exactly —
verified because (a) the diff is string-for-string, (b) the preserved
identifier layers were never touched, so there is no orphaned state, and
(c) typecheck/lint/tests were green both before and after on the same
identifiers.

## Approval gate (Phase 7 → 8)

Nothing merges to `staging`/`main`, no store metadata is submitted, and no
production deploy occurs without explicit founder sign-off on the final
naming registry (doc 12) and these PRs.
