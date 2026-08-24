# Congo Unity — Technology Stack

> Part of the [documentation index](README.md). Covers Section 16 (Technology Matrix) of the engineering documentation package. Every entry below is a real dependency in `package.json`, `firebase.json`, or `capacitor.config.ts` — nothing aspirational or "planned but not installed."

## Core stack

| Technology | Layer | Purpose | Why used |
|---|---|---|---|
| **React 19** | Frontend | UI component framework | Component model fits a page-per-feature app with ~232 pages; React 19 for current concurrent-rendering and hook improvements |
| **Vite 8** | Frontend build | Dev server + production bundler | Fast HMR during a large iterative build (~115 services, ~232 pages); simpler config surface than Webpack for a single-SPA project |
| **react-router-dom v7** | Frontend routing | Client-side routing, 145+ route entries | Standard for SPA routing; v7's data APIs weren't adopted — this app uses plain declarative `<Route>` elements, consistent with its no-global-state-library approach |
| **Plain CSS** (no framework) | Frontend styling | Component and page styling | No Tailwind/CSS-in-JS/component library — each page/component owns its own `.css` file; a deliberate choice for full control over a large, multi-domain UI surface rather than fighting a design system's opinions across a dozen very different government-service verticals |
| **Firebase Authentication** | Identity | Email/password auth, ID token issuance | Managed auth with zero backend auth code to maintain; integrates directly with Firestore Security Rules' `request.auth` |
| **Cloud Firestore** (Native mode, `nam5`) | Database | Primary data store, ~115 top-level collections | Document model fits the platform's per-domain collection shape; Security Rules provide the actual authorization boundary without a separate backend; real-time `onSnapshot` powers live notifications/messaging without custom WebSocket infrastructure |
| **`firestore.rules`** | Authorization | Deny-by-default, per-collection access control | The single, unbypassable enforcement point for every read/write — see [`ALGORITHMS.md`](ALGORITHMS.md) §3 |
| **Firebase Storage** (`storage.rules`) | File storage (secondary) | Configured but not the primary file path | Exists in the repo; Cloudinary is the actual primary file store in practice (see below) |
| **Vercel** | Hosting + serverless | Static frontend hosting + `/api/*.js` functions | Zero-ops static hosting; serverless functions for the 3 operations a browser can't safely do itself (see below) |
| **Vercel Serverless Functions** (Node runtime) | Backend (minimal) | `api/cloudinary-sign.js`, `api/ai-assistant.js`, `api/push-sender.js` | The only server-side code in the platform — everything else is a direct browser-to-Firestore call authorized by rules |
| **`firebase-admin`** | Serverless backend | Server-side ID token verification, privileged Firestore reads | Used exclusively inside `api/*.js` to verify a caller's token and role without trusting client-supplied claims |
| **Cloudinary** | File storage (primary) | Profile photos, business/event images, identity documents | Unsigned uploads for public assets (no secret needed client-side); signed `type: authenticated` uploads for identity documents, minted server-side |
| **Anthropic API** | AI | In-app AI assistant | Proxied through `api/ai-assistant.js` so the API key never reaches the browser |
| **Firebase Cloud Messaging (FCM)** | Push notifications | Native push delivery | Invoked only via `api/push-sender.js`, staff-triggered, fixed type allowlist — not wired to every in-app notification (see [`ALGORITHMS.md`](ALGORITHMS.md) §12) |

## Mobile stack (Capacitor)

| Technology | Layer | Purpose | Why used |
|---|---|---|---|
| **Capacitor** (`@capacitor/core`, `/cli`, `/ios`, `/android`) | Mobile shell | Wraps the same `dist/` web build as a native iOS/Android app | Ship one React codebase to web + mobile without a separate native app; `appId: org.congounity.platform` |
| **`@capacitor/network`** | Mobile | Offline/online detection | Drives the offline draft queue's sync trigger (see [`ALGORITHMS.md`](ALGORITHMS.md) §15-18) |
| **`@capacitor/preferences`** | Mobile storage | Local draft queue persistence (native) | Unencrypted key-value store — appropriate for non-sensitive queued form drafts |
| **`capacitor-secure-storage-plugin`** | Mobile storage | Encrypted storage for sensitive material | Kept deliberately separate from the (unencrypted) draft queue |
| **`capacitor-native-biometric`** | Mobile auth | Biometric gate (Face ID / fingerprint) | Native biometric prompt before sensitive actions |
| **`@capacitor-mlkit/barcode-scanning`** | Mobile | QR code scanning | Backs QR verification (see [`ALGORITHMS.md`](ALGORITHMS.md) §9) |
| **`@capacitor/app`** | Mobile | Deep link (App Links / Universal Links) handling | Backs deep-link validation (see [`ALGORITHMS.md`](ALGORITHMS.md) §9/19) |
| **`@capacitor/push-notifications`** | Mobile | Push token registration | Registers device tokens into `pushTokens`, consumed by `api/push-sender.js` |
| **`@capacitor/camera`**, **`@capacitor/geolocation`**, **`@capacitor/filesystem`** | Mobile | Camera capture, opt-in location, file access | Used by document upload, Nearby Services, and file-handling flows respectively |
| **`@capacitor/browser`**, **`@capacitor/splash-screen`**, **`@capacitor/status-bar`** | Mobile | In-app browser, launch screen, status bar theming | Standard Capacitor plugin set for a polished native shell |

## Developer tooling

| Technology | Layer | Purpose | Why used |
|---|---|---|---|
| **ESLint 9** (flat config, `eslint.config.js`) | Code quality | Lint gate — `npm run lint` | Zero-warning gate enforced before every commit round (see [`SDLC.md`](SDLC.md)) |
| **`eslint-plugin-react-hooks`**, **`eslint-plugin-react-refresh`** | Code quality | React-specific lint rules | Catches hook-rule violations and HMR-incompatible exports |
| **Vitest** | Testing | Test runner — `npm test` | Vite-native test runner, fast, ESM-first; 694/694 tests as of this document (see [`TESTING.md`](TESTING.md)) |
| **`@firebase/rules-unit-testing`** | Testing | Firestore Security Rules testing against a real emulator | The majority of the test suite's actual dependency — see [`TESTING.md`](TESTING.md) for why rules tests dominate |
| **Firebase CLI / Emulator Suite** | Testing + deployment | Local Firestore + Auth emulator; rules/indexes deploy | `firebase emulators:start --only firestore,auth` for local testing; `firebase deploy --only firestore:rules,firestore:indexes` for production rule/index deploys |
| **TypeScript** (present as a dependency, not the app language) | Type definitions only | `@types/react`, `@types/react-dom`; `capacitor.config.ts` | The application itself is plain JavaScript/JSX, not TypeScript — TS is present only for editor type-checking support and Capacitor's own config file format |

## Client-side libraries

| Technology | Layer | Purpose | Why used |
|---|---|---|---|
| **`qrcode`** | Frontend | QR code generation for identity/license/certificate verification links | Renders the QR codes scanned by `qrScanner.js` (see [`ALGORITHMS.md`](ALGORITHMS.md) §9) |
| **`html2canvas`** + **`jspdf`** | Frontend | Client-side PDF/image export | Used for exportable document/wallet views without a server-side rendering service |

## Notably absent (by deliberate choice, not oversight)

| Not used | What's used instead | Why |
|---|---|---|
| Redux / Zustand / any global state library | React Context (language, low-bandwidth mode, mobile init) + direct Firestore subscriptions per page | Firestore is already the source of truth for almost all app state; most "state management" here is really data fetching, not client-side state that needs a store |
| A CSS framework (Tailwind, MUI, Chakra) | Plain, page-scoped CSS files | Full control across a dozen visually distinct government-service verticals, no framework opinions to work around |
| Firebase Cloud Functions | Vercel serverless functions (`api/*.js`) | Three small, independently deployable Node functions were sufficient; no need for the Functions runtime/deployment model |
| A traditional backend server (Express, etc.) | Direct browser-to-Firestore calls, authorized by `firestore.rules` | The security boundary is the database's own rules engine, not an API layer in front of it |
| GraphQL | Firestore's native query API | No API layer exists to put GraphQL in front of |
| End-to-end test framework (Playwright/Cypress) | Manual browser QA (`tests/MANUAL_TESTING.md`) | A known, documented gap — see [`TESTING.md`](TESTING.md) "Known gaps" |
