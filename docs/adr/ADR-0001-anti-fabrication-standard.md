# ADR-0001: Anti-Fabrication Standard for Demo, Sensor, and Financial Data

- Status: Accepted
- Date: 2026-11-28 (codifies a standard established across the beta-hardening sprint)

## Context

Beta builds historically presented synthetic data as real: `Math.random()` sensor
telemetry drove dashboard stats and AI recommendations, a self-invoked mobile-money
webhook granted paid tiers with no money moved, every cooperative member displayed
an identical hardcoded credit score, escrow modals pre-filled generated bank
references, LLM fallbacks claimed `LIVE`/`AI ENGINE` status and invented source
citations (TARI, "Zone 42 Sensor Analytics").

For an app handling real money, credit decisions, and agronomic advice, presenting
fabricated data as real is both a trust and a safety liability.

## Decision

1. Demo/synthetic content is reachable **only** behind the `isDemoMode` store flag
   or explicit `__DEV__` gates — never silently in production builds.
2. UI must disclose data provenance: seed data carries `source: 'seed'`/`isSample`
   markers; stale/offline states render honest disclosures rather than stale-as-fresh.
3. No `LIVE`/`ACTIVE`/`AI ENGINE` badges on data that is not actually real-time;
   badges gate on the real generation path.
4. Financial references (bank refs, transaction IDs, receipts) are never
   pre-filled or locally generated — they come from the real external system
   or the field stays empty and required.
5. LLM prompts must not instruct the model to invent citations; fallbacks label
   themselves as offline/generic guidance.
6. Builds that cannot be honestly implemented in time are feature-deferred
   (e.g., mobile checkout shows "not yet available"), never shipped fake.

## Consequences

- Production users with no sensors/data see honest empty states (sparser but
  truthful dashboards). This is intended, not a bug.
- Demo sessions retain full simulated walkthroughs behind the demo flag.
- `scripts/assert-credit-real-data-off.js` enforces the credit real-data legal
  hold (CRE-179) at build/test time.
