# Justin Mafie

**Founder & Principal Systems Architect, CREOVA · AI Infrastructure, Regulated Fintech & Sovereign Systems Engineering**  
Ontario, Canada · East Africa (Tanzania & Kenya)

I design and build deterministic AI infrastructure, offline-first financial and agricultural operating systems, developer compilers, and security-critical cloud platforms. My work focuses on environments where software must be **verifiable, auditable, resilient under constrained connectivity, and governed by explicit safety boundaries**.

---

## Core Engineering Specializations

| Discipline | Verified Architectural Capabilities | Primary Stack & Tooling |
| :--- | :--- | :--- |
| **AI Systems & Agent Infrastructure** | Deterministic state-machine agent runtimes, MCP JSON-RPC 2.0 servers, OS-level sandboxing (Linux Bubblewrap / macOS Seatbelt), SHA-256 flight-tape replay, multi-tenant `pgvector` RAG, PII scrubbing, golden evaluation suites | Python (`FastAPI`, `Pydantic v2`, `SQLAlchemy`, `PEFT/TRL`), TypeScript, Go, OpenAI / Anthropic / Gemini / Local Open-Weight Models |
| **Distributed Systems, Compilers & Developer Tooling** | Pratt parsers & tree-walking AST interpreters, dataset-to-OpenAPI/FastAPI code generators, AST client patchers, LSP/MCP daemons, TLA+ formal statechart verification | Python (stdlib-first zero-dependency engines), TypeScript, Node.js, Go, SQLite WAL, PostgreSQL 16 |
| **Fintech, AgTech & Regulated SaaS** | Double-entry ACID ledgers (`SELECT ... FOR UPDATE`), non-custodial mobile-money escrow (M-Pesa, Airtel Money, pawaPay), EUDR Sentinel-2 polygon compliance, PHIPA/PIPEDA privacy scrubbing, multi-terminal conflict resolution | React 19, Next.js 15/16, Expo / React Native, Supabase (PostgreSQL + RLS + Deno Edge Functions), Drizzle ORM |
| **Cloud, DevSecOps & Governance** | Multi-stage rootless containers, Terraform (GCP Cloud Run, AWS App Runner, Fly.io), CycloneDX 1.5 SBOM provenance, Sigstore Cosign keyless signing, SHA-pinned GitHub Actions, threat modeling & ADR governance | Docker, Terraform, GitHub Actions, Cloudflare Workers (Hono + D1), Google Cloud Platform, Gitleaks |

---

## Selected Public Engineering Work

### 1. [Keelway](https://github.com/creova-gif/keelway) — Deterministic Runtime for Governed AI Agents
- **Problem:** Enterprise teams deploying tool-calling AI agents lack deterministic replay, OS-level filesystem/network confinement, and cryptographic auditability when agents execute consequential actions.
- **Architecture:** A 12-state execution engine (`core/`) paired with a Governance Control Plane (`keelway/`), a 10-view React 19 developer studio (`dev-app/`), and zero-dependency Python, TypeScript, and Go SDKs (`sdk/`). Enforces Linux Bubblewrap and macOS Seatbelt sandboxes, human-approval gates, SHA-256 hash-chained SQLite flight tapes, CycloneDX 1.5 SBOM generation, and a 16-probe Golden Evaluation Suite.
- **Stack:** Python 3.11–3.14, FastAPI, React 19, Next.js 15, TypeScript, Go, Docker.
- **Status & Verification:** Active open-source flagship (`Apache-2.0`). Verified in CI across 280 test files (`pytest`, `go test -race`, Vitest, Playwright + `axe-core` WCAG 2.2 AA, Gitleaks, and wheel-isolated SBOM checks).

### 2. [Datapi (`api-gen`)](https://github.com/creova-gif/api-gen) — Dataset-to-FastAPI & Terraform Compiler
- **Problem:** Data and platform teams repeatedly hand-write boilerplate CRUD services, OpenAPI schemas, pagination/filtering logic, SDK clients, and cloud deployment manifests for structured datasets.
- **Architecture:** A zero-dependency Python CLI compiler (`datapi/`) that infers strict schemas and foreign-key relationships from raw CSV/JSON datasets, detects breaking vs. non-breaking schema drift (`datapi/diff.py`), AST-patches consumer code (`datapi/patcher.py`), and emits a complete FastAPI service with OpenAPI 3.1, API-key authentication, TypeScript & Python SDKs, test suites, non-root `Dockerfile`, and Terraform (GCP Cloud Run / AWS / Fly.io).
- **Stack:** Python 3.10–3.13, FastAPI, Pydantic v2, OpenAPI 3.1, Docker, Terraform.
- **Status & Verification:** Active open-source tool (`MIT`). CI dynamically compiles sample datasets into FastAPI services, runs the generated `pytest` suites, builds the Docker image, and verifies `/healthz`, auth rejection (`401`), and non-root execution (`uid != 0`).

### 3. [OpsGraph](https://github.com/creova-gif/opsgraph) — Deterministic Operations & Policy Drift Compiler
- **Problem:** Growing organizations accumulate operational SOPs, policies, and runbooks across disconnected documents with no automated way to detect coverage gaps, stale owners, or policy drift.
- **Architecture:** A zero-dependency Python engine (`resolver/`, `gap_engine/`, `store/`, `compiler/`, `guardian/`, `certificate/`) backed by a SQLite WAL approval ledger. Compiles unstructured operational artifacts into a canonical knowledge graph, evaluates phrase-boundary compliance rules, generates remediation plans, and issues cryptographic readiness certificates.
- **Stack:** Python 3.10–3.14 (stdlib + SQLite WAL), HTML/CSS Calibration Dashboard, optional Google Drive API adapter.
- **Status & Verification:** Active open-source engine (`Apache-2.0`). Verified across Python 3.10–3.14 with 16 `unittest` suites and CLI smoke gates.

### 4. [Daktari Agent](https://github.com/creova-gif/daktari-agent) — Clinical-Triage MCP Agent & 2G USSD Decision Support
- **Problem:** Rural dispensaries in East Africa operate under severe clinician shortages and intermittent 2G connectivity, requiring safe, protocol-grounded clinical decision support with strict human-in-the-loop escalation.
- **Architecture:** A 5-phase Model Context Protocol (MCP JSON-RPC 2.0 stdio/SSE) agent (`gauntlet_agent/`) featuring dynamic tool discovery, a prompt-injection shield and call-budget governor (`safety.py`), tri-agent clinical consensus (`consensus.py`), a 160-character 2G USSD/SMS state machine (`ussd_gateway.py`), and a dispensary queue simulator.
- **Stack:** Python 3.10–3.12, MCP JSON-RPC 2.0, React Native / Expo companion interface.
- **Status & Verification:** Research & decision-support reference architecture (`MIT`). Verified in CI across Python 3.10–3.12 via `./verify_all.sh` (32 unit tests, adversarial safety checks, and dispensary simulation suite).

### 5. [LughaLLM (`swahili-llm`)](https://github.com/creova-gif/swahili-llm) — Swahili AI Infrastructure, QLoRA Pipeline & USSD Gateway
- **Problem:** Over 200M Kiswahili speakers are underserved by general-purpose LLMs that tokenize agglutinative Bantu morphology inefficiently and lack 2G USSD delivery channels.
- **Architecture:** Combines a FastAPI inference and orchestration server (`lughallm/src/api/`), a stateful 2G USSD session engine (`ussd.py`), a SQLite micro-token billing ledger (`storage.py`), a QLoRA fine-tuning pipeline (`finetune_lora.py` for Llama-3-8B / Gemma-2-9B with offline dry-run verification), and a React + TypeScript web interface (`frontend/`).
- **Stack:** Python 3.10–3.12, FastAPI, PyTorch / HuggingFace PEFT & TRL, SQLite, React 18, TypeScript.
- **Status & Verification:** Active open-source research prototype (`MIT`). Verified in CI across Python 3.10–3.12 (9 unit test suites, package build verification, and offline benchmark harness).

---

## Selected Venture & Enterprise Case Studies (Private Repositories)

- **Kilimo AI (`creova-solutions/kilimo-ai`) — Offline-First Agricultural OS & EUDR Enterprise ERP:**
  - *Problem & Constraints:* East African coffee/maize cooperatives and smallholder farmers need offline-first cherry intake, tamper-evident scale receipts, EU Deforestation Regulation (EUDR 2023/1115) polygon verification, and automated mobile-money escrow under intermittent rural connectivity.
  - *Architecture & Validation:* Universal Expo / React Native + Enterprise ERP platform backed by Supabase PostgreSQL (26 RLS-enforced migrations, 13 Deno Edge Functions). Includes a TLA+ formally verified 90-minute agro-dealer PO auto-cascade (`KilimoSupplyEscrow.tla`), Copernicus Sentinel-2 deforestation audits, CHIRPS drought insurance triggers, and an executable verification harness (`control-kilimo`) with **80 Jest test suites (827 passing tests)**.
- **Kora & goPay (`creova-gif/kora-research`, `creova-solutions/gopay`) — East African Mobile-Money Reconciliation & Double-Entry Ledger:**
  - *Architecture & Validation:* Non-custodial cross-provider reconciliation prototype (`kora-research`, 6 ADRs, SHA-pinned CI, 12 test suites) and a Swahili-first fintech super-app (`gopay`) implementing an ACID double-entry PostgreSQL ledger (`SELECT ... FOR UPDATE`), GePG 12-digit control-number validation, NIDA NIN validation, and network-isolated Deno payment webhook tests (`--deny-net`).
- **Lugha (`creova-gif/swahili-code`) — Kiswahili-First Programming Language & Sovereign Developer Platform:**
  - *Architecture & Validation:* Zero-dependency Pratt parser, typed AST, step-bounded tree-walking interpreter, JavaScript transpiler (`lugha js`), JSON-RPC 2.0 LSP and MCP servers, and 21 native standard library modules. Verified by **25 test suites (185 passing tests)** across Ubuntu, macOS, and Windows (Python 3.10–3.13).
- **QualiBot (`Qualitracker/qualibot`) — Multi-Tenant Healthcare & ISO 15189 Laboratory RAG Platform:**
  - *Architecture & Validation:* FastAPI + PostgreSQL 16 (`pgvector`) multi-tenant retrieval engine with Microsoft Presidio PII anonymization, TOTP authentication, formal STRIDE threat modeling, 6 ADRs, and deterministic English/Kiswahili gold evaluation gates (`EVAL-GOLD-001`).

---

## Engineering Philosophy

1. **Verifiable Behavior Over Superficial Claims:** Every capability is backed by deterministic tests, executable verification harnesses, or formal state specifications (TLA+). Prototypes, simulations, and legal-hold gates are labeled explicitly in documentation and code.
2. **Security & Privacy by Design:** Fail-closed authentication, constant-time token comparison (`hmac.compare_digest`), Row-Level Security (RLS) at the database layer, pre-flight client PII scrubbing (PHIPA/PIPEDA), OS-level process sandboxing, and rootless containers.
3. **Zero-Dependency Core Engines Where Practical:** Core compilers, parsers, policy evaluators, and cryptographic audit tapes are built on standard-library primitives first to minimize supply-chain attack surface and guarantee offline reproducibility.
4. **Architecture Before Complexity:** Explicit domain boundaries, Architecture Decision Records (ADRs), OpenAPI/Zod contract-first code generation, and automated CI quality gates (`lint`, `typecheck`, `test`, `audit`, `build`).

---

## Consulting, Architecture & Technical Advisory

Through **CREOVA**, I partner with engineering organizations, founders, and enterprise teams on:

- **AI Systems & Agentic Infrastructure:** Designing governed tool-calling agents, MCP integrations, multi-tenant RAG pipelines, and deterministic evaluation harnesses.
- **Full-Stack & Offline-First Product Engineering:** End-to-end architecture and delivery of web, mobile (React Native / Expo), and backend platforms (Python/FastAPI, TypeScript/Node, PostgreSQL/Supabase).
- **Fintech, Payments & Compliance Engineering:** Double-entry ledger architecture, mobile-money & Stripe orchestration, EUDR traceability, and PHIPA/PIPEDA privacy engineering.
- **DevSecOps & Technical Due Diligence:** Repository hardening, CI/CD automation, container security, SBOM/provenance pipelines, and fractional CTO / Chief AI Officer advisory.
