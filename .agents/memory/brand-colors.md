---
name: Brand color system
description: Single green primary token rules; old tokens that must never reappear
---

## Rule
One and only one primary green: `#2E6B3C` verdant-500 (`COLORS.brandPrimary` in `constants/colors.ts`, Rillstone migration). Shadow: `#0D2417` (`COLORS.brandShadow`).

**Why:** Previous codebase had 4+ competing greens (`#1A3B14`, `#2F5A27`, `#5DA035`, `#4B773E`, `#22d15a`) causing visual inconsistency. Consolidated onto the forest-green ramp in `constants/colors.ts` — never hardcode hex/rgba literals in app code; use `COLORS.*` tokens and `withAlpha()` for translucency.

## Old tokens — permanently retired
- `#22d15a` (former "Kilimo Green") → `#2E6F40` (`COLORS.brandPrimary`)
- `#1A3B14` → `#2E6F40`
- `rgba(26, 59, 20, ...)` → `withAlpha(COLORS.brandPrimary, ...)`
- `#5DA035` → `#2E6F40`
- `#2F5A27` / `#2E5A27` → `#2E6F40`
- `#4B773E` → `#2E6F40`
- `rgba(58, 141, 82, ...)` → `withAlpha(COLORS.brandPrimaryBright, ...)`
- `#3a8d52` (website green) → `#2E6F40`

## Light mode backgrounds
- Cream/ivory `#FAF7F0` / `#F2ECE0` → clean green-tinted `#F0FAF2` / `#E6F5EB`

## How to apply
- UI code: `useTheme()` → `colors.primary`, `colors.background`, `colors.card`, `colors.text`, `colors.textMute`, `colors.border`
- Non-UI modules (lib/, stores, scripts): import `COLORS` / `withAlpha` from `constants/colors.ts` — it has no React Native or store imports, so it is safe in Jest and Node contexts. `constants/Theme.ts` re-exports them for convenience.
- Token-only imports in `lib/` MUST use `constants/colors.ts`, never `constants/Theme.ts` (Theme pulls in `useKilimoStore` → AsyncStorage and breaks Jest/node).
- Partner brands are tokens too: `COLORS.whatsapp` (`#25D366`), `COLORS.mpesa` (`#00A54F`), `COLORS.mpesaDark` (`#007A3A`).
- `constants/FarmData.ts` nutrient color field uses `COLORS.brandPrimary`
- Exceptions: `lib/pdf/pnl.ts` keeps literal hex inside generated HTML/CSS strings for PDF export.
