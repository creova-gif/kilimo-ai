# Kilimo AI — Enterprise Design System: Component Specifications

Companion to `docs/design/ERP_IA_AND_CAPABILITY_GAP.md` §6 and
`docs/brand/kilimo-tokens.json`. Specs are implementation-ready: props,
states, tokens, and the honest-data rules each component must enforce.

Token gaps called out in the IA doc are resolved here as **proposed**
additions to `kilimo-tokens.json` — they are not yet in the JSON file.

## 1. Proposed token additions

```jsonc
{
  "color": {
    "sync": {
      "pending":  "#D9A441",   // amber — queued/offline
      "synced":   "#22c55e",   // UI green only, never small text
      "failed":   "#ef4444",   // error red
      "conflict": "#F97316"    // orange — needs human resolution
    },
    "ai": {
      "suggestionSurface": "rgba(120, 200, 140, 0.08)",
      "suggestionBorder":  "rgba(120, 200, 140, 0.35)"
    }
  }
}
```

Rationale: sync states are operational metadata, not brand color — they
must read identically on farmer-warm and enterprise-dark surfaces.

## 2. Component specs

### `KpiCard`
- **Use:** Command Center metric tiles (existing `GlassCard` + `kpiValueBig` pattern).
- **Props:** `label`, `value`, `unit?`, `delta?`, `deltaTone?: 'positive'|'negative'|'neutral'`, `onPress?`.
- **Rules:** value numerals may use Instrument Serif (display stats per brand kit); label is Inter 11px uppercase mute. `delta` only when computed from real data — never decorative.
- **States:** default, loading (skeleton, not spinner), error (value → "—" + retry affordance), empty ("No data yet").

### `DataTable`
- **Use:** deliveries, members, lots, approvals on web/tablet ERP.
- **Props:** `columns: Column[]`, `rows`, `onRowPress?`, `sortKey?`, `emptyState`.
- **Rules:** sticky header on scroll; row height ≥ 44px touch target; status column uses `StatusPill`; numeric columns right-aligned mono for IDs/weights. Horizontal scroll only below 720px — never squeeze columns.
- **States:** loading skeleton rows, empty (`EmptyState` slot), error banner + retry, offline read-only banner when `syncQueue.length > 0`.

### `StatusPill`
- **Use:** everywhere a lifecycle state renders (delivery, lot, approval, member, listing).
- **Props:** `status: string`, `tone?: 'success'|'warning'|'danger'|'info'|'neutral'`.
- **Rules:** text label always present (color is never the only signal — WCAG 1.4.1); uppercase 9–10px Inter 800 with 0.5 letter-spacing; tinted background at ~12–15% alpha of the semantic color. Map domain statuses through an explicit `STATUS_TONE` table — no ad-hoc color picks per screen.

### `SyncBadge`
- **Use:** top bar of every ERP screen (IA priority #3) and record-level sync state.
- **Props:** `state: 'synced'|'pending'|'failed'|'conflict'`, `count?`, `onPress?`.
- **Rules:** derives from `useKilimoStore.syncQueue` filtered by entity type; `pending` shows queued count; `failed` is tappable → retry affordance; never shows "Live"/"Real-time" wording (data is sync-based, not streamed).

### `AiSuggestionCard`
- See `docs/design/AI_INTERACTION_GUIDELINES.md` §4 — confidence states
  Grounded/Partial/Unverified, source chips, approval gate. Do not build
  until `rag-chat` exposes a confidence band (currently `hasKnowledge` only).

### `MemberPicker`
- **Use:** intake flows selecting a co-op member.
- **Props:** `members: CoOpMember[]`, `value?`, `onSelect`, `searchable`.
- **Rules:** search by name/member number/phone; shows Agro ID credit band + KYC state as separate chips (never merged — see brand kit identity-vs-credit rule); sample members carry `MFANO` badge and are selectable only in demo orgs.

### State components
- **`EmptyState`:** icon + one-line explanation + optional CTA. Copy must say *why* it's empty ("No deliveries recorded today"), not generic "Nothing here".
- **`ErrorState`:** error message + retry button; never a dead end.
- **`OfflineBanner`:** shown when `syncQueue.length > 0` or NetInfo offline; text like "3 records queued — will sync automatically".
- **`ConflictState` (future):** two-value diff + pick-a-side; do not build until a real conflict case exists in sync.

## 3. Cross-cutting rules

- **Honest-data rule:** every component that renders a status, count, or
  score must trace to a real store field. If a value is seeded/sample,
  the `MFANO`/`SAMPLE` badge travels with it (existing convention).
- **Two-surface parity:** web and mobile render the same entities with the
  same status vocabulary — only density/layout differs.
- **Accessibility:** WCAG 2.2 AA — status never color-only, touch targets
  ≥44px, focus order matches visual order on web.
