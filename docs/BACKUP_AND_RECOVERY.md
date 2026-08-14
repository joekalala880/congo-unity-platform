# Congo Unity Platform — Backup Strategy & Disaster Recovery

**Status: plan only.** No backup has actually been configured or tested
by this session — that requires access to the live Firebase project's
billing/console (scheduled exports need a Cloud Storage bucket and a
Cloud Scheduler job, both real-money resources) which this session does
not have. This documents what to set up and the recovery procedure once
it exists.

## Part 1 — Backup Strategy

### What gets backed up

| Data | Mechanism | Frequency |
| --- | --- | --- |
| Firestore (all collections) | [Managed Firestore export](https://firebase.google.com/docs/firestore/manage-data/export-import) to a Cloud Storage bucket, via `gcloud firestore export` on a Cloud Scheduler cron | Daily |
| Firestore rules & indexes | Already version-controlled — `firestore.rules` / `firestore.indexes.json` in this git repository | Every commit |
| Cloudinary-hosted files | Cloudinary's own backup/versioning (paid tier feature) or a periodic sync to a separate Cloud Storage bucket | Weekly, or per Cloudinary plan |
| Application source code | This git repository + its remote | Every push |
| Environment configuration | **Never backed up as plaintext** — see "Access control" below | N/A |

### Storage location

The Firestore export bucket should be a **separate** Cloud Storage bucket
from the one Cloudinary/Firebase Storage already uses for uploads, in the
same GCP project as the Firebase project (co-located avoids cross-region
egress cost and latency), with [bucket-level retention](https://cloud.google.com/storage/docs/bucket-lock)
matching the retention table below.

### Retention

Matches `docs/DATA_RETENTION.md`'s per-record-type table where practical
(a database-level export can't selectively retain individual documents
differently) — recommended: keep daily exports for 30 days, plus one
monthly export retained for 1 year, satisfying both "can recover from a
recent mistake" and "can reconstruct the general state of the platform a
while back" without keeping every daily snapshot forever.

### Encryption

Google Cloud Storage encrypts data at rest by default (Google-managed
encryption keys) for both the primary Firestore data and any export
bucket — no additional configuration needed for baseline encryption.
[Customer-managed encryption keys](https://cloud.google.com/storage/docs/encryption/customer-managed-keys)
are an available upgrade if the platform's data-sensitivity review
(identity documents, health/justice records) later requires it — a
decision for whoever owns that legal/policy review, not made here.

### Access control

Only the project's GCP IAM admins should have access to the export
bucket — the same principle `firestore.rules` applies everywhere else
in this app (narrowest access that does the job). The service account
credentials used by `api/cloudinary-sign.js`, `api/ai-assistant.js`, and
`api/push-sender.js` (`FIREBASE_SERVICE_ACCOUNT_KEY`) should **not** also
have export-bucket write access — those functions have no reason to
touch backups.

### Testing restoration

**Required before this plan is considered "done," not optional**:
restore a real export into a **non-production** Firebase project (the
staging project from `docs/STAGING.md` is the natural target) and verify
the app functions against the restored data. This has not been performed
by this session (no project to restore into exists yet); it's the first
concrete action item once staging is provisioned.

## Part 2 — Disaster Recovery

For each scenario: how it's detected, what to do immediately
(containment), how to recover, how to verify the fix, and who to tell.

### Firestore outage (Google Cloud incident)

- **Detection**: app-wide errors on every read/write; check the
  [Google Cloud Status Dashboard](https://status.cloud.google.com/).
- **Containment**: nothing to contain — this is a provider-side outage,
  not something the platform caused. Put a maintenance notice on the
  frontend if the outage is prolonged (no such notice component exists
  yet — see "Known gaps" below).
- **Recovery**: wait for Google to resolve it; no platform-side action
  restores Firestore availability.
- **Verification**: run the smoke test from
  `docs/PRODUCTION_DEPLOYMENT.md`'s runbook once Cloud Status reports
  resolution.
- **Communication**: status update via whatever public channel the
  platform owner designates (not built into this app).

### Accidental bad rules deployment

- **Detection**: a spike in `permission-denied` errors immediately after
  a `firebase deploy --only firestore:rules`; this session's own
  experience this pass (see final report) shows how disruptive even an
  unintentional rules/deployed-state mismatch is.
- **Containment**: stop any further deploys.
- **Recovery**: `git log -- firestore.rules` to find the last known-good
  commit, then `firebase deploy --only firestore:rules` again with that
  version checked out. Firestore rules deploys are themselves
  near-instant to roll back — the previous ruleset is just another
  deploy away, not a restore-from-backup operation.
- **Verification**: re-run the full emulator suite (`npm test` against
  the emulator) against the rolled-back rules file locally first, then
  re-run the production smoke test.
- **Communication**: internal only, unless citizen-facing errors were
  visible for a meaningful window.

### Data corruption (bad migration, buggy write path)

- **Detection**: reports from users or admins of impossible/wrong data;
  `docs/DATA_RETENTION.md`-adjacent audit logs can help pinpoint when a
  bad write started.
- **Containment**: disable the specific feature/write path if isolable
  (e.g. via a code deploy removing the write call), otherwise consider a
  broader read-only mode.
- **Recovery**: restore the affected collection(s) from the most recent
  clean Firestore export (Part 1) into a **staging** project first, hand-
  verify the data, then selectively re-import only the affected
  collection(s) — never a blind full-database restore over live data
  without staging verification first, since that would also discard
  every legitimate write since the export.
- **Verification**: spot-check restored records against what
  users/admins reported as wrong.
- **Communication**: affected users if individually identifiable and the
  corruption affected something citizen-visible.

### Cloudinary / storage failure

- **Detection**: upload failures across the app; check
  [Cloudinary's status page](https://status.cloudinary.com/).
- **Containment**: none needed provider-side; if it's a Congo Unity
  Cloudinary account issue (quota, billing), that's directly actionable.
- **Recovery**: once Cloudinary is available again, uploads resume
  automatically (no queued-upload replay exists in this codebase for
  failed web uploads — V11.0's mobile draft queue at
  `src/mobile/draftQueue.js` handles offline retry for mobile, but that's
  a different failure mode than a Cloudinary-side outage).
- **Verification**: perform a real test upload (profile photo is lowest-
  risk) after recovery.
- **Communication**: internal, unless prolonged.

### Frontend outage (hosting provider down)

- **Detection**: the site itself is unreachable; check the hosting
  provider's status page.
- **Containment**: none — provider-side.
- **Recovery**: wait for the provider, or (if the outage is prolonged and
  a second hosting target was pre-configured) redeploy to a backup
  host — no such backup host is configured today; **recommended for V13**
  if uptime requirements justify the added complexity.
- **Verification**: load the homepage and confirm the smoke test passes.
- **Communication**: public status update via the platform owner's
  designated channel.

### API/backend outage (`api/*.js` serverless functions down)

- **Detection**: AI Assistant, identity document upload, or push sending
  specifically fail while the rest of the app (Firestore-only pages)
  works fine — these three functions are the only backend beyond
  Firebase itself.
- **Containment**: none needed beyond confirming the blast radius is
  limited to those three features.
- **Recovery**: redeploy the functions (same hosting provider as the
  frontend, per `docs/PRODUCTION_DEPLOYMENT.md`); check
  `FIREBASE_SERVICE_ACCOUNT_KEY`/`CLOUDINARY_*`/`ANTHROPIC_API_KEY`
  env vars weren't lost in the process.
- **Verification**: exercise each of the three features once redeployed.
- **Communication**: internal, unless prolonged.

### Compromised secret

- **Detection**: unexpected API usage/billing spike, or a secret
  observed somewhere it shouldn't be (see this session's secret-scan
  findings in the final V12.0 report — none found, but this is the
  procedure for if one ever is).
- **Containment**: immediately rotate the specific credential
  (Cloudinary API secret, `FIREBASE_SERVICE_ACCOUNT_KEY`, or
  `ANTHROPIC_API_KEY`) at its source (Cloudinary dashboard, Firebase
  Console → Service Accounts, Anthropic Console), then update the
  hosting provider's environment variable.
- **Recovery**: redeploy the affected function(s) with the new secret.
- **Verification**: confirm the old credential no longer works (most
  providers report this directly after rotation) and the app still
  functions with the new one.
- **Communication**: depends on what the secret could have accessed —
  a full incident writeup for anything that touched citizen data.

## Known gaps (recommended for V13)

- No maintenance-mode notice component exists for the "Firestore outage"
  scenario above.
- No pre-configured backup hosting target for the frontend.
- No queued-retry for failed web (non-mobile) uploads during a Cloudinary
  outage.
- Restoration has never actually been tested (blocked on a real project
  to restore into).
