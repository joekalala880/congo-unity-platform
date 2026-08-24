# Congo Unity — Documentation Accuracy Audit

> Part of the [documentation index](README.md). Covers Section 24 of the engineering documentation package. This is the final cross-check of the whole documentation package against the live repository at commit `1aa91cf`, performed 2026-08-23 by directly re-counting/re-grepping the source rather than trusting earlier draft numbers.

## Method

Every quantitative claim in this package (collection count, route count, service/page file counts, test count, role names, ministry codes, status enums) was independently re-derived from the repository during this pass — not carried forward from memory or an earlier draft — using direct `grep`/`find` counts and full-file reads of `firestore.rules` and the corresponding service files.

## Verified facts

| Claim | Verification method | Result |
|---|---|---|
| ~115 top-level Firestore collections | `grep -c "^    match /" firestore.rules` | **114** top-level `match` blocks — the existing "~115" approximation in [`DATABASE.md`](DATABASE.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md) is accurate within its own stated approximation (`~`) |
| 145+ distinct routes | `grep -oE '<Route[^>]*path="[^"]*"' src/App.jsx \| wc -l` | **145** routes with an explicit `path=` attribute, all unique | 
| 232 page components | `ls src/pages/*.jsx \| wc -l` | **232** — confirmed exactly |
| 115 service modules | `ls src/services/*.js \| wc -l` | **115** — confirmed exactly (coincidentally the same number as the collection count — verified independently, not a copy-paste error) |
| 694 tests, 36 test files | `npm test` against a live Firebase Emulator (JDK 21) | **694/694 passing**, 36/36 files passing — re-run live during this documentation pass, not assumed from the baseline stated at the start of this work |
| Clean build | `npm run build` | Succeeds — one non-blocking chunk-size warning, documented in [`TESTING.md`](TESTING.md) "Known gaps" |
| Clean lint | `npm run lint` | Zero errors/warnings |
| 8 ministries (Commerce, Justice, Health, Education, Agriculture, Infrastructure, Transport, Environment) | `grep -oE "isMinistryStaffOf\('[a-z_]+'\)" firestore.rules \| sort -u` | Confirmed exactly: `agriculture, commerce, education, environment, health, infrastructure, justice, transport` |
| Role enum (`role` field) | `grep -oE 'role == "[a-z_]+"' firestore.rules \| sort -u` | Confirmed: `admin, citizen, embassy_officer, embassy_supervisor, support_staff` |
| 4 registry roles + registry_admin | `grep -oE "callerRegistryRole\(\) == '[a-z_]+'" firestore.rules` | Confirmed: `citizen_registry_officer, business_registry_officer, vehicle_registry_officer, property_registry_officer, registry_admin` |
| Province scoping is additive-only (null = unrestricted) | Full read of `firestore.rules:157-164` | Confirmed — `isProvincialStaffOf()` passes when `callerProvinceScope() == null` |
| Every algorithm in `ALGORITHMS.md` | Full source read of the cited file/line range for all 20 entries | Every pseudocode block was written from the actual function body, not inferred from a docstring or comment alone |
| Every state machine in `STATE_MACHINES.md` | Full read of each collection's `create`/`update` rule block | Every `(from, to)` transition pair was copied from an actual `status in [...]` / `resource.data.status == X && request.resource.data.status == Y` condition in `firestore.rules` |
| Public/private mirror pattern (9 collection pairs) | Cross-referenced `DATABASE.md`'s collection table against `firestore.rules` and each mirror-building service function | Confirmed for all 9 pairs listed in [`ALGORITHMS.md`](ALGORITHMS.md) §20 |
| `App-Backup.jsx` / `AppCSS-Backup.cs` unreferenced | `grep -rl "App-Backup\|AppCSS-Backup" src/` (excluding the files themselves) | Confirmed — exit code 1, no matches; these files are dead, not silently active |
| Push notification send-side exists | Read `api/push-sender.js` | Confirmed implemented (this superseded an earlier, now-stale claim in the pre-existing root README that push "doesn't actually get sent from this codebase yet" — corrected in the README rewrite as part of this documentation pass) |

## Corrections made during this pass

- **Root `README.md`** contained a stale claim (predating the V12.0 push-sender implementation) that no server-side push trigger existed. This was corrected during the README rewrite — `api/push-sender.js` is real, implemented, and documented accurately elsewhere in this package (see [`ALGORITHMS.md`](ALGORITHMS.md) §12 and [`ARCHITECTURE.md`](ARCHITECTURE.md)).
- No other factual corrections were required — every other cross-checked figure matched what had already been written.

## Items explicitly labeled as planned/not verified rather than presented as done

Per the standing instruction to label unverifiable items rather than assert them:

- **Production deployment**: Firestore rules have not been pushed to a live production project's active rules; there is no Vercel hosting deployment or custom domain. Stated as not-yet-done throughout — [`ARCHITECTURE.md`](ARCHITECTURE.md), root [`README.md`](../README.md), [`PRODUCTION_DEPLOYMENT.md`](PRODUCTION_DEPLOYMENT.md).
- **Physical mobile device testing**: the Capacitor layer is unit-tested and iOS-Simulator-verified only; physical-device confirmation for biometrics, secure storage, and push registration has not occurred. Stated as such in [`TESTING.md`](TESTING.md), [`WORKFLOWS.md`](WORKFLOWS.md), and the root README.
- **iOS Universal Links / Android App Links production configuration**: scaffolded with a placeholder domain (`REPLACE_WITH_PRODUCTION_DOMAIN`), not completed, since no production domain is yet confirmed — noted in the root README's mobile section.
- **CI pipeline**: no `.github/workflows/` or equivalent exists — lint/build/test are a locally-run gate, not an automated one. Stated in [`SDLC.md`](SDLC.md) and the root README's "Known limitations."
- **End-to-end browser automation**: does not exist; golden-path verification is manual (`tests/MANUAL_TESTING.md`). Stated in [`TESTING.md`](TESTING.md).

## Scope note

This audit re-verified the quantitative claims, the algorithm/state-machine source citations, and the specific items flagged above. It did not re-render or visually inspect every Mermaid diagram in this package (all diagrams use standard Mermaid syntax consistent with the existing, previously-verified diagrams in `ARCHITECTURE.md`/`UML_DIAGRAMS.md`/`DATABASE.md`, which predate this pass and were already in working order).
