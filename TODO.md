# TODO

## Posture monitoring pivot
- [/] T01 baseline inventory and approved scope; bounded inventory in design D09
- [/] T02 contract invariants and regression cases; required-value fixes verified, remaining acceptance in tasks.md
- [/] T03 camera lifecycle and recovery
  - [x] Fix model-load frame cancellation, release camera after pose failure, preserve accessible retry, and ignore stale playback rejection; regressions reproduced before fixes
  - [x] Focused checks: 4 files / 51 tests; format, lint/OpenAPI, typecheck, full web tests and /v1 build passed on 2026-11-19
  - [x] Synthetic Chromium seated-flow E2E: 15 passed, exit 0; failure/retry tracks ended at 320/360/390/768/1024/1440px with 200% root text; no request bodies in camera-only journey and exact save payload allowlist
  - [ ] Complete browser pause/resume and route-exit cleanup acceptance, successful model retry, full visual inspection and required feature review; real-camera/device behavior remains unverified
  - Separate Vite session stopped; ports 5197/5198 did not accept the bounded local connection check. Prior automatic-server E2E run was cancelled without a final result; this does not establish its root cause.
- [ ] T04 calibration failure recovery
- [ ] T05 timing and degraded states
- [ ] T06 finish retry and ownership
- [ ] T07 legacy compatibility inventory
- [/] T08 verification and review; scoped review passed, full Go suite still fails

## Pause AI chat in the web demo
- [x] Add regression cases for the landing, first-use consent, and old chat URL. Both focused unit tests failed for the expected reasons before implementation.
- [x] Hide chat surfaces while preserving the Go API and existing data.
- [/] Web format, lint, typecheck, build and 336 unit tests passed. Chromium reached the dashboard after first-use consent (including 200% text at 320/768/1024/1440 px); the registration journey then failed on the old camera-button label. The separate authenticated journey reached /app/help from /app/chat. Full product-flow verification is pending.
