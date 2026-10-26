# Irrigation Pilot Emulator Accessibility Receipt

**Date:** October 26, 2026  
**Branch and baseline:** `creova-gif/gstack-repository` at `6bfc951`  
**Scope:** Local Android emulator evidence only. This is not preview-APK, physical-device, release, agronomic, or Product Truth Reviewer evidence.

## Target and runtime

| Item | Recorded value |
| --- | --- |
| AVD | Pixel 8 Pro (`Pixel_8_Pro`) |
| Emulator model | `sdk_gphone16k_arm64` |
| Android | Android 17 / API 37 |
| Build fingerprint | `google/sdk_gphone16k_arm64/emu64a16k:17/CP41.260828.004.A7/16296984:user/dev-keys` |
| Expo Go | `54.0.8` |
| TalkBack | `17.0.0.889642762` |
| Default viewport | 1344 x 2992 at 480 dpi, approximately 448 dp wide |
| Compact viewport | 1080 x 2400 at 480 dpi, 360 dp wide |
| Text scale | Android `font_scale=2.0` |
| Reduced motion | Window, transition, and animator duration scales set to `0` |

## Observed passes

- Direct deep-link entry rendered `/irrigation-pilot` in Expo Go and retained the fail-closed `approval_pending` boundary. No fresh evaluation was available.
- At 200% text scale, the English blocking state and the English and Kiswahili pre-recorded replay reflowed into one vertically scrollable surface without observed horizontal clipping at approximately 448 dp.
- At 360 dp and 200% text scale, the Kiswahili header, language action, trust rail, and replay content reflowed vertically while Android animation scales were zero.
- TalkBack was enabled and bound with spoken, haptic, and audible feedback capabilities. The blocking status exposed one authored accessibility description containing the failure label, reason, and verification status.
- With TalkBack active at 200% text scale, hardware-keyboard traversal followed the stable interactive order `language control -> blocking status -> replay action -> language control`. The viewport auto-scrolled to the focused replay action.
- `Enter` on the focused replay action opened the explicitly labeled pre-recorded replay. `Tab` then reached the language control, and `Enter` switched the rendered replay to Kiswahili.

## Limits and open gates

- The run used Expo Go, not the required checksum-bound preview APK/Hermes artifact. Expo Go displayed its expected `expo-notifications` unsupported-runtime banner; the banner was dismissed before route traversal.
- ADB-injected one-finger TalkBack swipes did not provide a reliable gesture-traversal result. Visible focus and keyboard traversal passed, but gesture navigation and spoken utterance accuracy remain unverified.
- No human listened to or approved English or Kiswahili TalkBack output. Human Kiswahili copy and pronunciation review remains mandatory.
- This emulator run does not prove physical-device rendering, bright-light readability, native SQLite commit/recovery behavior, airplane-mode behavior, storage-failure handling, cold-start or p50/p95 performance, the commit-kill matrix, or the timed presentation rehearsal.
- The default fixture still has `approval_pending`; fresh observation, decision, confirmation, receipt, and recovery branches were therefore not exercised on-device.

## Disposition

This receipt advances the locally reproducible Android portion of D4. D4 remains open for reliable TalkBack gesture/spoken-output verification and human Kiswahili review. D5 and T7 remain open in full because the required preview APK and physical named-device rehearsal were not produced.
