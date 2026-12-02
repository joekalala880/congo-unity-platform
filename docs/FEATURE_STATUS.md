# Feature Status

This page says, for each feature area, what is written, what has automated tests, and what is still open. I built it by matching the feature names in `README.md` against the files in `tests/` and `src/`. It was last checked on 2026-12-02.

## How to read the columns

- **Implemented** means the pages, services, and security rules exist in this repository.
- **Automated tests** means a file in `tests/` exercises the feature's Firestore rules or service code. Almost all of these run against the Firebase Emulator. I only matched file names and collection names. I did not measure line coverage.
- **Production** means it has been used by real users on a live deployment. **No feature is in this state yet.** The platform has not been deployed (see [ARCHITECTURE.md](ARCHITECTURE.md) and the production note in the root [README](../README.md)).

The full suite is 694 tests in 36 files and passed at the last full run.

## Feature table

| Area | Implemented | Automated tests (files in `tests/`) | Gaps / notes |
|---|---|---|---|
| Registration, login, password reset | Yes | Indirect, through the profile and anonymous-access tests | No component test of the login/register pages. Login errors now show inline (change not yet committed). |
| Public/private citizen profile split | Yes | `publicCitizenProfiles`, `homePagePublicReads`, `anonymousAccessSweep` | The backfill script for existing users has not been run against real data. |
| Identity documents and verification | Yes | `anonymousAccessSweep`, `securityAuditV10` (rules only) | No dedicated test file for the upload page. Signed uploads depend on Cloudinary, which is not exercised in CI. |
| Government service applications | Yes | `citizenPortal`, `documentWallet`, `driverLicense`, `governmentServicesDashboard`, `embassyPortal`, `ministryPortal`, `justicePlatform` and others | Each ministry has its own status flow. See [STATE_MACHINES.md](STATE_MACHINES.md). |
| Driver's license and QR verification | Yes | `driverLicense`, `mobileLinkValidation` | The QR scanner is tested for link validation only, not the camera. |
| Police clearance certificates | Yes | `justicePlatform` | |
| Business registry and licensing | Yes | `businessEconomyPlatform`, `registryPlatform`, `procurementPortal` | |
| Startups, investment, jobs | Yes | `startupHub`, `startupHubV2`, `investmentPortal` | |
| Vehicle and property registries | Yes | `registryPlatform`, `infrastructureRegistry`, `agricultureRegistry` | |
| Health platform | Yes | `healthPlatform` | |
| Education platform | Yes | `educationPlatform` | |
| Agriculture (farmers, crop disease) | Yes | `agricultureHub`, `agricultureRegistry`, `agricultureAuditLogs`, `agricultureNotifications`, `cropDiseaseAlerts` | |
| Infrastructure and environment | Yes | `infrastructureRegistry`, `environmentPortal` | |
| Crisis reports and public alerts | Yes | Public-alert mirror is covered through `cropDiseaseAlerts` and `anonymousAccessSweep` | I found no test file that names the `crisisReports` rules directly. Treat the crisis report rules as lightly tested. |
| Missing-persons reports | Yes | **None found.** No test file mentions `missingPersonReports`. | Rules exist in `firestore.rules` but are not covered by a dedicated test. This is a real gap. |
| Messaging and content reports | Yes | `messagingSafety`, `contentReports` | |
| Follow system and public directory | Yes | `publicCitizenProfiles` | |
| Notifications | Yes | `notificationsV6`, plus several domain tests | Push delivery (`api/push-sender.js`) has no test. |
| Support tickets | Yes | `supportTickets` | |
| National analytics dashboard | Yes | `analyticsV6` | |
| AI assistant | Yes | Rules/limits touched in `securityAuditV10` | The `api/ai-assistant.js` function is not called by any test, and answer quality is not measured. |
| Marketplace | Yes | `marketplace` | |
| Offline queue and cache (mobile) | Yes | `draftQueue`, `offlineCache` | Logic is tested. Not tested on a real device. |
| Biometrics, secure storage, push registration (mobile) | Yes | None | Simulator-checked only. Not confirmed on real iOS or Android hardware. |
| Account suspension | Partly | Not tested end to end | Suspension is an app-level status check, not a Firebase Auth account lock. See the root README. |
| Anonymous-access protection | Yes | `anonymousAccessSweep`, `homePagePublicReads` | |

## Still open or under development

- The platform is not deployed. The Firestore API on the Firebase project is currently suspended by Google, so rules, indexes, and the backfill have not been pushed or run.
- Screenshots in [`screenshots/`](screenshots) were taken on my own computer against the local Firebase Emulator, using made-up test data. They are not from a live site.
- Bug found while taking them: when an admin approves a job, a business, or a crop-disease report, the notification to the person who submitted it fails with `Unsupported field value: undefined (found in field fromUserId)`. The approval itself works. The error is only logged in the browser console, so the submitter never gets the notification. I have not fixed it yet.
- No test file for `missingPersonReports`, and only indirect coverage for `crisisReports`.
- No tests for `api/push-sender.js`, and none that call `api/ai-assistant.js` directly.
- No physical-device mobile testing.
- No server-side account disable for suspended users. A design for it is described in the root README but is not built.
- Search is basic. Firestore has no full-text search.
