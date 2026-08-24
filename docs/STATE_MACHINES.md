# Congo Unity — State Machine Diagrams

> Part of the [documentation index](README.md). Covers Section 15 (State Machine Diagrams) of the engineering documentation package. Every state and transition below is copied from the exact `status in [...]` enums and transition-pair checks in `firestore.rules`, not inferred from UI behavior — where a transition isn't explicitly allowed in the rules, it isn't drawn as an arrow here.

Two enforcement layers appear consistently across every state machine in this document: **application code** decides which action a user is offered (e.g. "Approve" only appears on an `under_review` application), and **`firestore.rules`** independently re-validates the exact same `(from, to)` pair server-side, unconditionally. The diagrams below describe the rules-enforced machine — the actual, unbypassable one — not just the UI's happy path.

---

## 1. Citizen Profile Verification Status

**Field**: `congoleseProfiles.status`. **Enforced by**: `verificationService.js` (`maybeFinalizeVerification`) + admin-only rules branches.

```mermaid
stateDiagram-v2
    [*] --> pending_verification: Registration
    pending_verification --> under_review: Admin begins review
    pending_verification --> verified: All required documents\napproved (auto) or admin manual approve
    under_review --> verified: All required documents approved
    pending_verification --> rejected: Admin rejects
    pending_verification --> suspended: Admin suspends
    verified --> suspended: Admin suspends
    suspended --> pending_verification: Admin reactivates
    rejected --> pending_verification: Citizen resubmits documents (implicit)
```

Every transition into/out of `suspended` is also blocked from being **self-applied** by an admin acting on their own account (`isSelfLockout()` in `firestore.rules` — see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 3). On `verified`, `syncPublicCitizenProfileStatus` and (if a `citizenId` exists) the `publicVerifications` mirror are updated in the same or an immediately-following write — see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 10.

---

## 2. Identity Document Review

**Field**: `identityDocuments.status`. **Source**: `firestore.rules:1276-1352`.

```mermaid
stateDiagram-v2
    [*] --> draft: Owner uploads (not yet submitted)
    draft --> draft: Owner keeps editing
    draft --> submitted: Owner submits
    submitted --> approved: Admin approves
    submitted --> rejected: Admin rejects
    submitted --> more_information_required: Admin requests more info
    more_information_required --> submitted: Owner responds in place
    more_information_required --> replaced: Owner uploads a new document instead
    rejected --> replaced: Owner uploads a new document
    draft --> [*]: Owner deletes (draft only)
```

`approved`/`rejected`/`more_information_required` are admin-only transitions (the owner branch of the rule has no entry allowing them). Once a document is `approved` or `rejected`, the owner may still move `rejected → replaced`, but never edit an approved document's underlying fields — reflected in `affectedKeys().hasOnly([...])` alongside the `(from, to)` pair check. A `replaced` document remains as an immutable historical record; the replacement itself is a **new** `identityDocuments` document (`replacesDocumentId` field links them).

---

## 3. Government Service Application

**Field**: `serviceApplications.status`. **Source**: [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 5, `firestore.rules:1582-1605`.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> draft: Applicant edits
    draft --> submitted: Applicant submits
    draft --> withdrawn: Applicant withdraws
    submitted --> withdrawn: Applicant withdraws (pre-review only)
    submitted --> under_review: Staff triage
    under_review --> more_information_required: Staff requests info
    more_information_required --> submitted: Applicant resubmits
    under_review --> approved: Supervisor / ministry-admin decides
    under_review --> rejected: Supervisor / ministry-admin decides
    approved --> expired: Time-based (permits)
    approved --> renewed: Renewal application approved
```

This one machine backs every `serviceType` — passport, driver's license, police clearance, birth/death/marriage certificate, residence certificate, civil record correction, and every permit type — with the ministry/decider gate (`canTriageServiceApplication`/`canDecideServiceApplication`) varying per `serviceType`, not the state shape itself. See [`WORKFLOWS.md`](WORKFLOWS.md) §10 for the accompanying flowchart and sequence diagram.

---

## 4. Business Registration

**Field**: `businesses.status`. **Source**: `firestore.rules:1145-1177`.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> draft: Owner edits
    draft --> pending_approval: Owner submits
    pending_approval --> pending_approval: (awaiting Commerce review)
    pending_approval --> approved: Admin approves
    approved --> closed: Owner or admin closes
    closed --> closed
    draft --> [*]: Owner deletes draft
```

Note: the rules do not currently expose a `pending_approval → rejected` transition on `businesses` itself — a business that doesn't pass review either stays in `pending_approval` with staff feedback via `adminMessage`, or is deleted by an admin. This is a genuine, verified asymmetry with the `businessLicenses`/`startups`/`serviceApplications` machines (which do have an explicit `rejected` state) — documented as-is rather than assumed to be an oversight.

---

## 5. Business License

**Field**: `businessLicenses.status`. **Source**: `firestore.rules:3380-3420`.

```mermaid
stateDiagram-v2
    [*] --> pending: Owner requests
    pending --> active: Staff approves
    pending --> rejected: Staff rejects (reason required)
    active --> suspended: Staff suspends (reason required)
    active --> expired: Time-based
    active --> revoked: Staff revokes (reason required)
    suspended --> active: Staff reactivates
    suspended --> revoked: Staff revokes (reason required)
```

Identity/linkage fields (`licenseNumber`, `registrationNumber`, `ownerUserId`) are immutable for the life of the document — only `status`/`statusReason`/`issueDate`/`expirationDate` ever change after creation. The owner can create (`request`) but never self-transition any subsequent state — every arrow above except the initial `[*] → pending` requires `canStaffBusinessRegistry() || isMinistryStaffOf('commerce') || isAdmin()`.

---

## 6. Startup Verification

**Field**: `startups.status`. **Source**: `firestore.rules:3528-3588`.

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> draft: Owner edits
    draft --> pending_approval: Owner submits
    pending_approval --> pending_approval
    pending_approval --> approved: Admin / Commerce ministry approves
    pending_approval --> rejected: Admin / Commerce ministry rejects
    approved --> suspended: Admin / Commerce ministry suspends
    approved --> closed: Owner or admin closes
    suspended --> suspended
    suspended --> closed: Owner or admin closes
    closed --> closed
```

An owner (or active startup staff, per `isActiveStartupStaff()`) may edit content fields at any point except while `pending_approval` (locked during review) or `closed` (final); only `isAdmin() || isMinistryStaffOf('commerce')` can move `status` itself past the owner's own `draft → pending_approval` submission.

---

## 7. Driver's License

**Field**: `driverLicenses.status`. **Source**: [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 8, `driverLicensesService.js`.

```mermaid
stateDiagram-v2
    [*] --> active: issueDriverLicense() on application approval
    active --> suspended: Admin suspends (reason required)
    active --> revoked: Admin revokes (reason required)
    suspended --> active: Admin reactivates
    suspended --> revoked: Admin revokes (reason required)
    active --> replaced: Renewal/replacement/upgrade issued\n(supersededBy points at new license)
```

`expiring_soon` and `expired` (shown throughout the UI) are **derived, not stored** — `getLicenseDisplayStatus()` computes them client-side from `expirationDate` whenever the stored `status` is still `active`; they are never written back to the record (see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 8). A `replaced` license is immutable thereafter (`setLicenseStatus` explicitly rejects further changes once `status === 'replaced'`).

---

## 8. Police Clearance Certificate

**Field**: `policeClearanceCertificates.status`. **Source**: `firestore.rules:4367-4406`.

```mermaid
stateDiagram-v2
    [*] --> active: Issued on serviceApplications approval\n(canDecideServiceApplication('police_clearance'))
    active --> suspended: Justice ministry-admin suspends (reason required)
    active --> revoked: Justice ministry-admin revokes (reason required)
    suspended --> active: Reactivated
    suspended --> revoked: Revoked (reason required)
```

Structurally identical to the driver's license machine (same officer/supervisor decision gate — `canDecideServiceApplication`), reflecting that both are the "issuance" side effect of the same underlying Government Service Application state machine (#3 above) for two different `serviceType`s.

---

## 9. Crisis Report

**Field**: `crisisReports.status`. **Source**: `firestore.rules:2728-2790` (approx.).

```mermaid
stateDiagram-v2
    [*] --> draft: Reporter starts a report
    draft --> draft: Reporter edits
    draft --> submitted: Reporter submits
    submitted --> under_review: Admin begins review
    under_review --> verified: Admin verifies\n(publishCrisisAlert() runs)
    under_review --> rejected: Admin rejects (not published)
    verified --> resolved: Admin marks resolved
    resolved --> archived: Admin archives
```

Reaching `verified` is the trigger for Algorithm 13 (Crisis Report Sanitization) — a `publicCrisisAlerts` document is created only at this transition, never earlier. The reporter may only delete their own report while it is still `draft`; every later state is admin-managed.

---

## 10. Missing Person Report

**Field**: `missingPersonReports.status`. **Source**: `firestore.rules` (`isValidMissingPersonStatus()`).

```mermaid
stateDiagram-v2
    [*] --> submitted: Reporter submits
    submitted --> under_review: Admin reviews
    under_review --> verified_missing: Admin verifies case\n(now publicly visible)
    under_review --> rejected: Admin rejects (e.g. hoax/duplicate)
    verified_missing --> located: Person found\n(still publicly visible)
    verified_missing --> closed: Case closed without resolution
    located --> closed: Case archived
```

Unlike the Crisis Report machine, there is no separate public mirror collection — `verified_missing` and `located` are the two statuses the public query (`status in [...]`) directly matches (see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 14).

---

## 11. Job Application

**Field**: `jobApplications.status`. **Source**: `jobApplicationsService.js`.

```mermaid
stateDiagram-v2
    [*] --> applied: Candidate applies (applicationIdFor() dedup)
    applied --> under_review: Employer reviews
    applied --> withdrawn: Candidate withdraws
    under_review --> interview: Employer moves to interview
    under_review --> rejected: Employer rejects
    interview --> offered: Employer extends offer
    interview --> rejected: Employer rejects
    offered --> withdrawn: Candidate withdraws
```

Every transition into `interview`/`offered`/`rejected`/`under_review` fires a "Job Application Update" notification to the applicant (see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 12).

---

## 12. Support Ticket

**Field**: `supportTickets.status`. Narrowly staffed by `isSupportStaff()` — a role with **no** access to any other sensitive collection (see [`DATABASE.md`](DATABASE.md)).

```mermaid
stateDiagram-v2
    [*] --> open: User submits
    open --> in_progress: Support staff picks up
    in_progress --> resolved: Support staff resolves
    in_progress --> open: Reopened by user reply
    resolved --> closed: Auto-closed / confirmed
    resolved --> open: Reopened by user reply
```

---

## Cross-cutting observations

- **Officer vs. supervisor/admin escalation** recurs across every review-workflow machine (#3, #7, #8): a "triage" tier can move a record into an in-progress state, but only a stricter "decide" tier can reach a final approve/reject/issue state. This is one authorization pattern (Algorithm 3 in [`ALGORITHMS.md`](ALGORITHMS.md)), applied consistently across otherwise-unrelated domains.
- **Self-lockout / self-approval protections** apply wherever a staff member could otherwise be both actor and subject (#1 admin self-suspend, #3 staff applying for their own service).
- **Reason-required transitions**: every "punitive" transition (suspend, revoke, reject) across #5, #7, #8 requires a non-empty `statusReason`/`rejectionReason` string — enforced identically in `firestore.rules`, not just as a UI form requirement.
- **Immutable terminal states**: `closed`, `replaced`, `archived`, and `withdrawn` are dead ends in every machine above — no transition rule exists to leave them, confirmed by their absence from every `(from, to)` pair in the corresponding rules block.
