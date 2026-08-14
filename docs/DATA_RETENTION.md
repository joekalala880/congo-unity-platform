# Congo Unity Platform — Data Retention Policy (Draft)

**Status: draft, pending legal/policy review** — same status as `/privacy`,
`/terms`, and `/ai-disclosure` (see `src/components/LegalReviewBanner.jsx`).
This document states what the platform's data lifecycle **should be**
based on the nature of each record type; where retention isn't yet
technically enforced (no scheduled deletion job exists in this codebase),
that's called out explicitly rather than implied.

## Principle

Not everything is kept forever, and not everything can be deleted on
request. Two categories:

- **Official / audit records** — government service applications and
  their decisions, audit logs, verification records. These exist to
  protect citizens and hold the process accountable; they are retained
  and are never deleted just because a user asks, even via account
  deletion (see "Account deletion" below).
- **User-owned optional content** — profile fields, saved items, drafts,
  preferences, marketplace listings, community posts. These are the
  user's own and can reasonably be deleted on request.

## By record type

| Record type | Retention | Why |
| --- | --- | --- |
| **Approved government service applications** (`serviceApplications`, `driverLicenses`, `policeClearanceCertificates`, etc.) | Retained indefinitely | Official record of a government decision; citizens and ministries may need to reference it years later (e.g. license renewal, dispute). |
| **Rejected/withdrawn applications** | Retained indefinitely alongside the decision reasoning | Accountability — a rejection should remain auditable, not silently disappear. |
| **`*AuditLog` collections** (12 collections — see `docs/PERMISSIONS.md`) | Retained indefinitely; append-only, `allow update/delete: if false` in `firestore.rules` | The whole point of an audit log is that it can't be edited or deleted after the fact, by anyone, including admins, through the client SDK. |
| **`aiUsageLogs`** | Retained for abuse/reliability monitoring; contains no message content by design | Short usage/error metadata only — see V12.0 Phase 9. No content-retention question arises since none is stored. |
| **Messages / conversations** | Retained until either party deletes their side, or account deletion (see below) | User-owned communication, not an official record. |
| **Notifications** | Not currently auto-expired | Low-sensitivity, but an unbounded `notifications` collection per user is also a cost/performance concern — **recommended for V13**: a scheduled Cloud Function to delete `read: true` notifications older than ~90 days. |
| **Uploaded files (Cloudinary)** — profile photos, business/event images | Retained until the owning record is deleted or the user requests removal | Public-facing content tied to a listing's lifecycle. |
| **Uploaded identity/service-application documents** | Retained alongside the application/document record they belong to (see "official records" above) | Same reasoning as the applications themselves — needed for the record to remain meaningful. |
| **Reports** (content reports, user reports, crisis reports) | Retained indefinitely | Needed for moderation history and, for crisis reports, potential humanitarian/safety follow-up. |
| **Support tickets** (`supportTickets`) | Retained; no auto-deletion | Useful history for repeat issues; low sensitivity relative to sector records. |
| **Inactive accounts** | No automatic deletion or anonymization currently implemented | **Known gap — recommended for V13**: define an inactivity threshold (e.g. no sign-in for 3+ years) and a notice-then-anonymize process, distinct from a user-initiated deletion request. |

## Account deletion

Citizens can request deletion via **Settings → Delete Account**
(`src/pages/Settings.jsx`'s `AccountDeletionCard`), which creates an
`accountDeletionRequests` document for admin review — it does **not**
delete anything immediately (see `firestore.rules`'s `accountDeletionRequests`
block: only an admin can move a request past `pending`). This is
deliberate: a deletion request needs a human check that the account
doesn't have retained official records that legally must survive the
request (e.g. a citizen can request their profile and optional content be
removed, but their approved government application record and any audit
log entries referencing them are retained per the table above, same as a
paper government archive would keep a redacted record rather than erasing
history).

**Not yet built** (recommended for V13): the actual deletion/anonymization
execution step once an admin approves a request — right now, approval
updates the request's status but the codebase has no automated process
that then goes and deletes/anonymizes the approved user's deletable
records. This should be a Cloud Function (parallel to the
`api/cloudinary-sign.js` / `api/ai-assistant.js` pattern — Admin SDK,
never client-side) triggered by an admin's approval action.

## Data export

Not yet built. `docs/PERMISSIONS.md`/`/privacy` reference the Support
Tickets page as the current channel for a citizen to request their data;
there is no self-service "download my data" export feature. Recommended
for V13.
