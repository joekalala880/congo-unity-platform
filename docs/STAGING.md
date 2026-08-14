# Congo Unity Platform — Staging Environment Plan

**Status: plan only — no staging environment has been provisioned by this
session.** Provisioning a real staging Firebase project, a real staging
hosting deployment, or real staging secrets all require access (a Firebase
console account, a hosting provider account, billing) this session does
not have. This document is what to set up, in what order, once that
access exists — not a claim that it's already running.

## Why a separate staging project, not just a staging build

`src/firebase.js` was made environment-configurable in this release (see
the commit adding `VITE_FIREBASE_*` env vars) specifically so a staging
build can point at a **different Firebase project** — separate Firestore
database, separate Auth user pool, separate Storage bucket — rather than
a staging *build* of the frontend still talking to the same production
data. Testing against production data from a "staging" deploy isn't real
staging; a citizen's real application shouldn't be visible to whoever is
poking at a staging build.

## What staging needs, in order

1. **A second Firebase project** (e.g. `congo-unity-platform-staging`),
   created in the Firebase console. Enable Authentication (email/password,
   matching production), Firestore, and Storage on it.
2. **Deploy `firestore.rules` and `firestore.indexes.json` to the staging
   project** (not production — see `docs/PRODUCTION_DEPLOYMENT.md` for
   why these are never auto-deployed by this session):
   ```bash
   firebase use congo-unity-platform-staging
   firebase deploy --only firestore:rules,firestore:indexes
   ```
3. **A staging `.env`** (never committed) with:
   ```
   VITE_FIREBASE_API_KEY=<staging project's value>
   VITE_FIREBASE_AUTH_DOMAIN=<staging project's value>
   VITE_FIREBASE_PROJECT_ID=congo-unity-platform-staging
   VITE_FIREBASE_STORAGE_BUCKET=<staging project's value>
   VITE_FIREBASE_MESSAGING_SENDER_ID=<staging project's value>
   VITE_FIREBASE_APP_ID=<staging project's value>
   VITE_CLOUDINARY_CLOUD_NAME=<see "Cloudinary" below>
   VITE_CLOUDINARY_UPLOAD_PRESET=<a staging-only unsigned preset>
   VITE_ID_DOCUMENT_SIGNING_ENDPOINT=<staging deployment's /api/cloudinary-sign URL>
   VITE_APP_ORIGIN=<staging frontend's real URL, once deployed>
   ```
4. **Staging Cloudinary folder or account.** Cheapest safe option: reuse
   the same Cloudinary account but with folder prefixes staging already
   uses implicitly via `api/cloudinary-sign.js`'s `FOLDER_BY_SERVICE` map
   — however, that map is uid-scoped, not environment-scoped, so a
   staging upload and a production upload from the same account MIX in
   the same folders today. **Recommended before relying on staging
   uploads**: either a fully separate Cloudinary account for staging, or
   add an environment prefix to `FOLDER_BY_SERVICE`'s folder paths (a
   small code change, not done in this pass since it touches the
   production upload path and needs its own careful review).
5. **Staging serverless functions** — deploy `api/cloudinary-sign.js`,
   `api/ai-assistant.js`, and `api/push-sender.js` to a staging hosting
   deployment (see `docs/PRODUCTION_DEPLOYMENT.md`'s hosting section —
   the same provider, a different project/environment) with their own
   `FIREBASE_SERVICE_ACCOUNT_KEY` (the staging project's service
   account, never production's), `CLOUDINARY_API_KEY`/`_SECRET`, and
   `ANTHROPIC_API_KEY` (a staging/test key if the provider offers one, to
   avoid staging traffic consuming production API quota/budget).
6. **Staging AI config** — `ANTHROPIC_API_KEY` as above. No other AI
   config exists in this codebase to separate (model name is hardcoded
   as `claude-sonnet-5` in `api/ai-assistant.js`, same for both
   environments — reasonable, since the model choice isn't
   environment-specific).
7. **Staging push config** — Firebase Cloud Messaging is tied to the
   Firebase project itself (step 1), so it's automatically staging-scoped
   once the staging project exists; no separate FCM setup needed beyond
   that.

## What staging is for

Final QA before production: running the full E2E golden-path checks
(see `docs/PRODUCTION_DEPLOYMENT.md`'s runbook step 8), a real mobile
build pointed at staging (`VITE_FIREBASE_*` + `VITE_APP_ORIGIN` set to
staging values), and load testing (Phase 37/47) — **never** load-test
production.

## Tests never point here

`tests/*.test.js` only ever talk to the local Firebase Emulator
(`firebase.json`, port 8080/9099) — confirmed by this session's codebase
audit. Nothing about setting up staging changes that; the emulator suite
and staging are two separate, non-overlapping verification layers.
