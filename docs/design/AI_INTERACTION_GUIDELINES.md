# Kilimo AI — AI-Native Interaction & Agent Guidelines

Deliverable #7 of the brand/product program. This document formalizes how
Sankofa AI (and future agents) present intelligence across Mkulima, Ushirika,
and Soko — grounded in what `supabase/functions/rag-chat` and
`supabase/functions/_shared/aiPolicy.ts` **actually do today**, not aspirational
behavior.

## 1. What exists today (verified)

| Capability | Implementation | Evidence |
|---|---|---|
| Grounded agronomy Q&A | `rag-chat` edge function: query embedding → `match_knowledge` RPC (pgvector, threshold **0.7**, top **3**) → keyword `ilike` fallback → `knowledge_base` rows injected into system prompt | `supabase/functions/rag-chat/index.ts` |
| Provenance | Response returns `sources[]` = the exact retrieved rows (`title`, `category`) — **never model-self-reported citations** | same file, comment at L171 |
| Knowledge honesty | `hasKnowledge: false` when retrieval is empty — UI can say "no local guidance found" instead of bluffing | same |
| Chemical safety flag | `requiresProfessionalConfirmation` set when query matches `CHEMICAL_TERMS` — UI must surface "confirm with an agronomist" | same + `aiPolicy.ts` |
| Cost/abuse guardrails | Per-action daily limits (`chat`, `vision`, `transcribe`, `rag`), server-owned model allowlist, message count/char bounds, media size cap | `aiPolicy.ts` |
| Determinism lean | `temperature: 0.2`, `gpt-4o-mini` | rag-chat |
| Language | System prompt instructs Swahili-or-English mirroring the user | rag-chat |

**Not implemented (do not design as if live):** agentic write-actions,
auto-executed ERP mutations, predictive yield models, satellite/scouting
insights, multi-turn tool use. The approvals inbox (`public.approvals`) is
the *human-decision* counterpart — AI may *suggest*, humans decide.

## 2. Core principles

1. **Retrieved or nothing.** Every claim traces to a `knowledge_base` row or
   a real operational record. If `hasKnowledge` is false, say so.
2. **Suggestions are not actions.** AI output is advisory. Anything that
   mutates money, stock, compliance status, or member records requires a
   human decision — surfaced through the approvals queue, never auto-applied.
3. **Confidence is shown, not implied.** Retrieval quality (`match_threshold`,
   `hasKnowledge`, source count) maps to a visible confidence treatment.
4. **Provenance is clickable.** `sources[]` render as citations the farmer
   can open — title + category, matching what was actually retrieved.
5. **Chemical/agrochemical advice always carries the professional-confirmation
   flag** when `requiresProfessionalConfirmation` is true. No exceptions.
6. **Bilingual by default.** Match the user's language; never silently switch.
7. **Auditability.** AI interactions that lead to decisions should be
   referenceable (query + sources + outcome) for dispute review.

## 3. Visual language (maps to Paper + tokens)

| Element | Treatment |
|---|---|
| AI message bubble | `ai.suggestion` surface token (to be added per IA doc §6); never pure brand green — AI content must be visually distinct from verified operational data |
| Confidence | Three states only: **Grounded** (sources retrieved, threshold met), **Partial** (keyword fallback / thin sources), **Unverified** (`hasKnowledge: false`) — never a fake percentage |
| Sources | Mono-font citation chips (`Inter`/mono per tokens): `title · category`; tap → knowledge detail |
| Human-approval gate | `AiSuggestionCard` shows proposed action + "Requires approval" pill routing to `/enterprise/approvals` or member exception flow |
| Chemical flag | Warning-semantic banner: "Verify with a certified agronomist before application" |

## 4. Component spec — `AiSuggestionCard`

```
┌─────────────────────────────────────────┐
│ ✦ Sankofa suggestion          [GROUNDED]│
│ Short advisory text (2–4 lines max)     │
│ Sources: [Fall Armyworm mgmt · Pests]   │
│           [Soil testing guide · Soil]   │
│ ⚠ Confirm with agronomist (if flagged)  │
│ [Send for approval]  [Dismiss]          │
└─────────────────────────────────────────┘
```

States: `grounded` / `partial` / `unverified` / `pending-approval` /
`approved` / `declined`. Reuse `StatusPill` + `SyncBadge` conventions.

## 5. Agent action rules (when agents get write access)

Until agentic actions ship, these are the binding rules for any future
implementation:

- Every proposed mutation creates an `approvals` row (`kind` matching the
  domain: `payout_batch`, `eudr_lot_review`, `member_exception`, …) with
  `subject_type`/`subject_id` pointing at the target record.
- The agent **never** calls payment, payout, or compliance-signoff endpoints
  directly. It proposes; `required_role` gates who can approve.
- Decisions are immutable; reversals create new approval rows.
- Agent-proposed content must carry its evidence (sources or record refs)
  into the approval `summary` so the approver sees *why*.

## 6. Copy rules

- Never say "AI recommends" without sources or a confidence state.
- Never claim real-time data, live sensor feeds, or predictive accuracy
  that isn't implemented (see IA doc capability matrix).
- Sample/demo AI answers in marketing must be labeled `MFANO`.
- Error/empty states: "Sankofa couldn't find verified guidance for this —
  here's what to do instead" beats a generic failure.

## 7. Open implementation gaps

- `ai.suggestion` surface token + `SyncBadge`/`AiSuggestionCard` components
  (IA doc §6) — not yet in `kilimo-tokens.json`.
- No `confidence` field returned by `rag-chat` beyond `hasKnowledge` —
  consider exposing match score band (high/medium/low) server-side.
- No approval-creation path *from* AI suggestions yet — the
  `requestApproval()` producer exists; AI→approval wiring is the next step
  once a suggestion→action UX is designed.
- `CHEMICAL_TERMS` list lives in `aiPolicy.ts`; UI copy for the
  professional-confirmation flag should be reviewed with a local agronomist.
