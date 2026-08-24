# Congo Unity

A single civic platform for the Democratic Republic of the Congo — digital identity, government service applications, business registration, health/education directories, jobs, startups, agriculture, infrastructure, justice, and crisis reporting, for citizens (at home and in the diaspora) and government staff alike.

**Status**: 694/694 tests passing · clean build · clean lint · not yet deployed to production (see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#current-production-readiness-status)).

## For engineering reviewers &amp; recruiters

Congo Unity is a solo-built, full-stack engineering project demonstrating production-grade practice across:

- **React/Vite frontend architecture** — 232 page components, 145 routes, no global state library by design
- **Firebase Authentication** and a **four-axis RBAC model** (role, ministry, registry, province scope)
- **Cloud Firestore** as both database and authorization boundary — ~114 collections, deny-by-default security rules
- **Serverless API design** — 3 independently token-verified Vercel functions, no traditional backend
- **Privacy-oriented public/private data architecture** — a sanitized-mirror pattern applied consistently across 9 domains, built in direct response to a real security incident (documented, not hidden — see [Company Technical Overview](docs/COMPANY_TECHNICAL_OVERVIEW.md))
- **Mobile integration via Capacitor** — offline draft queue, conflict detection, biometric app-lock, QR/deep-link verification
- **Offline synchronization** with an explicit conflict-detection contract
- **Government-service workflows** — a single reusable application pipeline across a dozen service types
- **Business, startup, and jobs modules** — registration, licensing, staff management, hiring pipelines
- **Testing and security engineering** — 694 tests run against a real Firebase Emulator, not mocks; a documented, repeatable security-review process

This is a project built to demonstrate engineering ability and process, not a claim of production traffic, government adoption, or commercial partnerships — see [Deployment](#deployment) below for its actual, honestly-stated status.

## 📚 Technical Documentation

A complete, audited engineering documentation package lives in [`docs/`](docs/README.md) — every diagram and claim checked against this repository's live source, not invented. Start with the [📘 complete engineering PDF](docs/Congo_Unity_Engineering_Documentation.pdf) for a single-file overview, or the [documentation index](docs/README.md) for the full set.

| | Document | Contents |
|---|---|---|
| 📘 | [**Complete Engineering PDF**](docs/Congo_Unity_Engineering_Documentation.pdf) | 23-page consolidated document — architecture, UML, ERD, DFD, algorithms, security, testing, deployment |
| 🏗 | [System Architecture](docs/ARCHITECTURE.md) | Executive overview, system/security/deployment diagrams |
| 📐 | [UML Diagrams](docs/UML_DIAGRAMS.md) | Use case diagram, domain/class model, RBAC diagram |
| 🗄 | [Database / Firestore Model](docs/DATABASE.md) | Every collection family — purpose, fields, ownership, access rules |
| 🔗 | [Entity Relationship Diagram](docs/DATABASE.md#6-entity-relationship-diagram) | 1:1, 1:N, N:M relationships across the data model |
| 🔄 | [Data Flow Diagrams](docs/DATA_FLOW_DIAGRAMS.md) | DFD Level 0, Level 1, and 10 Level-2 subsystem flows |
| 📊 | [Flowcharts](docs/WORKFLOWS.md) | Every major feature workflow, end to end |
| 🔁 | [Sequence Diagrams](docs/WORKFLOWS.md) | 16 sequence diagrams — registration through admin review |
| 🔀 | [State Machines](docs/STATE_MACHINES.md) | 12 status enums, every transition server-enforced |
| 🧠 | [Algorithms &amp; Pseudocode](docs/ALGORITHMS.md) | 20 real algorithms, cited to exact source lines |
| 🔐 | [Security Architecture](docs/ARCHITECTURE.md#24-security-architecture-diagram) | RBAC, sanitized mirrors, audit logs, secret management |
| 🧪 | [Testing Strategy](docs/TESTING.md) | 694/694 tests, emulator-backed rules testing strategy |
| 📱 | [Mobile / Offline Architecture](docs/WORKFLOWS.md#19-offline--mobile-architecture) | Capacitor shell, draft queue, sync/conflict algorithm |
| 🚀 | [Deployment Architecture](docs/PRODUCTION_DEPLOYMENT.md) | Production deployment runbook and target architecture |
| 🔧 | [Technology Stack](docs/TECH_STACK.md) | Full matrix with rationale, incl. deliberate non-choices |
| ♻️ | [SDLC](docs/SDLC.md) | Development process, requirements through maintenance |
| 💼 | [Company / Interview Technical Overview](docs/COMPANY_TECHNICAL_OVERVIEW.md) | 30s/2min pitches, hardest challenges, tradeoffs, likely interview Q&amp;A |

## What problem this addresses

Government services in a country the size of the DRC are hard to reach for citizens who are rural, mobile-only, low-bandwidth, or living abroad. Congo Unity's premise: a single Firebase-backed web/mobile app — offline-tolerant, role-aware, and public-by-default where safe — can stand in for a stack of disconnected paper and in-person processes: applying for a passport, registering a business, verifying a police clearance certificate, finding a hospital, reporting a missing person.

## Architecture, in one paragraph

A React 19 / Vite SPA talks directly to Firebase (Auth + Firestore) from the browser. **Firestore Security Rules — not frontend route guards — are the actual authorization boundary**: every one of ~115 collections denies by default and explicitly opts back in with an ownership or role check, enforced by Firestore itself on every request, unbypassable by any client. Three small Vercel serverless functions handle the few things a browser can't do safely on its own (signing Cloudinary uploads, proxying the AI assistant, sending push notifications) — every other read/write in the app goes straight from the browser to Firestore. A Capacitor wrapper reuses the same web build to ship as a native iOS/Android app, with an offline draft queue, conflict detection, biometric app-lock, and QR/deep-link verification layered on top.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the full diagram set (system, security, deployment architecture) and [`docs/UML_DIAGRAMS.md`](docs/UML_DIAGRAMS.md) for the use-case and domain model.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, react-router-dom v7, plain CSS (no framework) |
| Identity | Firebase Authentication (email/password) |
| Database | Cloud Firestore (Native mode), ~115 collections, secured by `firestore.rules` |
| Files | Cloudinary (unsigned public assets; signed `authenticated` uploads for identity documents) |
| Serverless | 3 Vercel functions — Cloudinary signing, AI assistant proxy, push sender |
| AI | Anthropic API, proxied server-side |
| Push | Firebase Cloud Messaging, staff-triggered only, fixed type allowlist |
| Mobile | Capacitor (iOS + Android), same codebase as web |
| Testing | Vitest + `@firebase/rules-unit-testing` against a real Firebase Emulator |
| Hosting (planned) | Vercel (frontend + `/api`), Firebase (Firestore + Auth) |

Full matrix with rationale: [`docs/TECH_STACK.md`](docs/TECH_STACK.md).

## Major features

- **Digital identity** — registration, admin-driven document verification, a public/private profile split, QR-based public verification.
- **Government services** — one unified application pipeline (draft → submit → review → approve/reject → issue) reused across passport, driver's license, police clearance, birth/death/marriage certificates, and permits.
- **Justice & public safety** — police clearance certificates, legal aid directory, court directory.
- **Health & Education** — facility/school directories, patient/student portals, appointments, course registration.
- **Business & commerce** — business registry, licensing, staff management, Commerce Ministry review.
- **Startups & investment** — startup profiles, consent-based founder linking, mentorship, investment/procurement marketplaces.
- **Agriculture & Infrastructure** — farmer/cooperative registry, crop marketplace, disease reporting, infrastructure project tracker, transport registries.
- **Crisis response** — private incident reporting with a sanitized public-alert mirror, missing-persons tracking, emergency resources.
- **Social layer** — public citizen directory, follow system, community feed, direct messaging.
- **Cross-cutting** — unified notifications, national analytics dashboard, AI assistant, i18n, low-bandwidth mode, offline mobile support.

Full workflow diagrams (flowcharts, sequence diagrams, state machines) per feature: [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) and [`docs/STATE_MACHINES.md`](docs/STATE_MACHINES.md).

## Security

- **Firestore Security Rules are the authorization boundary**, not a convenience layer — deny-by-default, explicit per-collection opt-in, enforced server-side on every request.
- **Four independent role axes**: primary role, ministry-scoped role (8 ministries), registry-scoped role (4 registries), optional province scope — checked separately so authority never silently crosses domains.
- **Public/private data separation via sanitized mirrors** — Firestore can't redact fields from an allowed document read, so every domain with public-facing data (citizen profiles, license verification, crisis alerts) writes a separate, allowlist-built public mirror collection rather than exposing the private record. See [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md#20-public--private-data-separation-the-general-pattern) for the pattern and the real incident that led to it.
- **Append-only audit logs** for every staff review workflow.
- **Server-side secret handling** — no API key ever reaches the browser; every `api/*.js` function independently verifies the caller's Firebase ID token.
- **Deep-link/QR validation** — every scanned code or tapped link is checked against a fixed allowlist of known-safe route shapes; nothing unrecognized is ever opened.
- **Production data protection** — Point-in-Time Recovery (7-day window) and delete protection enabled on the production Firestore database.

Full detail: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#24-security-architecture-diagram), [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md), and the [Role/Permission Matrix](docs/PERMISSIONS.md).

## Testing

694/694 tests passing (re-verified against a live Firebase Emulator during the most recent documentation pass). Two layers: pure-function unit tests (offline queue, deep-link validation) and Firestore Security Rules tests run against a **real emulator**, not mocks — because the platform's actual authorization logic lives entirely in `firestore.rules`. Full breakdown: [`docs/TESTING.md`](docs/TESTING.md).

```bash
npm run emulators   # terminal 1 — starts Firestore + Auth emulators
npm test             # terminal 2 — runs the full vitest suite
```

## Screenshots

Not yet included in this repository. The platform has not been deployed to production, and no screenshot set has been captured against a public build yet — this section will be filled in once that happens, rather than shipped with placeholder or synthetic images.

## Documentation

The full engineering documentation package lives in [`docs/`](docs/README.md) — architecture, UML/ERD/DFD, algorithms, database model, security, testing, deployment, mobile architecture, and interview-oriented technical overview. Start at [`docs/README.md`](docs/README.md), or read the consolidated [`Congo_Unity_Engineering_Documentation.pdf`](docs/Congo_Unity_Engineering_Documentation.pdf) for a single-file summary.

| Document | Covers |
|---|---|
| [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) | System, security, and deployment architecture |
| [`docs/UML_DIAGRAMS.md`](docs/UML_DIAGRAMS.md) | Use case diagram, domain/class model, RBAC diagram |
| [`docs/DATABASE.md`](docs/DATABASE.md) | Firestore data model, ERD, every collection family |
| [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md) | 20 real algorithms, cited to exact source lines |
| [`docs/STATE_MACHINES.md`](docs/STATE_MACHINES.md) | Every status enum's enforced state machine |
| [`docs/DATA_FLOW_DIAGRAMS.md`](docs/DATA_FLOW_DIAGRAMS.md) | DFD Level 0/1/2 |
| [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md) | Flowcharts and sequence diagrams per feature |
| [`docs/TESTING.md`](docs/TESTING.md) | Test strategy and current results |
| [`docs/SDLC.md`](docs/SDLC.md) | Development process |
| [`docs/TECH_STACK.md`](docs/TECH_STACK.md) | Full technology matrix with rationale |
| [`docs/REPOSITORY_STRUCTURE.md`](docs/REPOSITORY_STRUCTURE.md) | Directory-by-directory responsibilities |
| [`docs/COMPANY_TECHNICAL_OVERVIEW.md`](docs/COMPANY_TECHNICAL_OVERVIEW.md) | Interview-oriented technical summary |
| [`docs/PERMISSIONS.md`](docs/PERMISSIONS.md) | Role/permission matrix |
| [`docs/PRODUCTION_DEPLOYMENT.md`](docs/PRODUCTION_DEPLOYMENT.md), [`docs/STAGING.md`](docs/STAGING.md) | Deployment runbooks |
| [`docs/BACKUP_AND_RECOVERY.md`](docs/BACKUP_AND_RECOVERY.md) | PITR / delete-protection / recovery |

## Local setup

```bash
npm install
cp .env.example .env    # fill in Firebase + Cloudinary config
npm run dev              # Vite dev server
```

### Environment variables

| Variable | Used for |
| --- | --- |
| `VITE_CLOUDINARY_CLOUD_NAME` | Profile photo uploads — your Cloudinary cloud name |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | An **unsigned** Cloudinary upload preset |
| `VITE_APP_ORIGIN` | The app's real public origin — required for QR codes / verification links to resolve correctly, especially in a Capacitor WebView build |
| `VITE_ID_DOCUMENT_SIGNING_ENDPOINT` | The deployed `api/cloudinary-sign` function URL |

`VITE_CLOUDINARY_*` values are safe to expose client-side — the app only performs unsigned uploads for public assets; no Cloudinary API secret is ever used in frontend code.

### Identity document uploads (signed, authenticated)

Profile photos use unsigned Cloudinary uploads (public by design). Identity documents are sensitive PII, so they're uploaded as Cloudinary `type: "authenticated"` assets instead — Cloudinary won't serve them without a valid signature, and generating that signature requires the Cloudinary API secret, which can only live server-side. `api/cloudinary-sign.js` is that server-side function:

1. Verifies the caller's Firebase ID token (`firebase-admin`) before doing anything.
2. `action: "upload"` — mints a per-request signature scoped to `identityDocuments/{uid}/`, only for the signed-in caller's own uid.
3. `action: "view"` — checks the caller's `congoleseProfiles.role == "admin"` server-side (never trusting a client claim), then returns a signed delivery URL.

### Firebase Emulator (required for the full test suite)

```bash
npm run emulators   # Firestore + Auth emulators (firebase.json)
```

Requires a JDK the Firebase emulator can run (v11+ per Firebase's own requirement; this project's local environment specifically needed v21 to satisfy `firebase-tools`' emulator runtime check).

## Mobile app (Capacitor)

The iOS/Android apps are this same React/Vite web app wrapped by [Capacitor](https://capacitorjs.com/) — not a separate codebase. Every page, service, and Firestore rule is shared with the web app.

```bash
npm run build     # produces dist/, which Capacitor wraps
npx cap sync       # copies dist/ + plugins into ios/ and android/
npx cap open ios       # requires Xcode + CocoaPods
npx cap open android   # requires Android Studio + Android SDK
```

Native-only additions live under `src/mobile/`: offline draft queue, secure storage, biometric app-lock, QR scanning, deep links, push token registration, network status. **Native device-testing status**: this layer is unit/logic-tested (`tests/draftQueue.test.js`, `tests/offlineCache.test.js`, `tests/mobileLinkValidation.test.js`) and iOS-Simulator-verified during development; it has **not** been confirmed on a physical iOS or Android device — treat biometric, secure-storage, and push-registration behavior as simulator-verified, not device-confirmed, until that pass happens. Full detail: [`docs/WORKFLOWS.md`](docs/WORKFLOWS.md#19-offline--mobile-architecture).

Before a native build, set `VITE_APP_ORIGIN` in `.env` — a Capacitor WebView's own origin (`capacitor://localhost`) is not the app's real public domain, and anything building an absolute URL (QR codes, verification links) needs the real one explicitly.

## Deployment

**Not yet deployed to production** — see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md#current-production-readiness-status) for exactly what's done (backup protection, security rules, tests) versus outstanding (no rules push, no hosting deploy, no custom domain). Intended architecture and the exact command sequence: [`docs/PRODUCTION_DEPLOYMENT.md`](docs/PRODUCTION_DEPLOYMENT.md) and [`docs/STAGING.md`](docs/STAGING.md).

## Project structure

```
src/pages/       232 route-level page components
src/services/     115 Firestore-calling service modules (one per domain)
src/components/  Shared UI + route guards (ProtectedRoute, ProtectedAdmin, ...)
src/hooks/       Reusable stateful logic (role resolution, uploads, identity)
src/mobile/      Every Capacitor-native-only addition (offline, QR, biometrics, deep links)
src/i18n/        Translation infrastructure
api/             3 Vercel serverless functions — the entire server-side surface
tests/           36 vitest files, 694 tests
docs/            This engineering documentation package
firestore.rules  The actual authorization boundary
```

Full explanation of each directory's responsibility: [`docs/REPOSITORY_STRUCTURE.md`](docs/REPOSITORY_STRUCTURE.md).

## Known limitations (stated honestly)

- Client-side, whole-collection search/filtering (no dedicated search index yet) — a known scalability ceiling, documented in [`docs/ALGORITHMS.md`](docs/ALGORITHMS.md#11-search--filtering).
- No CI pipeline configured — lint/build/test are run locally/on-demand, not automatically on push.
- No end-to-end browser test automation — golden-path verification is manual (`tests/MANUAL_TESTING.md`).
- Not yet deployed to production.

See [`docs/COMPANY_TECHNICAL_OVERVIEW.md`](docs/COMPANY_TECHNICAL_OVERVIEW.md#what-i-would-improve-next) for the full, prioritized list.

## Account suspension — current implementation note

`/admin/users` can "suspend" an account, and every `Protected*` route guard blocks a suspended user and redirects to `/account-suspended`. This is currently an **app-level status flag**, not a true Firebase Auth account lock — a suspended user's email/password credentials still work at the Firebase Auth layer itself; only this app's own status check enforces the restriction. Actually disabling sign-in requires the Admin SDK (`admin.auth().updateUser(uid, { disabled: true })`), which — like Cloudinary signing — can only run server-side. A proposed design (a new `api/admin-suspend-user.js`, same token/role-verification pattern as `api/cloudinary-sign.js`) is not yet built.

## Expanding the ESLint configuration

This project uses ESLint 9's flat config (`eslint.config.js`) with `eslint-plugin-react-hooks` and `eslint-plugin-react-refresh`. If extending it with type-aware rules, see [`typescript-eslint`](https://typescript-eslint.io) — note the application itself is plain JavaScript/JSX, not TypeScript; TS is present only for editor type support and Capacitor's config file format.
