# 04 — Product Naming Registry

Human-readable mirror of `config/branding/brand-registry.json`. The JSON file is
authoritative; this document is the review copy. **All names provisional** —
`namingRegistryApproved: false`.

## Corporate

| | |
|---|---|
| Working name | **Teravyn Systems** (short: Teravyn) |
| Status | provisional — **conflict flagged** with existing agtech business; no trademark clearance |
| Positioning | Built in North America. Validated in East Africa. Designed for global agriculture. |
| Legacy | Kilimo AI / KilimoAI / Kilimo AI Platform / Kilimo Enterprise |

## Products

| Working identity | `productId` | Replaces | Function | Implementation |
|---|---|---|---|---|
| **CropPalm** | `croppalm` | Kilimo / Mkulima | Farmer mobile app | implemented |
| **FarmMantle** | `farmmantle` | Ushirika, Kilimo Enterprise | Agricultural ERP | implemented |
| **CropStation** | `cropstation` | (Desktop application) | Desktop workstation | **not implemented** — no desktop code exists; separate epic required |
| **AgroNudge** | `agronudge` | Sankofa AI | Agricultural AI infrastructure | implemented |
| **FurrowSignal** | `furrowsignal` | IoT systems | Equipment & IoT | partially implemented |
| **LotSpoke** | `lotspoke` | Traceability systems | Supply-chain traceability | partially implemented |
| **PlotBadge** | `plotbadge` | Agro-ID / AgroID | Agricultural identity | implemented |
| **CropStall** | `cropstall` | Soko | Marketplace | implemented |
| **FurrowMap** | `furrowmap` | Geospatial systems | Geospatial intelligence | partially implemented |
| **Teravyn Labs** | `teravyn-labs` | Research initiative | Applied R&D | planned |

`productId` values are stable internal identifiers — they do not change with
public-name decisions and are the key apps should use to look up branding.

## Module ↔ product map (where each product lives today)

| Product | Code surface |
|---|---|
| CropPalm | `app/` (tabs, onboarding, crop-library, field, verification), `store/useKilimoStore`, `lib/offline`, `hooks/` |
| FarmMantle | `app/enterprise/`, `app/wallet-admin/`, `lib/enterprise/`, `components/enterprise/`, `store/useEnterpriseStore`, `store/useWalletAdminStore`, `website/app/ushirika` |
| AgroNudge | `lib/ai/`, `lib/ai.ts`, `lib/agri-ai.ts`, `lib/ai-demo.ts`, `lib/knowledge/`, `app/ai-admin.tsx`, `components/voice/`, `rag-chat`/`openai-proxy` functions |
| FurrowSignal | `lib/iot/`, `lib/hardware/`, `components/iot/`, `lib/irrigation-pilot/`, `iot-ingest` function |
| LotSpoke | `lib/enterprise/lotSync.ts`, `app/enterprise/lots.tsx`, `components/waybill/`, `eudr_lots` migration |
| PlotBadge | `app/agroid/`, `lib/agroid/`, `components/agroid/`, `lib/credit/`, `mint-agro-id`/`verify-agro-id`/`submit-verification` functions, `agro_*` tables |
| CropStall | `app/soko/`, `lib/soko/`, `lib/marketplace/`, `lib/escrow/`, `components/escrow/`, `store/useSokoStore`, `soko_*` tables |
| FurrowMap | `app/field/`, maps components, `copernicus-statistics` function, `lib/farmtwin/` |
| Teravyn Labs | `simulations/`, `docs/experiments/`, `docs/presentations/` |

## Name-clearance status

| Name | Clearance | Note |
|---|---|---|
| Teravyn (Systems) | ❌ conflict flagged | Existing agtech business uses similar name — highest-risk item |
| CropPalm, FarmMantle, CropStation, AgroNudge, FurrowSignal, LotSpoke, PlotBadge, CropStall, FurrowMap, Teravyn Labs | ⚠️ unchecked | No trademark searches performed; all working names |

## Renaming policy reminder

Changing `publicName` changes **display strings only**. `productId`, bundle
IDs, storage keys, DB tables, edge functions, repo name and env vars are
separate layers governed by `namingLayers` in the registry — each with its own
rename policy. See `config/branding/README.md`.
