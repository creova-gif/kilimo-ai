# EAS build environment

`eas.json` no longer embeds service values. The `preview` and `production` profiles read
their variables from the matching EAS environment, so no placeholder can ship in a build.

Set these per environment before building (`eas env:create --environment preview`, repeat for `production`):

| Variable | Visibility | Notes |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | plain text | URL of the live backend project. Confirm which project is real and active first: `kilimo_ai` and `creova` were both paused at last check. |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | sensitive | Public anon/publishable key only. Never the service-role key. |
| `EXPO_PUBLIC_OPENWEATHER_API_KEY` | sensitive | Optional. Weather shows "data unavailable" without it. |

Without these, `getSupabase()` returns null and the app runs without a backend (demo mode only).
After changing a backend project, run `supabase migration list` to confirm migrations are applied.

## Sentry source-map upload

`eas.json` sets `SENTRY_DISABLE_AUTO_UPLOAD=true` for `preview` and `production`. Without a Sentry org and auth
token the Gradle upload step fails and the whole Android build errors out (build e33a8c34). To restore
source-map upload, configure `SENTRY_ORG`, `SENTRY_PROJECT` and `SENTRY_AUTH_TOKEN` (sensitive) in the EAS
environment and remove that flag.
