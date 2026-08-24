# Congo Unity — Repository Architecture

> Part of the [documentation index](README.md). Covers Section 17 (Repository Architecture) of the engineering documentation package. Directory contents and counts below are verified against the actual repository at commit `1aa91cf`, not estimated.

## Top-level layout

```
congo-unity-platform/
├── src/                    React application source (see below)
├── api/                    Vercel serverless functions (3 files — the only server-side code)
├── tests/                  vitest test suite (36 files, 694 tests)
├── docs/                   Engineering documentation (this package)
├── public/                 Static assets served as-is (favicon, robots.txt, sitemap.xml)
├── firestore.rules         Firestore Security Rules — the actual authorization boundary
├── firestore.indexes.json  Composite index definitions
├── storage.rules           Firebase Storage rules (secondary file store)
├── firebase.json           Firebase project config (emulator ports, rules/index paths)
├── capacitor.config.ts     Capacitor mobile shell config (appId: org.congounity.platform)
├── vite.config.js          Vite build config
├── vitest.config.js        Test runner config
├── eslint.config.js        ESLint flat config
└── package.json            Dependencies + npm scripts (dev, build, lint, test, emulators)
```

## `src/` — the application

| Directory | File count | Responsibility |
|---|---|---|
| `src/pages/` | 232 `.jsx` files | One file per route/screen — citizen-facing pages, admin/ministry/registry dashboards, public directories, verification pages. The largest directory by a wide margin, reflecting the platform's breadth (a dozen government-service verticals, each with citizen + staff-facing pages) |
| `src/services/` | 115 `.js` files | Pure Firestore-calling functions, one file per domain (e.g. `businessesService.js`, `crisisReportsService.js`, `driverLicensesService.js`). Pages call services; services call Firestore directly. No service ever bypasses `firestore.rules` — they're a convenience/reuse layer, not a second authorization point (see [`ALGORITHMS.md`](ALGORITHMS.md) §11's note on `universalRegistrySearchService.js`) |
| `src/components/` | Shared UI | Cross-page components: `Navbar.jsx`, `Avatar.jsx`, the `Protected*` route guard family (`ProtectedRoute`, `ProtectedAdmin`, `ProtectedGovStaff`, `ProtectedMinistryStaff`, `ProtectedRegistryStaff`, `ProtectedRegistryAdmin`, `ProtectedAnyRegistryStaff`, `ProtectedSupportStaff`), `ErrorBoundary.jsx`, `LanguageSwitcher.jsx`, plus domain-specific shared widgets (`StartupFounderManager.jsx`, etc.) and an `admin/` subdirectory for admin-only shared components |
| `src/hooks/` | 15 files | Reusable stateful logic: `useIdentity.js` (citizen ID generation — [`ALGORITHMS.md`](ALGORITHMS.md) §8), `useUserRole.js`/`useMinistryRole.js`/`useRegistryRole.js` (role resolution — §2), `useNotifications.js`, upload hooks per domain (`useBusinessImageUpload.js`, `useIdDocumentUpload.js`, etc.), `useDebouncedValue.js` (search debouncing — §11) |
| `src/mobile/` | 10 files | Every Capacitor-native-only addition: `draftQueue.js`, `deepLinks.js`, `qrScanner.js`, `network.js`, `offlineCache.js`, `biometrics.js`, `secureStorage.js`, `pushNotifications.js`, `location.js`, `platform.js`. This directory is the entire mobile-specific surface area — everything else in `src/` is shared between web and mobile builds unchanged |
| `src/i18n/` | 4 files | Translation infrastructure: `LanguageContext.jsx`, `translations.js`, `useLanguage.js` |
| `src/seo/` | 1 file | `pageMeta.js` — per-route title/meta/OG tag definitions, added for the V12.0 public launch pass |
| `src/App.jsx` | 1 file | The route table — 145+ `<Route>` entries, each wrapped in the appropriate `Protected*` guard where the route isn't meant to be public |
| `src/firebase.js` | 1 file | Firebase SDK initialization, environment-configurable via `VITE_FIREBASE_*` env vars |

## `api/` — the entire server-side surface

Exactly 3 files, each an independent Vercel serverless function:

| File | Purpose |
|---|---|
| `api/cloudinary-sign.js` | Mints signed Cloudinary upload/delivery URLs after verifying the caller's Firebase ID token |
| `api/ai-assistant.js` | Proxies AI assistant requests to the Anthropic API so the API key stays server-side |
| `api/push-sender.js` | The only code path that can call FCM — verifies caller role + notification type allowlist |

This directory being exactly 3 small files (not a conventional `routes/`, `controllers/`, `models/` backend structure) is itself an architectural statement — see [`ARCHITECTURE.md`](ARCHITECTURE.md) "Backend / serverless architecture" for why the rest of the platform needs no backend at all.

## `tests/`

36 test files plus `MANUAL_TESTING.md` (the manual QA checklist). Test files are named per domain, mirroring the `src/services/` domain split rather than mirroring individual page/component files — because what's actually under test is `firestore.rules` behavior for a domain, not a specific React component's render output (see [`TESTING.md`](TESTING.md)).

## `docs/`

This documentation package. See [`README.md`](README.md) (the documentation index) for the full map.

## `public/`

Static files served verbatim, not processed by Vite: `favicon.svg`, `icons.svg`, `robots.txt`, `sitemap.xml` — the last two added during the V12.0 SEO pass for public discoverability.

## Root-level config files

| File | Purpose |
|---|---|
| `firestore.rules` | The authorization boundary — see [`ALGORITHMS.md`](ALGORITHMS.md) §3 and every domain-specific algorithm that cites it |
| `firestore.indexes.json` | Composite indexes required by the app's actual queries (e.g. multi-field `where` + `orderBy` combinations) |
| `storage.rules` | Firebase Storage rules — present, though Cloudinary is the primary file store in practice |
| `firebase.json` | Emulator port configuration, rules/index file paths |
| `capacitor.config.ts` | Mobile shell configuration |
| `vite.config.js` / `vitest.config.js` | Build and test runner configuration |
| `eslint.config.js` | Lint rules (flat config format, ESLint 9) |

## A note on repository hygiene

Two stray files are present at `src/App-Backup.jsx` and `src/AppCSS-Backup.cs` — leftover manual backups from earlier development, not imported or referenced by any active code path (confirmed: `App.jsx` and `App.css` are the files actually built). They are called out here for transparency rather than silently omitted; removing them is a trivial, non-functional cleanup a reader should not mistake for a live second copy of the app.
