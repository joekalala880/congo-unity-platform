# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Environment variables

Copy `.env.example` to `.env` and fill in your own values — `.env` is
git-ignored and should never be committed.

| Variable | Used for |
| --- | --- |
| `VITE_CLOUDINARY_CLOUD_NAME` | Profile photo uploads (Register / Edit Profile) — your Cloudinary cloud name |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | An **unsigned** Cloudinary upload preset (Cloudinary dashboard → Settings → Upload → Upload presets) |

These are safe to expose in client-side code: the app only ever performs
unsigned Cloudinary uploads, so no Cloudinary API secret is used anywhere
in this repository.

## Identity document uploads

Identity documents (passport/voter card/national ID, uploaded from
`UploadID.jsx`) are **not** uploaded the same way as profile photos.
Profile photos are meant to be public, so an unsigned Cloudinary preset is
fine for them. ID documents are sensitive PII — an unsigned upload's
resulting URL is publicly viewable by anyone who ever obtains it, with no
expiry and no authentication, which isn't an acceptable exposure for a
passport scan. So this feature uploads documents as Cloudinary
`type: "authenticated"` assets, which Cloudinary won't serve without a
valid signature.

Generating that signature requires the Cloudinary **API secret**, which can
never live in frontend code. That's what `api/cloudinary-sign.js` is for —
a small serverless function (written for Vercel's Node.js runtime) that:

1. Verifies the caller's Firebase ID token (via `firebase-admin`) before
   doing anything.
2. `action: "upload"` — mints a per-request Cloudinary upload signature
   scoped to `identityDocuments/{uid}/`, `type: authenticated`. Only a
   signed-in user can get one, and only for their own uid.
3. `action: "view"` — checks the caller's `congoleseProfiles` document has
   `role: "admin"` (server-side, via Firestore Admin SDK — not just
   trusting the client), then returns a signed Cloudinary delivery URL for
   a given document.

### Deploying this function

The function lives in this repo's `api/` directory, which Vercel picks up
automatically if you deploy this project there (`vercel` CLI or the Vercel
dashboard, no extra config needed — it'll build the Vite frontend and the
`/api/cloudinary-sign` function together).

It needs these environment variables set **on Vercel**, not in `.env`
(these must never reach the browser):

| Variable | Used for |
| --- | --- |
| `CLOUDINARY_CLOUD_NAME` | Your Cloudinary cloud name |
| `CLOUDINARY_API_KEY` | Cloudinary dashboard → Settings → API Keys |
| `CLOUDINARY_API_SECRET` | Same page — **never** put this in `VITE_`-prefixed vars or commit it |
| `FIREBASE_SERVICE_ACCOUNT_KEY` | The full JSON from Firebase Console → Project Settings → Service Accounts → Generate new private key, as a single-line string |
| `CLOUDINARY_DELIVERY_TOKEN_KEY` | Optional. Cloudinary dashboard → Settings → Security → Strict token authentication. If set, admin "view" URLs expire after 10 minutes instead of staying valid indefinitely. |

Once deployed, set `VITE_ID_DOCUMENT_SIGNING_ENDPOINT` (in your `.env`, and
in whatever hosts the frontend) to that function's URL, e.g.
`https://your-app.vercel.app/api/cloudinary-sign`.

The `"view"` action is called from `/admin/verifications`' "View Document"
button.

## Account suspension — current limits and a proposed fix

`/admin/users` can "suspend" an account, and `ProtectedRoute`/`ProtectedAdmin`
block a suspended user from every route they gate, redirecting to
`/account-suspended`. **This is an app-level status flag, not a true Firebase
Auth account lock.** A suspended user's email/password still work — Firebase
Auth itself has no idea they've been suspended. Only this app's own checks
(`useAccountStatus`, read on every protected-route render) treat them as
restricted. If you called Firebase's REST/Admin APIs directly, or a future
feature forgot to route through `ProtectedRoute`, that boundary wouldn't
apply.

Actually disabling sign-in requires the **Admin SDK** (`admin.auth().updateUser(uid, { disabled: true })`),
which — like the Cloudinary signing endpoint above — can only run
server-side, never in the browser. This isn't built. A proposed design,
following the same pattern as `api/cloudinary-sign.js`:

1. A new serverless function, e.g. `api/admin-suspend-user.js`, verifying
   the caller's Firebase ID token and that their own profile has
   `role: "admin"` (same pattern as the `"view"` action).
2. On suspend: call `admin.auth().updateUser(targetUid, { disabled: true })`,
   then write `status: "suspended"` to Firestore (so the existing UI/rules
   layer stays in sync) — Firebase Auth would then reject the user's
   *existing* session token on next refresh and block any new sign-in
   attempt outright, not just app-level routes.
3. On reactivate: `admin.auth().updateUser(targetUid, { disabled: false })`,
   then restore the Firestore status.
4. Reuses the same `FIREBASE_SERVICE_ACCOUNT_KEY` env var already required
   for `api/cloudinary-sign.js` — no new secret needed, just a new function
   and a call to it from `/admin/users`' suspend/reactivate buttons.

## Mobile app (Capacitor) — V11.0

The iOS/Android apps are this same React/Vite web app wrapped by
[Capacitor](https://capacitorjs.com/), not a separate codebase. Every page,
service, and Firestore rule is shared with the web app — there is no second
backend. Capacitor was chosen over a React Native rewrite specifically to
reuse the ~150+ existing page components as-is; native plugin JS (camera,
biometrics, push, secure storage, deep links, geolocation) bridges the gaps
web APIs can't reach.

### Local setup

```bash
npm install
npm run build          # produces dist/, which Capacitor wraps
npx cap sync            # copies dist/ + installed plugins into ios/ and android/
```

`npx cap sync` must be re-run after any `npm run build` whose output you want
reflected in the native shells, and after adding/removing a Capacitor plugin.

### Building for iOS / Android

This repo's `ios/` and `android/` directories are the full, committed
Capacitor-generated native projects. Opening and building them requires
tooling this environment did not have installed and that this session could
not verify:

- **iOS**: full Xcode (not just Command Line Tools) + CocoaPods, then
  `npx cap open ios` → build/run from Xcode, or `npx cap run ios`.
- **Android**: Android Studio + the Android SDK, then `npx cap open android`
  → build/run from Android Studio, or `npx cap run android`.

Every V11.0 change was written, unit-tested (vitest), and browser-verified,
but **no native iOS/Android build has actually been compiled or run** — see
the final V11.0 report for exactly what that does and doesn't cover.

### Environment configuration

Set `VITE_APP_ORIGIN` in `.env` before building a native bundle — see
`.env.example`. Native builds run inside a WebView whose own origin
(`capacitor://localhost` / `https://localhost`) is **not** this app's real
domain, so anything that builds an absolute URL (QR codes, shareable
verification links) needs `VITE_APP_ORIGIN` explicitly, via
`src/mobile/platform.js`'s `getAppOrigin()`. No production domain is
hardcoded anywhere in this repo (there isn't a confirmed one yet) — if this
is left unset, `getAppOrigin()` logs a console error and falls back to the
WebView's own (broken, for this purpose) origin rather than silently baking
in a guess.

### Firebase configuration

Uses the exact same `src/firebase.js` config and SDK calls as the web app —
no separate mobile Firebase config, no `google-services.json` /
`GoogleService-Info.plist` wiring was added, since this app only uses the
Firebase **JS** SDK (Auth/Firestore/Storage) inside the WebView, not native
Firebase SDKs. That also means there are no popup-based auth flows to break
in a WebView (confirmed by audit) — everything goes through
`signInWithEmailAndPassword` / `createUserWithEmailAndPassword` /
`sendPasswordResetEmail`, all of which work identically inside a Capacitor
WebView.

### Deep links & App Links / Universal Links

- `src/mobile/deepLinks.js` validates every incoming URL against a fixed
  allowlist of real route patterns (jobs, scholarships, government
  services, wallet, alerts, verification, etc.) before navigating — nothing
  unrecognized is ever opened.
- `android/app/src/main/AndroidManifest.xml` has an App Links
  `<intent-filter android:autoVerify="true">` scaffold with
  `android:host="REPLACE_WITH_PRODUCTION_DOMAIN"` — a deliberate placeholder,
  since this repo has no confirmed production domain. Before shipping,
  replace that host and publish a matching `/.well-known/assetlinks.json`
  on that domain, or Android silently falls back to a disambiguation dialog
  instead of opening the app.
- iOS Universal Links (an equivalent `applinks:` associated domain entry +
  a hosted `apple-app-site-association` file) were **not** added — same
  blocker (no confirmed domain), and it requires an Apple Developer Team ID
  this session doesn't have. Add it alongside the Android host once a real
  domain and Apple team are available.

### Push notifications

`src/mobile/pushNotifications.js` requests permission, registers the device
token with `@capacitor/push-notifications`, and saves it to the new
`pushTokens` Firestore collection (self-service rules: a user can only
read/write their own tokens). Tapping a notification routes through the same
deep-link allowlist as `deepLinks.js`. No push actually gets **sent** from
this codebase yet — there is no server-side trigger (Cloud Function) that
reads `pushTokens` and calls FCM; that's the next piece needed to make push
notifications functional end-to-end.

### Offline strategy

- `src/mobile/network.js` — `useNetworkStatus()` hook (Capacitor `Network`
  plugin natively, `navigator.onLine` + online/offline events on web).
- `src/components/mobile/OfflineBanner.jsx` — shows when offline, with a
  "last synced" time.
- `src/mobile/draftQueue.js` — a generic local action queue: enqueue a draft
  while offline → sync when back online → per-draft retry on failure →
  explicit `conflict` status (via `createConflictError()`) when a
  registered handler detects the server record changed underneath it,
  instead of silently overwriting it.
- `src/mobile/offlineCache.js` — read-through cache for **public** directory
  data only (e.g. Emergency Resources). Fetches fresh data when reachable
  and refreshes the cache; falls back to the last cached list, clearly
  labeled as cached with an age, when the fetch fails.

None of this is wired into every page — it was applied to the
highest-value, most clearly public/offline-safe surface (Emergency
Resources) as a working reference implementation. Extending
`loadDirectoryWithFallback()` to other public directories (hospitals,
schools, legal aid, courts) is straightforward and listed as a V12
recommendation.

### Secure local storage

`src/mobile/secureStorage.js` wraps `capacitor-secure-storage-plugin`
(iOS Keychain / Android Keystore-encrypted SharedPreferences) on native.
On web it falls back to `sessionStorage`, which is **not encrypted** — that
fallback is documented in the module itself as suitable only for
low-sensitivity, short-lived values, never credentials or documents.
Firebase Auth's own token storage is unchanged (the Firebase JS SDK manages
that internally); this module is for app-specific values like the
biometric-lock-enabled flag.

### Biometric app lock

`src/mobile/biometrics.js` + `src/components/mobile/BiometricGate.jsx` gate
**re-entry to an already-valid app session** with Face ID / Touch ID /
Android biometrics, opt-in only, native platforms only. This is explicitly
not a replacement for backend authorization — it has no ability to
grant, extend, or deny access to any actual data; Firestore rules are the
only real authorization boundary, unchanged by this feature.

### Release process (not performed this session)

Per this project's V11.0 scope, the following are deliberately **not**
done: publishing to the App Store or Google Play, deploying Firestore
rules, or any production release. See the V11.0 final report for the full
list of what's left before either store submission is realistic.

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
