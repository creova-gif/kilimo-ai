# gstack for Antigravity & Gemini

This repository ports Garry Tan's **gstack** (`garrytan/gstack`) framework directly into Antigravity skills and agent definitions.

gstack structures an AI coding assistant into a specialized engineering organization with distinct lifecycle roles:

```
[Office Hours / Product Rethink]
             │
             ▼
[Plan Reviews: CEO + Eng + Design + DevEx]
             │
             ▼
[Implementation & Code Review]
             │
             ▼
[Automated QA Testing: Headless Browser / MCP]
             │
             ▼
[Security Guardrails & Release / Ship]
```

---

## 👥 Core Agent Roles

Agent definitions are located in `.github/agents/`:

| Agent Definition | Role | Primary Responsibility |
| :--- | :--- | :--- |
| [`gstack-office-hours.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-office-hours.agent.md) | **YC Office Hours Partner** | Forces demand reality, validates the narrowest wedge, outputs design docs before code. |
| [`gstack-ceo.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-ceo.agent.md) | **CEO / Founder Mode** | Scope expansion or surgical reduction, seeks 10-star product potential. |
| [`gstack-eng-manager.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-eng-manager.agent.md) | **Engineering Manager** | Locks in system architecture, data flow, failure recovery, migration strategy. |
| [`gstack-designer.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-designer.agent.md) | **Lead Product Designer** | Eliminates generic AI slop, audits spacing rhythm, typography, WCAG AA contrast. |
| [`gstack-qa.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-qa.agent.md) | **QA Lead** | Automated browser testing with `chrome-devtools-mcp` or gstack browse daemon. |
| [`gstack-reviewer.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-reviewer.agent.md) | **Senior Staff Reviewer** | Diff scrutiny against base branch, regression checks, N+1 query detection. |
| [`gstack-security.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-security.agent.md) | **Security Officer** | Enforces directory freeze, blocks destructive CLI commands, STRIDE audits. |
| [`gstack-ship.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-ship.agent.md) | **Release Engineer** | Runs test suites, updates changelogs, bumps version numbers, drafts clean PRs. |
| [`gstack-investigator.agent.md`](file:///Users/justinmafie/kilimo-ai-v1/.github/agents/gstack-investigator.agent.md) | **Root Cause Debugger** | 4-phase scientific investigation (no guessing fixes without proving root cause). |

---

## 🛠️ Ported Antigravity Skills

All 51 skills are installed under [`.agents/skills/`](file:///Users/justinmafie/kilimo-ai-v1/.agents/skills/):

### 1. Strategy & Planning
- `office-hours`: YC Office Hours interactive session (Startup or Builder mode).
- `plan-ceo-review`: CEO review focusing on ambition and product leverage.
- `plan-eng-review`: Engineering Manager review focusing on architecture and reliability.
- `plan-design-review`: UX and interaction state review.
- `plan-devex-review`: Developer experience, developer ergonomic review.
- `plan-tune`: Self-tuning sensitivity adjustment.
- `autoplan`: Automatically cascades requirements through CEO, Design, and Eng reviews.

### 2. Autonomous QA & Browser Automation
- `qa`: Systematic QA test and iterative atomic bug fixer.
- `qa-only`: Report-only QA audit with before/after scoring.
- `browse`: Headless browser automation (navigate, click, fill, screenshot, accessibility tree).
- `scrape`: Automated page scraping and DOM extraction.
- `open-gstack-browser`: Connects interactive Chromium session.
- `setup-browser-cookies`: Syncs session cookies to browser automation.
- `ios-qa`, `ios-fix`, `ios-clean`, `ios-sync`, `ios-design-review`: Native iOS testing workflows.

### 3. Review, Security & Safety
- `review`: Pre-landing PR review against base branch diffs.
- `guard`: Full safety mode combining `/careful` and `/freeze`.
- `careful`: Intercepts destructive commands (`rm -rf`, `DROP TABLE`, force push).
- `freeze` / `unfreeze`: Directory-scoped edit boundary locks.
- `cso`: Chief Security Officer deep infrastructure audit.
- `health`: Quality dashboard wrapping typecheckers, linters, and tests.

### 4. Design & Frontend
- `design-consultation`: Discovery and aesthetic landscape research.
- `design-html`: Standalone HTML prototype generator.
- `design-review`: Pixel and rhythm visual review.
- `design-shotgun`: Multiple design variation generator.

### 5. Release & Operations
- `ship`: PR preparation, branch validation, test runs, and clean PR generation.
- `land-and-deploy`: PR landing and post-deployment health check.
- `landing-report`: Workspace-aware deployment dashboard.
- `setup-deploy`: Deployment target configuration.
- `canary`: Post-deploy monitoring for uncaught runtime errors.

### 6. Investigation & Context Management
- `investigate`: Systematic root-cause debugging.
- `retro`: Engineering retrospective and learning synthesis.
- `learn`: Project learnings and anti-pattern repository.
- `context-save` / `context-restore`: Multi-turn state checkpointing.
- `make-pdf`: Markdown to PDF document renderer.

---

## ⚡ Tool Compatibility in Antigravity

| Claude Code Tool | Antigravity / Gemini Equivalent | Usage |
| :--- | :--- | :--- |
| `AskUserQuestion` | `ask_question` | Renders interactive structured modal questions with selectable options. |
| `Bash` | `run_command` | Sandboxed execution of CLI scripts, tests, and git commands. |
| `Read` | `read_file` | Precise file reading with byte and line ranges. |
| `Write` | `write_file` | File creation and updates. |
| `Edit` | `edit_file` | Exact text replacement blocks. |
| `WebSearch` | `search_web` | Real-time web queries and documentation lookup. |
| `Agent` | `invoke_subagent` | Spawns background worker agents or peer delegates. |
| Headless Browser | `chrome-devtools-mcp` | Direct DevTools inspection, click, screenshot, console logs. |
