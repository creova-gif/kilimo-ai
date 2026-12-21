# 08 — Design System Integration

> Phase 5 scope: prepare the codebase for the forthcoming corporate
> multi-product design system. No final logos or visual identities are
> invented here — temporary assets remain clearly labeled.

## Token state (already consolidated before this migration)

- `constants/colors.ts` — pure, Jest-safe token module. Primary
  `COLORS.brandPrimary = #2E6F40`, shadow `#0a3d18`. **No hex literals may be
  hardcoded** — components must consume `COLORS.*` / `Theme.ts` and
  `withAlpha()`.
- `constants/Theme.ts` — semantic theme over the color primitives.
- `docs/brand/kilimo-tokens.json` (v1.1.0) — machine-readable tokens incl.
  `color.surface` group; consumed by `website/app/globals.css` as its source
  of truth. (Filename retains `kilimo` during the transition.)
- Typography tokens: `InstrumentSerif` (headlines/stats) + `Inter` (body),
  enforced in both app and website.

## What the registry adds for the design system

`config/branding/brand-registry.json` defines, per product, the fields the
future design system will key off: `id`, `displayName`, `tagline`,
`themeKey` placeholder, `assetKeys` (logo/icon references — placeholders
until approved brand assets are provided). Because product theming hangs off
`id`, the palette can move under each product without touching display code.

## Requirements the design system must satisfy (from the brief)

- Light **and** dark mode, mobile + desktop + responsive web
- Low-end Android + low-bandwidth environments
- Outdoor high-contrast agricultural use
- Accessibility — WCAG contrast targets (see doc 09); the marketing palette
  already documents two below-AA combinations as usage restrictions

## Deferred

- Product-level theme overrides (per-product accent on top of shared tokens)
  — blocked on the approved corporate brand kit.
- Logo/icon assets — remain clearly-labeled temporary placeholders.
- Renaming `kilimo-tokens.json` — tracked in doc 12 (filename is an internal
  reference; renaming is cosmetic and deferred to the final naming registry).
