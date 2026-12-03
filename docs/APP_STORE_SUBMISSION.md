# App Store / Play Store submission checklist

Release-hardening state as of `dev` @ `cf4649a5`. Everything below marked
**[you]** requires credentials or store accounts only the owner can supply.

## Backend status (verified live)

- Supabase project `creova` (`vwestumjbrpwlbsewupz`) is **ACTIVE_HEALTHY**.
- All migrations applied — `supabase migration list` shows 0 diverged.
  26+ public tables incl. farm-ops, ERP ops, IoT, knowledge validation,
  outcome-metric views.
- 16 edge functions deployed and ACTIVE; JWT flags match `config.toml`.
- Secrets still needed (edge functions fail closed without them):
  `OPENAI_API_KEY` (rag-chat/openai-proxy), `PAWAPAY_API_TOKEN`
  (+ optional `PAWAPAY_CALLBACK_SIGNATURE_SECRET`),
  `SENTINEL_HUB_CLIENT_ID`/`SENTINEL_HUB_CLIENT_SECRET` (CDSE),
  `BETA_ADMIN_EMAILS`, `AFRICAS_TALKING_API_KEY`/`SENDER_ID`.
  Set with `supabase secrets set KEY=value`.
- PawaPay dashboard callback URL to register:
  `https://vwestumjbrpwlbsewupz.supabase.co/functions/v1/pawapay-webhook/<PAWAPAY_WEBHOOK_SECRET>`
  (secret already generated server-side).

## Build configuration (verified in repo)

- `app.json`: bundle IDs `com.jaymafie.kilimoai` (iOS + Android), version
  `1.0.0`, iOS `buildNumber` managed by `autoIncrement`, Android
  `versionCode` managed likewise, `usesNonExemptEncryption: false`,
  privacy manifest declares UserDefaults access (CA92.1 — AsyncStorage /
  Zustand persist).
- Permission strings are bilingual (Swahili) and match actual usage:
  camera + photo library (plant diagnosis), microphone (voice commands).
  No location permission is declared — the app does not use GPS.
- `eas.json`: `preview`/`production` set `SENTRY_DISABLE_AUTO_UPLOAD=true`
  so Android builds don't fail on missing Sentry auth. See
  `docs/EAS_ENVIRONMENT.md` to re-enable source maps.
- All expo plugin deps referenced in `app.json` exist in `package.json`.

## EAS environment (done)

Production env vars created on `@jaymafie/kilimo-ai`:

- `EXPO_PUBLIC_SUPABASE_URL` (plaintext)
- `EXPO_PUBLIC_SUPABASE_ANON_KEY` (sensitive — publishable key only)

Optional, still unset:

- `EXPO_PUBLIC_OPENWEATHER_API_KEY` (sensitive)
- `EXPO_PUBLIC_SENTRY_DSN` (sensitive) — currently unused; Sentry
  auto-upload is disabled.

Confirm `EXPO_PUBLIC_CREDIT_SCORE_ALLOW_REAL_DATA` is NOT set for
production — the app ignores it there by design.

## Before `eas build --profile production`

1. ~~Unpause Supabase + push migrations~~ — done.
2. ~~Set EAS env vars~~ — done (Supabase URL + anon key).
3. Set the remaining Supabase secrets above **before** the build so the
   shipped app doesn't hit unconfigured edge functions.
4. Sanity-check: `eas env:list --environment production`.

## Store submission [you]

- **App Store Connect**: create the app record, note `ascAppId`, then add
  to `eas.json` → `submit.production.ios`:
  `appleId`, `ascAppId`, `appleTeamId`. Review info: demo account
  credentials for the invite-only beta, notes that the app is
  invitation-gated.
- **Google Play**: create the app, generate a service-account key, add
  `submit.production.android.serviceAccountKeyPath` (keep the JSON
  outside the repo).
- **Privacy nutrition labels / App Privacy**: declare camera, photos,
  microphone usage; analytics (Sentry if enabled); no tracking, no data
  sold. Microphone is used only for voice commands — say so in review
  notes to preempt rejection. Farm data (plots, harvests, telemetry)
  syncs to the user's own Supabase rows under RLS — declare as
  user-generated agricultural data, not sold/shared.
- **Beta path**: invite-only → TestFlight (iOS) + Play internal/closed
  track (Android) matches the `redeem-invite` + `beta-admin` backend flow.
  Do not submit for public review until backend activation is verified.

## Known pre-submission gaps

- Edge-function secrets listed above are unset — AI chat, payouts,
  satellite stats, and SMS will fail closed until provided.
- No crash reporting is active (Sentry DSN unset, auto-upload off).
- `submit.production` is intentionally empty — fill after store records
  exist.
- `eas whoami` = `jaymafie` — confirm this is the intended Expo account
  for the store records.
