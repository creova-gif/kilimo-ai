# Teravyn Systems Website

Public marketing site for Teravyn Systems — Next.js 15 (App Router), React 19, plain CSS design tokens from `docs/brand/kilimo-tokens.json` (file name retained during the rebrand; see `config/branding/brand-registry.json`).

## Pages

| Route | Purpose |
|---|---|
| `/` | Homepage — product overview, trust principles |
| `/croppalm` | CropPalm farmer app product page |
| `/farmmantle` | FarmMantle cooperative ERP product page |
| `/pricing` | Pricing tiers + honest beta terms |
| `/about` | Mission, data policy, honesty commitments |

`/mkulima` and `/ushirika` are kept as redirects to their new routes.

## Design rules (inherited from the brand system)

- Dark canvas (`#080a08`), Instrument Serif display + Inter body
- **No fabricated claims** — sample/demo data is labeled MFANO; pending features say pending
- Mobile-money availability is footnoted as provider-dependent
- Copy follows `docs/design/AI_INTERACTION_GUIDELINES.md` honesty standards

## Develop

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static export of all routes
npm run typecheck
```

## Deploy

Static-friendly — deploys cleanly to Vercel, Netlify, or any Node host:

```bash
vercel --prod
```

No environment variables required for the marketing site (it makes no API calls).
