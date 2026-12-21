# Teravyn OS — Operating System Index

Living index for the Teravyn Labs operating blueprint (see
[`docs/strategy/TERAVYN_READINESS_AUDIT.md`](../strategy/TERAVYN_READINESS_AUDIT.md)).

**Anti-slop rule:** sections get a document only when they contain real,
verified content. An empty folder or a placeholder page is worse than no page.
Each entry below lists the canonical doc(s) that already exist; new docs are
added under `docs/teravyn-os/NN-slug.md` as they are written.

Status key: ✅ documented · 🟡 partial · 🔴 not started

| # | Area | Status | Canonical docs / next action |
|---|---|---|---|
| 00 | Master Company Strategy | 🟡 | This audit + `docs/strategy/*`; needs single-page strategy doc |
| 01 | Corporate Governance | 🔴 | Legal counsel — IP assignment, entity structure (audit §20) |
| 02 | Startup Launch Plan | 🟡 | Audit §22 execution plan; needs week-by-week tracker |
| 03 | Product Strategy & Management | 🟡 | `docs/strategy/KILIMO_AI_*`; product naming pending PR #155 clearance |
| 04 | Engineering Operating System | ✅ | `CLAUDE.md`, `AGENTS.md`, `.agents/skills/`, gstack workflows |
| 05 | Software Architecture | ✅ | `docs/architecture/MONOREPO_TARGET_ARCHITECTURE.md` |
| 06 | Cloud & DevOps | 🟡 | `docs/EAS_ENVIRONMENT.md`; EAS env vars + `EXPO_TOKEN` secret pending |
| 07 | AI & Intelligence Engineering | 🟡 | `supabase/functions/rag-chat/`; needs eval + provenance pipeline |
| 08 | IoT & Hardware Engineering | 🟡 | `lib/iot/*`; simulation-only, honestly labeled; no fleet |
| 09 | Fleet & Device Operations | 🔴 | Fleet console spec in audit §5.2; not built |
| 10 | Agricultural Research | 🔴 | Teravyn Labs programs (audit §16); no docs yet |
| 11 | Data Governance & Security | 🟡 | RLS everywhere + credit legal hold (`docs/CREDIT_SCORE_ACTIVATION.md`); needs data-processing agreements template |
| 12 | Product Design & Design Systems | ✅ | Paper kit `01M7WK7WPJ9557Q2NYB3XXEJBZ` (pages 00–13) + `docs/brand/` |
| 13 | Quality Assurance | 🟡 | Jest 845 tests + CI green; needs release-candidate checklist |
| 14 | Go-to-Market | 🔴 | Audit §8 phases; needs pilot recruitment plan |
| 15 | Sales Operations | 🔴 | Pipeline defined in audit §9; needs CRM setup |
| 16 | Marketing & Communications | 🟡 | `website/` rebuild on `feat/marketing-site`; launch copy drafted in Paper p13 |
| 17 | Revenue & Pricing | 🔴 | Hypotheses in audit §10; needs pricing page validation |
| 18 | Customer Success | 🔴 | Not started |
| 19 | Customer Support | 🔴 | SLAs proposed audit §11; no help desk yet |
| 20 | Implementation & Field Operations | 🔴 | Pilot structure defined audit §8; no field team yet |
| 21 | East Africa Pilot Program | 🔴 | 5 pilot archetypes defined; zero signed |
| 22 | Partnerships & Institutional Relations | 🔴 | Cultivator deadline Jan 10 is first action |
| 23 | Financial Management | 🔴 | External accountant needed |
| 24 | Fundraising & Investor Relations | 🟡 | Data room structure defined audit §19; needs population |
| 25 | Accelerator & Incubator Strategy | 🟡 | Program list audit §18; applications not started |
| 26 | Legal, Compliance & Insurance | 🟡 | Type-approval + cross-border data rules identified; counsel needed |
| 27 | People & Talent | 🔴 | Core team defined audit §21 |
| 28 | Procurement & Hardware Supply Chain | 🔴 | Software-first strategy audit §5.2 |
| 29 | Business Continuity & Risk | 🔴 | Not started |
| 30 | Metrics, Reviews & Performance | 🔴 | Pilot targets defined audit §8; no dashboard |

## Engineering standards (no-slop contract)

Binding for all Teravyn work, consistent with existing repo guardrails
(`CLAUDE.md`, `docs/adr/ADR-0001-anti-fabrication-standard.md`):

1. **No fabricated data.** Missing telemetry stays missing — never rendered as
   a real measurement. Demo/sample data carries the DEMO marker.
2. **No hardcoded values where tokens exist.** `COLORS.*` / `withAlpha()` in
   app code; `color.surface` tokens in `website/`; Paper kit tokens in design.
   New literals require justification in review.
3. **No dead scaffolding.** Don't create empty folders, placeholder pages, or
   "coming soon" surfaces. Build the thin real thing or don't build it.
4. **No speculative architecture.** No new services, tables, or abstractions
   without a current consumer. The monorepo target is direction, not a rewrite
   mandate.
5. **Verify before claiming.** Status claims in docs must cite how they were
   verified (command, dashboard, file). Stale claims get updated, not repeated.
6. **Definition of done is the repo's:** typecheck + lint (`--max-warnings 0`)
   + Jest + `expo export --platform web`, plus real RLS policies on new tables.
