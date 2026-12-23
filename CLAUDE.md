# CLAUDE.md — kilimo-ai

Instructions for AI coding agents working in this repository.

## Project Overview

AgTech platform for East African farmers. React Native/Expo mobile app, Supabase backend. One of the most technically mature and actively hardened repos in the portfolio — a real anti-fabrication remediation sprint (10+ merged PRs) already removed fake "Live" map claims, a fake "Neural Link Active" AI header, and a fake device fleet, replacing them with honest demo-mode labels and real data wiring.

## Product Purpose

Give farmers real market listings, an income ledger (Agro Ledger), farmer profiles, and a Swahili-aware assistant — with an identity-verification flow (Agro ID) that is deliberately distinct from KYC (see Architecture below).

## Repository Structure

- `lib/offline.ts` — the real offline-sync implementation (Zustand store, `tasks`/`market_listings` tables). If you're asked to add offline sync, check here first — there is no separate `OfflineSyncService.ts`-style file in this repo; that pattern belongs to a different, unrelated proposal and does not match this codebase's actual sync architecture.
- `supabase/migrations/` — 31 versioned migrations exist here (verified applied via `supabase migration list` 2026-12-21). As of the last audit they had all been applied to the live database, but always verify with `supabase migration list` before assuming a new migration file is live — this repo previously had 11 migrations sitting unapplied in git for months while the app queried tables that didn't exist yet.
- `supabase/functions/verify-agro-id/` — deliberately public (`verify_jwt = false`). This is correct, not a bug — it's a public attestation endpoint returning only non-PII aggregate bands (e.g. "healthy"/"strong"), never raw financial amounts. Do not "fix" this by requiring auth.
- `supabase/config.toml` — has a comment explaining the verify_jwt default and the specific public exception. Read it before touching any function's auth config.

## Architecture — KYC vs. Agro ID Activation

These are two distinct flows sharing similar-sounding names. Do not conflate their state:

- **Home Activation** (`handleActivateHome → mintAgroId`): mints the Agro ID. Success is immediate; `pending` means a local retry state (offline/failed mint), not a review queue.
- **KYC** (`/verification/personal` or `/verification/business` → `submit-verification` edge function → `/verification/pending`): a real backend review process, roughly 24–48 hours.

If you touch either flow, do not let them share a status variable or UI copy — that ambiguity was a previously-identified real bug class in this codebase.

## Technology Stack

Expo/React Native, TypeScript, Supabase (Postgres, Auth, Edge Functions), pgvector for the RAG knowledge base.

## 🎨 Design & Architectural Guardrails (Permanent Memory)

Always follow the established architectural guidelines in [`.agents/memory/`](file:///Users/justinmafie/kilimo-ai-v1/.agents/memory/):

1. **Dual Target (Web & Mobile)**: Both targets must function properly. Test responsive layouts on mobile viewports and desktop web.
2. **Brand Colors**: Single primary green is `#2E6B3C` verdant-500 (`COLORS.brandPrimary`), shadow `#0D2417` verdant-900. Rillstone token set: `config/branding/rillstone-labs-tokens.json`. Never hardcode hex/rgba literals — use `COLORS.*` tokens from `constants/colors.ts` (pure, Jest-safe) or `constants/Theme.ts`, and `withAlpha()` for translucency. Do not introduce legacy tokens (`#22d15a` is retired).
3. **Typography**: Use `InstrumentSerif` for headlines and stats, paired with `Inter` for labels, body copy, and buttons.
4. **SVG Chart Imports**: Never import SVGs inline mid-component; place all chart and SVG imports at top of file to prevent bundler breaks.
5. **Web Hydration Gate**: Zustand persist hydration does not fire reliably on web. Ensure all hydration checks and `SplashScreen.hideAsync` include `Platform.OS` guards or timeouts.

## Development Workflow

`feature/* → main` — trunk-based. `dev` and `staging` were retired; `main` is protected, CI (`npm run lint`, `npm run typecheck`, `npm run test` via Jest, and `npx expo export --platform web --clear`) required to pass.

## Database

Real tables: `agro_ledger` (+ `agro_ledger_summary` view, `security_invoker`), `agro_profiles`, `farmer_profiles`, `market_listings`, `knowledge_base` (RAG, pgvector), `user_notifications`, `verification_requests`. RLS is enabled and real on every table with actual policies — this is not a scaffold-only repo.

## Security

- `leaked-password-protection` is disabled in Supabase Auth. Dashboard-only fix (Authentication → Policies) — no code change possible.
- The `vector` Postgres extension lives in the `extensions` schema, not `public` — if you add a new function using `vector` types, make sure `search_path` includes `extensions`.

## AI Agent Rules

- Before adding a new "Live"/"Active" status label anywhere, check whether the underlying data is actually real-time. This codebase has an explicit, hard-won anti-fabrication standard — don't regress it.
- Before writing a new offline-sync feature, read `lib/offline.ts` first.
- Confirm any new migration is actually applied via `supabase migration list`, not just present in the `migrations/` folder.

## Definition of Done

Tests (Jest + `control-kilimo` verification harness), ESLint, TypeScript (`tsc --noEmit`), and Expo web build pass. New tables have real RLS policies, not `ENABLE ROW LEVEL SECURITY` with zero policies. No new ambiguous shared status variables across distinct workflows.

## gstack (REQUIRED — global install)

**Before doing ANY work, verify gstack is installed:**

```bash
_GS=""
for _D in "${GSTACK_ROOT:-}" "$HOME/.claude/skills/gstack" "$HOME/.codex/skills/gstack" "$HOME/.factory/skills/gstack" "$HOME/.kiro/skills/gstack" "$HOME/.config/opencode/skills/gstack" "$HOME/.slate/skills/gstack" "$HOME/.cursor/skills/gstack" "$HOME/.openclaw/skills/gstack" "$HOME/.hermes/skills/gstack" "$HOME/.gbrain/skills/gstack" "$HOME/.copilot/skills/gstack" "$HOME/.gemini/antigravity-cli/skills/gstack" "$HOME/.gstack/repos/gstack"; do
  [ -z "$_GS" ] && [ -n "$_D" ] && [ -d "$_D/bin" ] && _GS="$_D"
done
[ -n "$_GS" ] && echo "GSTACK_OK: $_GS" || echo "GSTACK_MISSING"
```

If GSTACK_MISSING: STOP. Do not proceed. Tell the user:

> gstack is required for all AI-assisted work in this repo.
> Install it:
> ```bash
> git clone --depth 1 https://github.com/garrytan/gstack.git ~/.claude/skills/gstack
> cd ~/.claude/skills/gstack && ./setup --team
> ```
> Then restart your AI coding tool.

Do not skip skills, ignore gstack errors, or work around missing gstack.

Using gstack skills: After install, skills like /qa, /ship, /review, /investigate,
and /browse are available. Use /browse for all web browsing (Aside first, the bundled gstack browser as fallback).
Use the resolved install path above for gstack file paths
(default: ~/.claude/skills/gstack).
