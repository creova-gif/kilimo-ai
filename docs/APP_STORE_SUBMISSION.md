# App Store / Play Store submission checklist

Release-hardening state as of `enterprise-erp-dev`. Everything below marked
**[you]** requires credentials or store accounts only the owner can supply.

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

## Before `eas build --profile production` [you]

1. Unpause the Supabase project and confirm migrations:
   `supabase link --project-ref vwestumjbrpwlbsewupz && supabase migration list`
2. Set EAS environment variables for the **production** environment
   (`eas env:create --environment production --name … --visibility …`):
   - `EXPO_PUBLIC_SUPABASE_URL` (plain) — without it the app ships in
     demo mode with no backend.
   - `EXPO_PUBLIC_SUPABASE_ANON_KEY` (sensitive) — publishable key only,
     never service-role.
   - `EXPO_PUBLIC_OPENWEATHER_API_KEY` (sensitive, optional).
   - `EXPO_PUBLIC_SENTRY_DSN` (sensitive, optional) — currently unused;
     Sentry auto-upload is disabled.
3. Confirm `EXPO_PUBLIC_CREDIT_SCORE_ALLOW_REAL_DATA` is NOT set for
   production — the app ignores it there by design.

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
  notes to preempt rejection.
- **Beta path**: invite-only → TestFlight (iOS) + Play internal/closed
  track (Android) matches the `redeem-invite` + `beta-admin` backend flow.
  Do not submit for public review until backend activation is verified.

## Known pre-submission gaps

- Backend is dormant until `supabase db push` + function deploys succeed
  (project paused). A production build today would run demo-mode only.
- No crash reporting is active (Sentry DSN unset, auto-upload off).
- `submit.production` is intentionally empty — fill after store records
  exist.
