# Congo Unity — System Architecture

> Part of the [documentation index](README.md). This document covers the executive technical overview, system architecture, security architecture, and deployment architecture (Sections 1, 2, 24, 25 of the engineering documentation package).

## 1. Executive Technical Overview

### What Congo Unity is

Congo Unity is a civic platform for the Democratic Republic of the Congo, built to give citizens (at home and in the diaspora) a single place to interact with government services, and to give government staff (ministries, embassies, registries, justice, health, education) a working digital toolchain for processing those interactions. It is not a single feature — it is roughly a dozen government-service verticals (identity, justice, health, education, business/commerce, agriculture, infrastructure/transport, crisis response) built on one shared identity, permission, and data model.

### The problem it addresses

Government services in a country the size of the DRC are hard to reach for citizens who are rural, mobile-only, low-bandwidth, or living abroad. Congo Unity's premise is that a single Firebase-backed web/mobile app — offline-tolerant, role-aware, and public-by-default where safe — can stand in for a stack of disconnected paper and in-person processes: applying for a passport, registering a business, verifying a police clearance certificate, finding a hospital, reporting a missing person.

### Major platform capabilities

- **Digital identity**: citizen registration, admin-driven identity verification, a public/private profile split, QR-based public verification.
- **Government services**: a unified application pipeline (draft → submit → review → approve/reject → issue) reused across passport, driver's license, police clearance, birth/death/marriage certificates, and permits.
- **Justice & public safety**: police clearance certificates, legal aid directory, court directory, public safety resources.
- **Health**: facility/professional directories, patient portal, appointments.
- **Education**: school directory, student portal, course registration, teacher assignments.
- **Business & commerce**: business registry, licensing, staff management, Commerce Ministry review.
- **Startups & investment**: startup profiles, founder/staff linking, mentorship, investment and procurement marketplaces.
- **Agriculture**: farmer/cooperative registry, crop marketplace, disease reporting, alerts.
- **Infrastructure & transport**: project tracker, public reporting, transport operator/vehicle registries.
- **Crisis response**: private incident reporting with a sanitized public-alert mirror, missing-persons tracking, emergency resources.
- **Social/community layer**: a public citizen directory, follow system, community feed, direct messaging.
- **Cross-cutting**: unified notifications, a national analytics dashboard, an AI assistant, i18n, low-bandwidth mode, offline mobile support.

### Current architecture (one paragraph)

A single Vite/React SPA talks directly to Firebase (Auth + Firestore + Storage) from the browser, with Firestore Security Rules as the actual authorization boundary — not just UI route guards. Three small Vercel serverless functions handle the few things a browser can't safely do itself: signing Cloudinary uploads, calling the Anthropic API, and sending push notifications, each gated by server-side verification of the caller's Firebase ID token. A Capacitor wrapper reuses the same web build to ship as a native iOS/Android shell with added offline queuing, secure storage, biometrics, and QR scanning.

### Frontend architecture

React 19 + Vite 8, plain CSS (no framework), `react-router-dom` v7 for client-side routing (145+ distinct route entries in `src/App.jsx`). No global state library — each page owns its Firestore subscriptions directly via the client SDK (`onSnapshot`/`getDocs`), which is consistent with a Firestore-first app where the database itself is the source of truth and most "state management" is really data fetching. Shared cross-cutting concerns (language, low-bandwidth mode, mobile init) are done via lightweight React Context providers wrapping the router in `App.jsx`.

### Backend / serverless architecture

There is no traditional backend server and no Firebase Cloud Functions. Three files under `api/` are Vercel serverless functions (Node runtime):

| Function | Purpose |
|---|---|
| `api/cloudinary-sign.js` | Mints signed, scoped Cloudinary upload/delivery URLs for sensitive uploads (identity documents), after verifying the caller's Firebase ID token and, for delivery, their admin role server-side. |
| `api/ai-assistant.js` | Proxies a request to the Anthropic API on behalf of a signed-in user, so the API key never reaches the browser. |
| `api/push-sender.js` | The only thing in the codebase that can actually call FCM — verifies the caller is privileged staff and the notification type is on a fixed allowlist before sending. |

Everything else — every create/read/update/delete a citizen or staff member performs — goes directly from the browser to Firestore, authorized by Firestore Security Rules.

### Firebase architecture

- **Project**: a single Firebase project (`congo-unity-platform`), Firestore in Native mode, `nam5` multi-region.
- **Auth**: Firebase Authentication, email/password provider (`createUserWithEmailAndPassword` / `signInWithEmailAndPassword`).
- **Firestore**: ~115 top-level collections (see [`DATABASE.md`](DATABASE.md)) plus a handful of subcollections, secured entirely by `firestore.rules`.
- **Storage**: `storage.rules` exists for Firebase Storage, though the primary file-storage path in practice is Cloudinary (see below), not Firebase Storage.

### Authentication and authorization

Authentication answers "who is this," authorization answers "what can they do" — and Congo Unity deliberately keeps those separate (see [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) and the RBAC section below). Firebase Auth handles the former. Authorization is role data stored **on the citizen's own profile document** (`congoleseProfiles/{uid}.role`, plus narrower axes like `ministryCode`/`ministryRole`, `registryRole`), read back by Firestore Security Rules on every request — never a custom-claims/JWT-based scheme.

### Firestore database

Document-oriented, not relational. Ownership is almost always expressed as a `userId` (or `uid`-as-document-ID) field compared against `request.auth.uid` in rules, not a foreign key. Cross-collection relationships are plain ID references (e.g. `serviceApplications.applicantUserId`, `driverLicenses.applicationId`). See [`DATABASE.md`](DATABASE.md) for the full collection-by-collection breakdown and [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) for the domain model and ERD.

### File / image storage

Cloudinary, not Firebase Storage, is the primary file store. Profile photos, business images, event images, and gallery items use **unsigned** Cloudinary uploads (no secret needed client-side). Identity documents use **signed, `type: authenticated`** Cloudinary uploads — the signature is minted server-side by `api/cloudinary-sign.js` after verifying the caller, and viewing a document later requires another signed request checked against the caller's admin role.

### External services

- **Cloudinary** — image/document hosting (above).
- **Anthropic API** — the in-app AI assistant, proxied through `api/ai-assistant.js`.
- **Firebase Cloud Messaging** — push notification delivery, sent only via `api/push-sender.js`.

### Mobile architecture

Capacitor wraps the same `dist/` web build as a native iOS/Android shell (`capacitor.config.ts`, `appId: org.congounity.platform`). Native-only additions live under `src/mobile/`: offline detection, a local draft queue, secure storage, a biometric gate, QR scanning, deep links, and push token registration. See [`WORKFLOWS.md`](WORKFLOWS.md) §19 for the full breakdown, including what has and hasn't been tested on a physical device.

### Offline architecture

A generic, type-keyed draft queue (`src/mobile/draftQueue.js`) persisted to `Preferences` (native) or `localStorage` (web). Handlers are contracted to be idempotent; a handler can throw a tagged "conflict" error to stop the queue from silently overwriting newer server state rather than retrying it blindly. See [`ALGORITHMS.md`](ALGORITHMS.md) for the exact algorithm.

### Security model

Firestore Security Rules are the actual authorization boundary — every collection in `firestore.rules` denies by default (`match /{document=**} { allow read, write: if false; }`) and each collection explicitly opts back in. React route guards (`ProtectedRoute`, `ProtectedAdmin`, `ProtectedGovStaff`, `ProtectedMinistryStaff`, etc.) exist for UX (don't render a page a user can't use) but are **not** the security boundary — a determined caller could bypass the frontend entirely and every collection would still enforce the same rule. See [`SECURITY diagram below`](#24-security-architecture-diagram) and the RBAC section in [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md).

### Testing architecture

Two layers: `vitest` unit/logic tests, and `@firebase/rules-unit-testing` against the real Firebase Emulator for every security-rules-dependent behavior (the majority of the suite). See [`TESTING.md`](TESTING.md) for the current count and breakdown.

### Deployment architecture

Frontend + serverless functions deploy together on Vercel (static Vite build + `api/*.js`). Firestore rules/indexes deploy independently via the Firebase CLI. See §25 below and [`docs/PRODUCTION_DEPLOYMENT.md`](PRODUCTION_DEPLOYMENT.md) for the exact command sequence.

### Current production-readiness status

As of this document, the codebase is release-candidate quality: 694/694 tests passing, clean build, clean lint, a documented and tested public/private profile split, and Firestore backup protection (Point-in-Time Recovery + delete protection) enabled on the production project. It has **not yet been deployed** — no production Firestore rules push, no hosting deploy, no custom domain. See the platform owner's own production launch runbook for current status.

---

### 30-second version (for a technical interview)

> "Congo Unity is a government-services platform for the DRC — think of it as one app covering digital identity, passport/license applications, business registration, health/education directories, and crisis reporting, serving both citizens and government staff. It's a React/Firebase SPA where Firestore Security Rules — not just frontend guards — are the actual authorization boundary, with about 115 collections covering a dozen government verticals, a Capacitor mobile wrapper with offline support, and 694 emulator-backed tests."

---

## 2. System Architecture Diagram

```mermaid
flowchart TB
    subgraph Client["Client Layer"]
        Browser["Browser (Vite/React SPA)"]
        Mobile["iOS/Android app (Capacitor shell)"]
    end

    subgraph Public["Public Internet — anonymous-reachable"]
        PublicPages["Public pages: Home, Jobs, Businesses,\nLegal Aid, Court Directory, News,\nEvents, publicCitizenProfiles directory,\n/verify/* public verification pages"]
    end

    subgraph FirebaseAuth["Firebase Authentication"]
        AuthSvc["Email/password auth\nID token issuance"]
    end

    subgraph Firestore["Cloud Firestore — trust boundary"]
        Rules["firestore.rules\n(deny-by-default, per-collection allow)"]
        PrivateCols["Private collections:\ncongoleseProfiles, serviceApplications,\nidentityDocuments, messages, notifications,\npatientProfiles, studentProfiles, audit logs..."]
        PublicCols["Public collections:\npublicCitizenProfiles, publicVerifications,\nlegalAidResources, courtDirectory,\nnews, jobs, scholarships..."]
    end

    subgraph Vercel["Vercel — serverless API"]
        CloudinarySign["api/cloudinary-sign.js\n(verifies ID token server-side)"]
        AIAssistant["api/ai-assistant.js\n(proxies Anthropic API)"]
        PushSender["api/push-sender.js\n(staff-only, allowlisted types)"]
    end

    subgraph External["External Services"]
        Cloudinary["Cloudinary\n(unsigned public assets +\nsigned authenticated ID docs)"]
        Anthropic["Anthropic API"]
        FCM["Firebase Cloud Messaging"]
    end

    subgraph StaffSystems["Admin / Ministry / Registry Systems"]
        AdminUI["Admin dashboards\n(ProtectedAdmin/ProtectedGovStaff/\nProtectedMinistryStaff route guards)"]
    end

    Browser -- "reads/writes, ID-token authorized" --> Firestore
    Mobile -- "same Firestore SDK,\n+ offline draft queue" --> Firestore
    Browser -- "sign up / sign in" --> AuthSvc
    AuthSvc -- "ID token" --> Browser
    Browser -.->|"unauthenticated"| PublicPages
    PublicPages -- "reads only" --> PublicCols

    Rules -- "guards" --> PrivateCols
    Rules -- "guards" --> PublicCols

    Browser -- "Authorization: Bearer <ID token>" --> CloudinarySign
    Browser -- "Authorization: Bearer <ID token>" --> AIAssistant
    AdminUI -- "Authorization: Bearer <ID token>" --> PushSender

    CloudinarySign -- "signed upload/delivery URL" --> Cloudinary
    AIAssistant -- "server-side API key" --> Anthropic
    PushSender -- "verifies role via Firestore Admin SDK" --> PrivateCols
    PushSender --> FCM
    FCM -- "push" --> Mobile

    AdminUI -- "role-gated reads/writes" --> PrivateCols
    AdminUI -- "role-gated reads/writes" --> PublicCols

    style Public fill:#e8f5e9,stroke:#2e7d32
    style PrivateCols fill:#ffebee,stroke:#c62828
    style PublicCols fill:#e8f5e9,stroke:#2e7d32
    style Rules fill:#fff3e0,stroke:#e65100
```

**Trust boundaries in this diagram:**
- **Public internet → Firestore public collections**: no authentication required, `allow read: if true` in rules.
- **Browser/Mobile → Firestore private collections**: requires a valid Firebase ID token AND passes the collection's ownership/role check in `firestore.rules`.
- **Browser → Vercel functions**: requires a valid ID token, verified server-side (never trusts a client-supplied role claim).
- **Vercel functions → external services**: the only place API secrets (Cloudinary API secret, Anthropic API key, FCM credentials) exist — never shipped to the client.

---

## 24. Security Architecture Diagram

```mermaid
flowchart LR
    Internet(["Internet"]) --> PublicFrontend["Public Frontend\n(anonymous-reachable pages)"]
    Internet --> AuthFrontend["Authenticated Frontend"]

    PublicFrontend --> RouteGuardsPublic["No route guard needed\n(UX only)"]
    AuthFrontend --> FirebaseAuthBox["Firebase Auth\n(ID token issuance)"]
    FirebaseAuthBox --> RouteGuards["React Route Guards\nProtectedRoute / ProtectedAdmin /\nProtectedGovStaff / ProtectedMinistryStaff\n(UX-layer only — NOT the security boundary)"]

    RouteGuardsPublic --> FirestoreRulesPublic["firestore.rules\npublic branch: allow read if true\n(or visibility/status-filtered)"]
    RouteGuards --> FirestoreRulesPrivate["firestore.rules\nprivate branch: isSignedIn() +\nownership/role check"]

    FirestoreRulesPublic --> PublicData[("Public data:\npublicCitizenProfiles,\npublicVerifications,\nlegalAidResources, courtDirectory...")]
    FirestoreRulesPrivate --> PrivateData[("Private data:\ncongoleseProfiles, serviceApplications,\nidentityDocuments, messages,\npatientProfiles, audit logs...")]

    AuthFrontend --> ServerlessAPI["Vercel Serverless API\n(api/*.js)"]
    ServerlessAPI --> TokenVerify["Server-side ID token verification\n(firebase-admin, never trusts client claims)"]
    TokenVerify --> Secrets[["Secrets — server-only env vars:\nFIREBASE_SERVICE_ACCOUNT_KEY,\nCLOUDINARY_API_SECRET,\nANTHROPIC_API_KEY"]]

    style PublicData fill:#e8f5e9,stroke:#2e7d32
    style PrivateData fill:#ffebee,stroke:#c62828
    style Secrets fill:#fce4ec,stroke:#880e4f
    style RouteGuards fill:#fff3e0,stroke:#e65100
```

### Public vs. private data

Public collections use `allow read: if true` unconditionally (e.g. `scholarships`, `news`) or are filtered by a status/visibility field the client is required to query on (e.g. `jobs` where `status == "published"`). Private collections require `isSignedIn()` plus an ownership or role check. The single most important architectural decision in this codebase (documented in [`DATABASE.md`](DATABASE.md)) is that **congoleseProfiles is never safely publicly readable in full** — a sanitized mirror collection, `publicCitizenProfiles`, exists specifically so public pages never touch the private document.

### RBAC

Four independent role axes, all stored on the citizen's own `congoleseProfiles` document and read back by rules via `get()`:
- `role` (`citizen` / `admin` / `embassy_officer` / `embassy_supervisor` / `support_staff`)
- `ministryCode` + `ministryRole` (`ministry_staff` / `ministry_admin`, scoped to one ministry)
- `registryRole` (citizen / business / vehicle / property registry officer, plus a registry admin tier)
- `provinceScope` (narrows a ministry/registry staffer's authority to one province instead of national)

See [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) for the full RBAC diagram and actor-to-capability mapping.

### Sanitized mirrors

Three patterns of "don't expose the private document, expose a purpose-built safe copy instead":
- `publicCitizenProfiles` — mirrors `congoleseProfiles` display fields only (no citizenId/DOB/phone/email).
- `publicVerifications`, `publicLicenseVerifications`, `publicPoliceClearanceVerifications`, `publicBusinessRegistryVerifications`, `publicVehicleVerifications` — mirror just enough of an identity/license/business/vehicle record to let a QR code prove authenticity without exposing the underlying application.
- `publicCrisisAlerts`, `publicAgricultureAlerts`, `publicInfrastructureAlerts` — sanitized mirrors of private incident reports, stripped of reporter identity.

### Audit logs / append-only records

Every domain with a staff review workflow has its own `*AuditLogs` collection (`verificationAuditLogs`, `ministryAuditLogs`, `registryAuditLogs`, `healthAuditLogs`, `educationAuditLogs`, `crisisAuditLogs`, `businessAuditLogs`, `startupAuditLogs`, `agricultureAuditLogs`, `infrastructureAuditLogs`, `serviceApplicationAuditLogs`, `driverLicenseAuditLogs`). All are create-only from the rules' perspective — `allow update, delete: if false` — write-once records of who did what.

### Upload security

See "File / image storage" above — unsigned for public assets, signed+authenticated for identity documents, with server-side token verification gating both the signature mint and the later delivery.

### Secret management

No secret is ever committed to the repository (`.env` is gitignored; `.env.example` documents variable names only). Server-only secrets (`FIREBASE_SERVICE_ACCOUNT_KEY`, `CLOUDINARY_API_SECRET`, `ANTHROPIC_API_KEY`) live only in Vercel's environment variable store and are read via `process.env` inside `api/*.js`, never sent to the browser.

### API protection

Each `api/*.js` function independently verifies the caller's Firebase ID token via `firebase-admin` before doing anything — no shared middleware, each function is self-contained. `push-sender.js` additionally checks the caller's role against Firestore and the notification `type` against a fixed allowlist.

### Deep-link validation

`src/mobile/deepLinks.js` and the mobile link-validation test suite (`tests/mobileLinkValidation.test.js`) constrain what a deep link/QR payload is allowed to resolve to, so a malicious link can't redirect the app to an arbitrary external destination.

### Production backup / PITR

Point-in-Time Recovery is enabled on the production Firestore database (7-day rolling recovery window) and Delete Protection is enabled (the database itself cannot be deleted by any API call). See [`BACKUP_AND_RECOVERY.md`](BACKUP_AND_RECOVERY.md).

---

## 25. Deployment Diagram

```mermaid
flowchart TB
    subgraph DevEnv["Development"]
        LocalDev["Local Vite dev server\n(npm run dev)"]
        Emulator["Firebase Emulator\n(Firestore + Auth, firebase.json)"]
        LocalDev -.->|"npm test"| Emulator
    end

    subgraph ProdEnv["Production (target architecture)"]
        VercelHost["Vercel\nStatic dist/ + api/*.js functions"]
        FirebaseProd["Firebase Project: congo-unity-platform\nFirestore (nam5) + Auth"]
        CloudinaryProd["Cloudinary"]
        AnthropicProd["Anthropic API"]
        DomainDNS["Custom domain + DNS\n(not yet configured)"]
        GoogleSearch["Google Search Console\n(not yet configured)"]
    end

    UserBrowser(["Citizen / Staff Browser"]) --> DomainDNS
    UserMobile(["iOS / Android App"]) --> VercelHost
    DomainDNS --> VercelHost
    VercelHost -- "Firebase JS SDK" --> FirebaseProd
    VercelHost -- "signed uploads" --> CloudinaryProd
    VercelHost -- "server-side proxy" --> AnthropicProd
    GoogleSearch -.->|"crawls"| DomainDNS

    style DevEnv fill:#e3f2fd,stroke:#1565c0
    style ProdEnv fill:#fff8e1,stroke:#f9a825
```

The frontend build (`npm run build` → `dist/`) and the three `api/*.js` serverless functions deploy together to Vercel. Firestore rules and indexes deploy independently via `firebase deploy --only firestore:rules` / `firestore:indexes`. There is no separate staging Firebase project — local development and the not-yet-deployed production environment share the same Firebase project by configuration default (`src/firebase.js`), overridable via `VITE_FIREBASE_*` env vars. See [`PRODUCTION_DEPLOYMENT.md`](PRODUCTION_DEPLOYMENT.md) for the exact deployment sequence and current status.
