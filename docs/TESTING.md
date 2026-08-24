# Congo Unity — Testing Architecture

> Part of the [documentation index](README.md). Covers Section 21 (Testing Architecture) of the engineering documentation package. Every number in this document was re-verified against a live run at commit `1aa91cf` on 2026-08-23 (not carried over from an earlier draft) — `npm run build`, `npm run lint`, and `npm test` against a real Firebase Emulator (Firestore + Auth), not a mock.

## Current status (re-verified, not assumed)

| Check | Command | Result |
|---|---|---|
| Build | `npm run build` | Clean — Vite production build succeeds (one non-blocking warning about a >500kB JS chunk, noted under "Known gaps" below) |
| Lint | `npm run lint` | Clean — zero ESLint errors or warnings |
| Tests | `npm test` (`vitest run`, against Firebase Emulator) | **694/694 passing**, 36/36 test files passing, 75s wall-clock |

## Test framework and strategy

Two layers, both driven by `vitest`:

1. **Pure unit/logic tests** — no Firebase dependency at all. Exercise pure functions directly: `tests/draftQueue.test.js` (6 tests — the offline queue algorithms in [`ALGORITHMS.md`](ALGORITHMS.md) §15-18), `tests/offlineCache.test.js` (3 tests), `tests/mobileLinkValidation.test.js` (17 tests — the deep-link/QR allowlist regex in [`ALGORITHMS.md`](ALGORITHMS.md) §9/19). These run in milliseconds, with no emulator required — they pass even without `npm run emulators` running (668 of the other 668 emulator-dependent tests get auto-skipped in that case, never silently reported as "passed").

2. **Firestore Security Rules tests** — the large majority of the suite (668 of 694 tests). Every one of the ~115 collections' `allow read/write` branches is exercised against a **real Firebase Emulator**, not a mock, via `@firebase/rules-unit-testing`. Each test constructs an authenticated (or anonymous) test context with a specific `congoleseProfiles` role/ministry/registry configuration, then asserts a specific read or write either succeeds or is denied — testing the actual deployed authorization boundary described in [`ALGORITHMS.md`](ALGORITHMS.md) §3, not a re-implementation of it in test code.

### Why rules tests dominate the suite

Congo Unity's authorization model lives entirely in `firestore.rules` (see [`ARCHITECTURE.md`](ARCHITECTURE.md) "Security model") — there is no separate backend authorization layer to unit-test. Testing "can a Commerce ministry staffer approve a Justice application" (answer: no) is meaningless as a pure-function unit test; it only means something when asserted against the real rules engine evaluating a real request. This is why the emulator is a hard prerequisite for the majority of this suite, not an optional nicety.

## Test suite breakdown (36 files)

| Domain | File | Focus |
|---|---|---|
| Business Directory | `businessEconomyPlatform.test.js` | Business/license/staff CRUD + status machine |
| Crisis Response | (covered within broader sweeps) | Report → alert sanitization boundary |
| Health | `healthPlatform.test.js` | Facility directories, patient portal, appointments |
| Education | `educationPlatform.test.js` | School directory, student portal, courses, teacher assignments |
| Government/Embassy | `embassyPortal.test.js`, `governmentServicesDashboard.test.js` | Application review, self-approval blocks, admin aggregate reads |
| Ministry Portal | `ministryPortal.test.js` | Ministry-scoped read/write, self-escalation blocks |
| Registry Platform | `registryPlatform.test.js`, `provincialJurisdiction.test.js` | 4-registry role model, province scoping |
| Justice | `justicePlatform.test.js` | Police clearance, legal aid, court directory |
| Startup Hub | `startupHub.test.js`, `startupHubV2.test.js` | Founder linking, staff, mentorship consent |
| Investment/Procurement | `investmentPortal.test.js`, `procurementPortal.test.js`, `marketplace.test.js` | Listing visibility, interest expressions |
| Agriculture | `agricultureHub.test.js`, `agricultureRegistry.test.js`, `agricultureAuditLogs.test.js`, `agricultureNotifications.test.js`, `cropDiseaseAlerts.test.js`, `environmentPortal.test.js` | Farmer/coop registry, disease-report sanitization |
| Infrastructure | `infrastructureRegistry.test.js` | Project tracker, vehicle inspections, audit logs |
| Driver License / Documents | `driverLicense.test.js`, `documentWallet.test.js` | License issuance, renewal/supersession validation |
| Citizen / Public | `citizenPortal.test.js`, `publicCitizenProfiles.test.js`, `homePagePublicReads.test.js`, `anonymousAccessSweep.test.js` | Own-data access, public-mirror correctness, anonymous-visitor denial sweep |
| Messaging | `messagingSafety.test.js` | Participant-only reads, blocked-user enforcement |
| Notifications / Analytics | `notificationsV6.test.js`, `analyticsV6.test.js` | Recipient-scoped delivery, admin-only aggregates |
| Moderation | `contentReports.test.js` | Report/flag ownership and staff review |
| Support | `supportTickets.test.js` | Narrow support-staff role boundary |
| Security sweep | `securityAuditV10.test.js` | Cross-cutting authorization regression pass |
| Offline / Mobile | `draftQueue.test.js`, `offlineCache.test.js`, `mobileLinkValidation.test.js` | Pure-function tests, no emulator needed |

## What "public launch" testing specifically added (V12.0)

The most recent major testing investment was the **anonymous-access denial sweep** (`tests/anonymousAccessSweep.test.js`, `tests/homePagePublicReads.test.js`, `tests/publicCitizenProfiles.test.js`): a systematic pass asserting that every collection *not* deliberately public denies an unauthenticated read, paired with tests confirming every collection deliberately public (the `public*` mirrors, and status-filtered public directories) *does* allow it — both directions of the boundary, not just one. This directly followed the discovery and fix of the `congoleseProfiles` unfiltered-read leak described in [`DATABASE.md`](DATABASE.md) and [`ALGORITHMS.md`](ALGORITHMS.md) §1/20 — the test suite was expanded specifically to make that class of regression structurally hard to reintroduce.

## Manual / browser QA

Beyond the automated suite, `tests/MANUAL_TESTING.md` documents the manual verification checklist used for behavior that's impractical to assert in an emulator test — visual regressions, responsive layout at mobile/tablet/desktop breakpoints, and the mobile-specific native features (QR scan, biometric gate, secure storage, push registration) that were exercised on the iOS Simulator during development. See [`ARCHITECTURE.md`](ARCHITECTURE.md) "Mobile architecture" for exactly which native features are simulator-verified vs. physical-device-verified — this distinction is called out explicitly rather than implied, since simulator behavior for biometrics/secure-storage/push can differ from a real device.

## Production smoke testing

`docs/PRODUCTION_DEPLOYMENT.md` and `docs/STAGING.md` define the golden-path manual smoke test run once actual production infrastructure exists (register → verify → apply for a service → business registration → messaging) — not yet executed against production, since the platform has **not yet been deployed** (see [`ARCHITECTURE.md`](ARCHITECTURE.md) "Current production-readiness status").

## How to run the suite yourself

```bash
# One-time: install a JDK the Firebase emulator can use (v11+; this
# environment specifically needed v21, since the platform's default
# system JDK was older and firebase-tools rejects anything below v11).
npm run emulators          # starts Firestore + Auth emulators, terminal 1
npm test                   # runs the full vitest suite, terminal 2
```

`npm run test:watch` runs the suite in watch mode for active development. Pure-function tests (`draftQueue`, `offlineCache`, `mobileLinkValidation`) run and pass even without the emulator; every other file will report `ECONNREFUSED 127.0.0.1:8080` and skip its rules-dependent tests if the emulator isn't running — confirmed by direct observation of an emulator-less run during this documentation pass (26 passed, 668 correctly skipped, not falsely reported as failing).

## Known gaps (labeled honestly, not glossed over)

- **No end-to-end browser automation** (Playwright/Cypress) — golden-path verification is manual (`tests/MANUAL_TESTING.md`), not scripted, meaning a UI regression that doesn't also break a rules assertion could ship undetected by the automated suite alone.
- **No load/performance testing** — the platform has not been tested under realistic concurrent-user load; several algorithms documented in [`ALGORITHMS.md`](ALGORITHMS.md) (notably §11, Search/Filtering) have a known scalability ceiling that has not been empirically measured.
- **Physical mobile device testing** — the Capacitor mobile layer is unit/logic-tested and iOS-Simulator-verified, but not yet confirmed on a physical iOS or Android device (see [`ARCHITECTURE.md`](ARCHITECTURE.md)).
- **One >500kB JS chunk** — `npm run build` succeeds but warns about `dist/assets/index-*.js` exceeding Vite's 500kB chunk-size guidance; not a build failure, but a candidate for future code-splitting (see [`COMPANY_TECHNICAL_OVERVIEW.md`](COMPANY_TECHNICAL_OVERVIEW.md) "What I would improve next").
