# CREOVA Shared Engineering & Governance Standard

This document defines the canonical engineering, security, documentation, and verification baseline across all CREOVA repositories (`creova-gif`, `creova-solutions`, `creova-studios`, and `Qualitracker`). It governs human contributors and AI engineering agents (**Antigravity, Claude Code, Cursor, Devin, and GStack**).

---

## 1. Engineering Decision Hierarchy

When making technical decisions or resolving conflicts between tools, follow this strict precedence order:

1. **Verified Repository State:** What actually compiles, passes tests, and runs in the repository today.
2. **Approved Architecture Decision Records (`docs/adr/`):** Documented architectural invariants, statecharts (`*.tla`), and threat models.
3. **Project-Specific Contracts (`CLAUDE.md`, `AGENTS.md`, `.ai/project.yaml`):** Repository-scoped branch rules, legal holds, and verification commands.
4. **CREOVA Shared Engineering Standard (this document):** Cross-portfolio baseline requirements.
5. **Tool-Specific Defaults:** Generic agent or framework heuristics.

**Non-Negotiable Agent Rule:** No AI agent may silently override an existing ADR, weaken a security gate, remove working functionality, commit fabricated badges/metrics, or push directly to protected branches outside approved scope.

---

## 2. Repository Structure & Hygiene Baseline

Every active repository must maintain:

- `README.md` — Accurate entry point, architecture overview, exact setup/verification commands, and explicit `Current Implementation Status` (distinguishing production, MVP, simulation, and planned scope).
- `LICENSE` — Explicit open-source (`Apache-2.0` / `MIT`) or proprietary (`All Rights Reserved`) license matching `package.json` / `pyproject.toml`.
- `SECURITY.md` — Vulnerability disclosure policy, supported versions, and documented trust boundaries.
- `CONTRIBUTING.md` & `CODE_OF_CONDUCT.md` — Contribution workflow, branch hygiene, and verification gates.
- `CHANGELOG.md` — Chronological record of verified engineering milestones and security errata.
- `.env.example` — Complete template of required environment variables, strictly separating public client variables from server-only secrets.
- `.github/workflows/` — Automated CI executing linting, static type checking, unit/integration tests, dependency/secret audits, and build verification.

### Prohibited Repository Bloat
Never commit the following to version control (enforce via `.gitignore`):
- Scratch/IDE paste directories (`attached_assets/`, `.replit`, `replit.nix`, `*_extracted/`, `*.zip`, `*.tar.gz`).
- Build outputs (`dist/`, `build/`, `web-build/`, `.expo/`, `.next/`).
- Multiple conflicting package-manager lockfiles in the same directory (choose exactly one of `package-lock.json`, `pnpm-lock.yaml`, or `bun.lock`).

---

## 3. Code Quality, Testing & Formal Verification

1. **Static Analysis & Type Safety:**
   - TypeScript repositories must pass `tsc --noEmit` with zero errors and ESLint with zero errors.
   - Python repositories must pass `python3 -m compileall` and `ruff check`.
   - Use exhaustive `never` checks on discriminated unions and place imports at the top of modules.
2. **Deterministic Testing:**
   - Every domain module requires deterministic unit and negative-path tests that run offline without live third-party network calls.
   - High-consequence state machines (escrow lifecycles, double-entry ledgers, multi-dealer order cascades) should be modeled and verified with formal statecharts (`TLA+` / `tlc`) and replayed in integration tests.
3. **User-POV Verification Harness:**
   - Flagship applications must maintain a project-local verification skill (`.cursor/skills/verify-<app>/` and `.agents/skills/verify-<app>/`) that drives real screens/endpoints and captures UI + state proof artifacts.

---

## 4. Security-First Baseline

1. **Zero Hardcoded Secrets or Fallbacks:**
   - Never provide default fallback strings for authentication secrets, HMAC keys, or API tokens (e.g., `os.environ.get("SECRET", "default")` is forbidden; fail closed if unset).
   - Never prefix server API keys (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `SERVICE_ROLE_KEY`) with client-bundled prefixes (`EXPO_PUBLIC_`, `NEXT_PUBLIC_`, `VITE_`).
2. **Authentication & Authorization:**
   - Use constant-time comparisons (`hmac.compare_digest` / `crypto.timingSafeEqual`) for webhook signatures and bearer tokens.
   - Enforce database Row-Level Security (RLS) on all multi-tenant tables.
3. **CI/CD Supply-Chain Security:**
   - Pin official GitHub Actions to verified major tags (`@v4`) or full 40-character commit SHAs—never unverified tags (`@v7`).
   - Run automated dependency auditing (`npm audit --omit=dev --audit-level=critical` or `pip-audit`) in CI.
   - Run containers as a non-root `USER` in all `Dockerfile` definitions.

---

## 5. Definition of Done (DoD)

A task, bugfix, or feature is **Done** only when:
1. All code compiles and typechecks (`0` errors).
2. Linter passes on all modified files (`0` errors).
3. Automated unit, integration, and verification-harness suites pass (`100%` green).
4. `README.md`, `CHANGELOG.md`, and ADRs/feature maps reflect the actual implementation without exaggeration.
5. Working tree is clean (`git status -s`) with zero untracked scratch artifacts.
