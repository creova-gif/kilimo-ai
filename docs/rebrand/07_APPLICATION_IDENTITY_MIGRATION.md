# 07 — Application Identity Migration

## What changed vs. what stayed

`app.json` is the boundary between display identity (renamed) and stable
application identity (preserved).

### Changed (layer 1)

| Field | Before | After |
|-------|--------|-------|
| `expo.name` | `Kilimo AI` | `RillField` |
| iOS/Android permission descriptions | Kilimo AI references | RillField (incl. Swahili copy) |

### Unchanged (layer 3)

| Field | Value | Reason |
|-------|-------|--------|
| `expo.slug` | `kilimo-ai` | EAS project linkage |
| `ios.bundleIdentifier` | `com.jaymafie.kilimoai` | Renaming orphans App Store listing + push creds |
| `android.package` | `com.jaymafie.kilimoai` | Renaming = a *new* Play Store app |
| `scheme` | `kilimoai` | Existing deep links would break |
| `extra.eas.projectId` | (unchanged) | EAS project binding |
| `owner` | `jaymafie` | EAS account |

## Practical consequence

- **Installed apps keep working.** An OTA/store update changes the *displayed*
  name to RillField; the app identity, data, and deep links are unaffected.
- **Store listings still say "Kilimo AI"** until the founder submits new
  metadata/screenshots — a deliberate, approval-gated step, not done here.
- Push-notification certificates, Sign in with Apple, Android signing keys
  all key off the preserved identifiers — all remain valid.

## Website routes

`/mkulima` and `/ushirika` remain live as redirects to `/rillfield` and
`/farmmantle`. `SITE_BASE_PATH=/kilimo-ai` in `next.config.mjs` is the GitHub
repo slug (unchanged — repo remote is not renamed per constraints).
