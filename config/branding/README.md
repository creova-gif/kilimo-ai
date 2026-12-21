# Brand Registry — `config/branding/`

Single machine-readable source of truth for corporate and product identity.

**Status: PROVISIONAL.** Every name in `brand-registry.json` is a working
identity pending founder sign-off and trademark clearance
(`meta.approval.namingRegistryApproved: false`). "Rillstone" in particular has a
known potential conflict with an existing agtech business — treat it as a
configurable placeholder until cleared.

## Files

| File | Purpose |
|---|---|
| `brand-registry.json` | Corporate identity, all products (names, taglines, descriptions, legacy names, code surfaces, identifiers, localization keys, env branding). |
| `brand-registry.schema.json` | JSON Schema for the registry. Validate any edit before committing. |
| `legacy-aliases.json` | Old-name → working-identity alias map for backward compatibility, plus the explicit `doNotRename` identifier list. |

## The five naming layers — do not conflate

Renaming a **public product name** does not imply renaming anything else:

1. **Public-facing product names** — `products[].publicName` (RillField,
   FarmMantle, AgroNudge…). Changes here are display-only.
2. **Internal domain identifiers** — source symbols/paths (`useKilimoStore`,
   `lib/agroid/`). Safe to rename in code when convenient; no user impact.
3. **Stable application identifiers** — `com.jaymafie.kilimoai`, `kilimoai`
   scheme, `kilimo-ai` slug, and all `kilimo-*` AsyncStorage/SecureStore keys.
   Renaming these orphans existing installs' hydrated state and sessions.
   **Do not rename** without a migration + compatibility alias.
4. **Database identifiers** — `soko_listings`, `agro_ledger`, `agro_id`, etc.
   Renames require a real DB migration and are out of scope for this rebrand.
5. **Infrastructure identifiers** — Supabase project ref, EAS project/owner,
   edge-function names, env var names, webhook paths, repo name, `SITE_BASE_PATH`.
   **Do not rename.**

## Consuming the registry

User-facing code should resolve display names from this registry (or generated
output derived from it) instead of hard-coding product strings. Until apps are
wired to a loader, treat this as the canonical mapping reference for any string
edit. A loader can be as small as:

```ts
import registry from '../config/branding/brand-registry.json';
const appName = registry.products.find(p => p.productId === 'rillfield')!.publicName;
```

## Swahili-vs-brand caveat (critical)

`kilimo` (agriculture), `soko` (market), `ushirika` (cooperative), `mkulima`
(farmer) are **Swahili words**. Most lowercase occurrences in strings are
language, not brand. Only proper-noun usage ("Kilimo AI", the "Soko" product
surface, the "Ushirika" ERP name) is a brand surface. See
`docs/rebrand/02_LEGACY_BRAND_INVENTORY.md` for the classified audit.

## Environment-specific branding

`environmentBranding` holds per-env label suffix/banner flags so dev and
staging builds can be visually distinguished without changing product names.

## Validation

```bash
npx ajv-cli validate -s config/branding/brand-registry.schema.json \
  -d config/branding/brand-registry.json
```
