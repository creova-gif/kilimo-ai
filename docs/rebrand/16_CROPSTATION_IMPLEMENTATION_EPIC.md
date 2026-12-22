# 16 — CropStation Implementation Epic (draft for approval)

Status: **approved — founder sign-off received 2026-12-22** (per doc 12 §5).
Date: 2026-12-21.

Registry definition: *"Planned desktop workstation for high-throughput
cooperative and enterprise operations. No Electron/Tauri/native desktop
codebase exists in this repository."* (`status: not_implemented`)

## 1. What CropStation is for

High-throughput desk work that is painful on the RillField mobile app and
the FarmMantle web ERP:

- Commodity **intake/weighing lines** — a scale operator processing a queue
  of farmers at intake season; seconds-per-transaction matters.
- **Bulk data entry** — member registration days, backfilled records,
  CSV/paper transcription.
- **Print-and-go** workflows — intake receipts, weighbridge slips,
  waybills, lot labels.
- **Wallboard/ops screens** — always-on dashboards in the co-op office.

It is a *workstation* product, not a second ERP: FarmMantle remains the
system of record; CropStation is the fast local front-end to the same
Supabase backend.

## 2. Framework choice — proposal

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| **Tauri 2 + React** | Small binaries (~10 MB), native menus, Rust core for serial/USB device I/O, reuse of `website/` React components | Rust on the device boundary is a new skill surface | **Recommended** |
| Electron + React | Familiar, huge ecosystem | ~150 MB binaries, heavier RAM; serial support fine but the app is mostly local I/O — Tauri's Rust edge process fits better | Viable fallback |
| Extend Expo/RN desktop targets | One codebase | RN-Windows/macOS ecosystem thin for serial devices; mixing mobile and workstation UX harms both | Rejected |
| Native (Swift/WinUI) | Best perf | Two codebases, highest cost | Rejected for v1 |

**Proposal: Tauri 2 shell + React front-end (shared components with
`website/` and FarmMantle where practical) + Rust sidecar for device I/O.**
Confirm target OS mix before v1 — macOS first if co-op offices allow,
Windows build second.

## 3. Offline model

Same doctrine as RillField (`lib/offline.ts`, Zustand + outbox) but
stronger local storage:

- **SQLite via `tauri-plugin-sql`** (or sqlcipher if receipts carry PII) —
  the workstation is the queue: intake must keep running with the internet
  down for a whole market day.
- **Outbox table** synced to Supabase on connectivity return; conflict
  policy last-write-wins for telemetry, **manual review flag** for
  financial/contract records (same split the ERP uses).
- Idempotent mutation IDs server-side (already the pattern in
  `supabase/functions/`), so a sync replay never double-counts an intake
  or a payout.

## 4. Equipment integration

| Device | Interface | Notes |
|---|---|---|
| Platform/indicator scales | RS-232/USB-serial | `serialport` in the Rust sidecar; weight-stable handshake before commit |
| Receipt printers | ESC/POS USB or network | Draft receipt templates live in the brand token system |
| QR/barcode scanners | HID keyboard-wedge | Zero driver work; scans map to existing waybill/badge IDs |
| NFC/badge readers (Agro-ID) | PC/SC or HID | Phase 2 — physical badge tap for farmer lookup |

All device I/O stays in the sidecar behind a small command/telemetry IPC
channel; the React UI never talks to ports directly, keeping the UI
portable to the web ERP later (WebSerial covers scanners on Chrome as a
degraded path).

## 5. Workstreams (proposed)

1. **WS0 spike** — Tauri shell + serial read loop against a test scale or
   emulated port; prove weight-stable capture. ~1 sprint.
2. **WS1 intake flow** — farmer lookup (Agro-ID), commodity select,
   weigh capture, queue, receipt print. Offline-capable end to end.
3. **WS2 sync** — outbox + idempotent server mutation for intake records;
   replay + conflict flags.
4. **WS3 bulk entry** — member/record grids with keyboard-first entry.
5. **WS4 wallboard** — read-only ops display (reuses FarmMantle queries).
6. **WS5 hardening** — print layouts, scanner edge cases, Windows build,
   signing/notarization + auto-update (Tauri updater, releases signed on
   the existing self-hosted runner).

## 6. Non-goals (v1)

- No second auth system — same Supabase Auth + RLS as everything else.
- No local system of record — SQLite is a cache/outbox, never truth.
- No new product names or public claims until trademark clearance lands.

## 7. Open questions for founder

- Target OS mix for first co-ops (macOS-only v1 acceptable?)
- Which scale indicator models are actually in the field (protocol varies)
- Is CropStation staffed from the FarmMantle team or a separate lane?
