# Congo Unity Platform — Production Deployment Plan

**Status: plan only. Nothing in this document has been executed.** Per
the V12.0 spec's explicit deployment boundary, this session did not
deploy Firestore rules, indexes, the backend, or the frontend; did not
touch DNS; and did not publish either mobile app. This is the exact plan
for when the platform owner gives explicit approval to proceed —
including the exact commands — not a record of anything already done.

## 1. Production domain

No production domain is confirmed anywhere in this repository — every
placeholder (`VITE_APP_ORIGIN`, the Android App Links host in
`AndroidManifest.xml`, the sitemap's `REPLACE_WITH_PRODUCTION_DOMAIN`)
says so explicitly rather than guessing one. Once the platform owner
chooses a domain (e.g. `congounity.org` or `congounity.cd`):

1. Register it (not performed by this session — a real purchase/legal
   step for the platform owner).
2. Point DNS at the chosen hosting provider (step 3 below) per that
   provider's instructions — typically an `A`/`ALIAS` record for the
   apex domain and a `CNAME` for `www`.
3. Decide the canonical host: this plan recommends redirecting
   `www` → apex (or vice versa — either is fine, but pick one and redirect
   the other) so search engines and users always land on one canonical
   URL, matching the `<link rel="canonical">` tags `src/seo/pageMeta.js`
   already emits.
4. Set `VITE_APP_ORIGIN=https://<chosen-domain>` in production
   environment config (used by `src/mobile/platform.js`'s
   `getAppOrigin()` for QR/verification links, and by
   `src/seo/pageMeta.js` for canonical/OG URLs).
5. Replace every `REPLACE_WITH_PRODUCTION_DOMAIN` placeholder:
   `public/robots.txt`'s `Sitemap:` line, `public/sitemap.xml`'s 25 URLs,
   and `android/app/src/main/AndroidManifest.xml`'s App Links
   `android:host`.
6. Publish `/.well-known/assetlinks.json` on that domain (required for
   Android App Links `autoVerify` to work — see V11.0's mobile
   documentation in `README.md`).
7. Add iOS Universal Links (an `applinks:` associated domain entry +
   a hosted `apple-app-site-association` file) — not yet done anywhere
   in this codebase; needs an Apple Developer Team ID this session
   doesn't have.

**No DNS change, domain purchase, or `assetlinks.json`/`apple-app-site-
association` publish has been performed.**

## 2. Frontend hosting

This app is a static Vite build (`npm run build` → `dist/`) plus three
serverless functions under `api/`. Either Vercel or Firebase Hosting work
without code changes:

- **Vercel** (the `api/` functions are already written in Vercel's
  serverless function format — this is the path of least friction):
  - Connect the git repository in the Vercel dashboard.
  - Build command: `npm run build`. Output directory: `dist`.
  - SPA fallback: Vercel serves `api/*.js` as functions automatically and
    falls back to `index.html` for unmatched routes by default for Vite
    projects — confirm this in the Vercel project's "Rewrites" setting if
    any client-side route 404s.
  - Set every environment variable from `.env.example` (Section
    "V12.0 Phase 2/3" through the Cloudinary/AI/push sections) in the
    Vercel project's Environment Variables screen, split correctly
    between **client** (`VITE_*`, safe to expose) and **server-only**
    (`FIREBASE_SERVICE_ACCOUNT_KEY`, `CLOUDINARY_API_SECRET`,
    `ANTHROPIC_API_KEY` — never `VITE_`-prefixed, per `README.md`'s
    existing warning).
  - Caching headers: Vercel's default static-asset caching is
    appropriate for the hashed `dist/assets/*` files Vite produces; no
    custom config needed.
- **Firebase Hosting** (alternative if the platform owner prefers one
  provider for everything): would need the three `api/*.js` functions
  ported to Cloud Functions for Firebase instead (a real code change,
  not just a config change — not done in this pass since Vercel's format
  is what's already written and tested).

**No hosting deployment has been performed.**

## 3. Backend/API hosting

The three functions (`api/cloudinary-sign.js`, `api/ai-assistant.js`,
`api/push-sender.js`) deploy alongside the frontend automatically on
Vercel (step 2) — there's no separate backend to stand up. Each:

- Verifies the caller's Firebase ID token server-side before doing
  anything (never trusts a client-supplied identity).
- Reads its secrets from environment variables only, never a committed
  file.
- Has CORS set to `Access-Control-Allow-Origin: *` — safe here because
  authorization is enforced by the ID token check inside each function,
  not by origin — but worth a second look during the actual deployment
  review in case the platform owner wants to restrict it to the
  production origin specifically.
- Needs rate limiting (Phase 26/35) — **not implemented in this
  codebase**. Vercel's platform-level abuse protection provides a
  baseline; a per-user rate limit inside each function (e.g. checking a
  request-count field before proceeding) is recommended for V13,
  especially for `api/ai-assistant.js` given LLM API cost.

## 4. Firebase production deployment plan (exact commands, not executed)

```bash
# 1. Confirm you're targeting the PRODUCTION project, not staging:
firebase use congo-unity-platform

# 2. Deploy Firestore rules only:
firebase deploy --only firestore:rules

# 3. Deploy Firestore indexes only (separate from rules — a bad index
#    deploy and a bad rules deploy are different failure modes, and the
#    Firebase CLI supports deploying them independently, which keeps the
#    rollback for each simple and separate):
firebase deploy --only firestore:indexes

# 4. If Cloud Functions are ever added (not currently used — the three
#    api/*.js functions are Vercel functions, not Firebase Functions):
# firebase deploy --only functions

# 5. Firebase Hosting is NOT used by this plan (see Section 2) — no
#    `firebase deploy --only hosting` step.
```

**None of these commands have been run.** `firestore.indexes.json` was
prepared this release (10 composite indexes added — see the V12.0 final
report) specifically so this step is ready when approved.

## 5. Cloudinary production review

- **Folders**: `api/cloudinary-sign.js`'s `FOLDER_BY_SERVICE` map keeps
  identity documents and each service-application type in separate,
  uid-scoped folders — confirmed still accurate as of this release.
- **Upload signing**: identity/service-application documents use signed,
  `type: authenticated` uploads (never public); profile photos, business
  images, event images, crisis images, and gallery items use an
  **unsigned** preset — confirm that preset in the Cloudinary dashboard
  has reasonable `max_file_size`/`allowed_formats` restrictions
  configured server-side (client-side checks in each `use*Upload.js` hook
  are not a substitute — see the V12.0 final report's upload-security
  findings).
- **Transformations**: none audited as unsafe in this pass.
- **Access**: `CLOUDINARY_API_SECRET` and `CLOUDINARY_DELIVERY_TOKEN_KEY`
  must be set as Vercel server-only env vars (Section 2), never
  client-exposed.
- **Quotas**: confirm the Cloudinary plan's bandwidth/storage quota
  against expected launch traffic — not something this session can
  estimate without real usage data.

## 6. Google indexing launch plan (after production deployment — not before)

1. Verify domain ownership in [Google Search Console](https://search.google.com/search-console) (DNS TXT record or HTML file, per Search Console's instructions once the domain exists).
2. Submit `https://<domain>/sitemap.xml` in Search Console.
3. Use URL Inspection on the homepage and a few key public pages (Jobs,
   Businesses, Health Facilities) to request indexing.
4. Monitor the Coverage report for indexing errors over the following
   days/weeks.
5. Monitor Core Web Vitals in Search Console once enough real-user data
   accumulates (this takes real production traffic — cannot be measured
   in this session's environment).

**Indexing is not instant** — Google typically takes days to weeks to
crawl and index a new domain, and ranking takes longer still. Do not
promise citizens or stakeholders immediate search visibility.

## 7. Production runbook

Exact order for the actual go-live, once approved:

1. **Confirm backup** — a fresh Firestore export exists (see
   `docs/BACKUP_AND_RECOVERY.md`) before touching anything.
2. **Verify staging** — the full E2E golden-path checks (Section 9
   below) pass against staging (`docs/STAGING.md`).
3. **Deploy Firestore rules** — Section 4, command 2.
4. **Deploy Firestore indexes** — Section 4, command 3.
5. **Deploy backend** — the `api/*.js` functions deploy as part of the
   frontend deploy on Vercel (Section 2/3) — no separate step.
6. **Deploy frontend** — push/merge to the branch Vercel deploys from,
   or trigger a manual deploy.
7. **Smoke test** — load the homepage, confirm no console errors, confirm
   `robots.txt`/`sitemap.xml` are reachable.
8. **Verify auth** — register a real test account, log in, log out,
   password reset email arrives.
9. **Verify critical workflows** — at minimum: submit a government
   service application, view it in the Document Wallet, an admin/staff
   account can see and act on it; the AI Assistant responds; a QR code
   scans and resolves correctly.
10. **Verify monitoring** — confirm whatever error-tracking solution is
    configured (Phase 22/23 — not implemented in this codebase; see the
    V12.0 final report's known gaps) is receiving events.
11. **Verify mobile endpoints** — if a native build has been produced
    (blocked in this session's environment — see the V11.0 final
    report), confirm it can reach the production Firebase project and
    the three `api/*.js` endpoints.
12. **Verify SEO files** — `/robots.txt` and `/sitemap.xml` load
    correctly at the production domain with real URLs (not
    `REPLACE_WITH_PRODUCTION_DOMAIN`).
13. **Submit sitemap / Search Console** — Section 6.
14. **Monitor** — watch error rates and the metrics from Section 10 for
    the following hours/days.

## 8. Rollback plan

| Component | Rollback |
| --- | --- |
| **Frontend** | Vercel keeps every previous deployment; use the Vercel dashboard's "Promote to Production" on the last known-good deployment, or `vercel rollback` via the CLI. Near-instant. |
| **Firestore rules** | `git checkout <last-good-commit> -- firestore.rules && firebase deploy --only firestore:rules`. Near-instant — the previous ruleset is just another deploy. |
| **Firestore indexes** | Composite indexes can't be "rolled back" by un-deploying — an extra index is harmless (unused, costs a small amount of write overhead) so the safe move is almost always forward (fix `firestore.indexes.json` and redeploy), not backward. |
| **Backend (`api/*.js`)** | Same as frontend — part of the same Vercel deployment, rolls back together. |
| **Broken migration** | See `docs/BACKUP_AND_RECOVERY.md`'s "Data corruption" scenario — restore the affected collection(s) from the most recent clean export into staging first, verify, then selectively restore. Never a blind full-database restore over live production data. |
| **Mobile release** | Not applicable yet — no native build has been produced or submitted (V11.0/V12.0 both stopped before app store submission). Once a release exists: use TestFlight's/Play Console's own rollback-to-previous-build feature. |
| **AI config** (`ANTHROPIC_API_KEY`, model name) | Revert the env var / the hardcoded model string in `api/ai-assistant.js` and redeploy — same mechanism as any other backend rollback. |

**Never deploy without having confirmed the rollback path for what you're
about to change** — this table exists so that check takes seconds, not a
scramble mid-incident.

## 9. Golden-path E2E checks (referenced above, detailed list)

See the V12.0 final report's "E2E verification" section for exactly
which of these were exercised in this session's environment (browser-
based, against the emulator/dev project) versus which require a real
staging deployment to verify end-to-end.
