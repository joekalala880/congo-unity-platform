# Congo Unity — Algorithms & Business Logic

> Part of the [documentation index](README.md). Covers Section 20 of the engineering documentation package — every non-trivial algorithm actually implemented in the codebase, with exact source locations. Nothing below is aspirational; each entry cites the file and function it describes, verified against the repository at commit `1aa91cf`.

**Reading guide**: "Firestore reads/writes" in each complexity analysis count round trips, not local CPU work — for a client/serverless app talking to a remote document database, round trips (latency, and in a couple of cases billed operations) are the cost that actually matters, not big-O over in-memory data structures. Where an algorithm is dominated by ordinary array/string work, that is noted separately.

---

## 1. Public Profile Sanitization

**Purpose**: Produce a public-safe mirror of a citizen's private profile, containing only fields deliberately allowlisted for anonymous/public consumption — never a filtered *view* of the private document (Firestore cannot redact fields from a read), always a **separate, physically distinct document**.

**Inputs**: `uid` (string), `profile` (the caller's in-memory `congoleseProfiles/{uid}` data — `firstName`, `lastName`, `preferredName`, `profileImageUrl`, `province`, `currentCountry`, `status`, `visibility`).

**Outputs**: A write (`setDoc`/`merge: true`) to `publicCitizenProfiles/{uid}`, or a `deleteDoc` of that same document if the profile is not public.

**Implementation location**: [`src/services/publicCitizenProfileService.js:11-59`](../src/services/publicCitizenProfileService.js) (`buildPublicCitizenProfileDoc`, `isPublicVisibility`, `syncPublicCitizenProfile`). Called from `Register.jsx`, `EditProfile.jsx`, and every admin action that changes profile visibility/status.

### Step-by-step

1. Determine visibility: a profile is public if `visibility` is absent (legacy default) or `visibility === "public"`.
2. If **not** public: attempt to delete `publicCitizenProfiles/{uid}`. A permission-denied error here is expected (no mirror ever existed) and is swallowed, not surfaced.
3. If public: build a fixed-shape document from an explicit allowlist — `userId, firstName, lastName, preferredName, profileImageUrl, province, currentCountry, status, updatedAt`. Every other field on the private profile (`email`, `phone`, `dateOfBirth`, `citizenId`, `ministryCode`, address, etc.) is structurally impossible to leak through this function because it is never read from `profile` in the first place.
4. Write with `merge: true` so an existing mirror's `followerIds` array (maintained only by `toggleMirrorFollow`) is never clobbered by a display-field sync.

### Pseudocode

```
function syncPublicCitizenProfile(uid, profile):
    if not isPublicVisibility(profile):
        try: delete publicCitizenProfiles[uid]
        catch: ignore  # most common case: mirror never existed
        return

    doc = {
        userId, firstName, lastName, preferredName,
        profileImageUrl, province, currentCountry,
        status, updatedAt: now()
    }                      # ALLOWLIST — nothing else is ever read
    setDoc(publicCitizenProfiles[uid], doc, merge=true)
```

### Edge cases
- Profile transitions from public → private: mirror is deleted, not merely hidden, so a rules bug elsewhere can't accidentally re-expose it.
- Mirror never existed and visibility is private: delete fails with `permission-denied` (rules deny delete on a non-existent doc to a non-owner path) — caught and logged, not thrown.
- Concurrent edits: `merge: true` means a slow admin status update and a fast owner display-field update can interleave safely — each only ever writes its own field subset.

### Security considerations
This function is the **single source of truth** for what a public profile contains — every caller goes through it rather than re-implementing the allowlist ad hoc, closing off the exact class of bug that caused the V12.0 "Public Profile Privacy Fix" (`congoleseProfiles` was briefly readable by any signed-in user before this mirror existed; see [`DATABASE.md`](DATABASE.md)). An allowlist (only listed fields survive) is used rather than a denylist (all fields except X survive), so a new private field added to `congoleseProfiles` in the future is safe-by-default — it simply doesn't appear in the mirror until someone deliberately adds it.

### Complexity
1 read avoided by design (this function never reads the private doc — the caller already has `profile` in memory) + 1 write (or 1 delete). **Time**: O(1) Firestore operations. **Space**: O(1) — fixed field count regardless of profile size.

---

## 2. Authentication / Role Resolution

**Purpose**: Turn a Firebase ID token into "what can this person do" — deliberately two separate steps, not one.

**Inputs**: Firebase Auth session (email/password credentials at sign-in; an ID token thereafter).

**Outputs**: An authenticated `request.auth.uid` for every subsequent Firestore call, plus (on the client) a loaded `congoleseProfiles/{uid}` document whose `role`/`ministryCode`/`ministryRole`/`registryRole`/`provinceScope` fields drive which UI renders.

**Implementation location**: `src/pages/Login.jsx`, `src/pages/Register.jsx` (Firebase Auth calls) + every `Protected*` route guard component (reads the profile) + `firestore.rules` helper functions (re-derives role server-side on every request — see Algorithm 3).

### Step-by-step
1. **Authentication** — `signInWithEmailAndPassword` / `createUserWithEmailAndPassword` against Firebase Auth. Firebase issues a cryptographically signed ID token; this step answers only "is this a real, live credential," never "what can they do."
2. Client subscribes to `onAuthStateChanged`; once a `uid` is known, it fetches `congoleseProfiles/{uid}`.
3. If `profile.status === "suspended"`, the app redirects to `/account-suspended` regardless of role.
4. Otherwise, a `Protected*` guard component reads `profile.role` (and `ministryCode`/`registryRole` for the narrower guards) and either renders its child route or redirects.
5. **Authorization is re-derived independently, server-side, on every single Firestore request** by re-reading the same `congoleseProfiles/{uid}` document from within `firestore.rules` (see Algorithm 3) — the client-side role resolution in step 4 is a rendering decision, never trusted as the actual grant of access.

### Pseudocode
```
function resolveSessionAndRole(uid):
    profile = getDoc(congoleseProfiles[uid])
    if profile.status == "suspended": return REDIRECT("/account-suspended")
    role = { role: profile.role, ministryCode: profile.ministryCode,
             ministryRole: profile.ministryRole, registryRole: profile.registryRole,
             provinceScope: profile.provinceScope }
    return role     # used ONLY to decide what to render — see Algorithm 3
                     # for the actual enforcement, which re-derives this
                     # independently from the same document server-side
```

### Edge cases
- A profile document that doesn't exist yet at the exact `congoleseProfiles/{uid}` path (e.g. a signup that failed midway) makes every `isAdmin()`/`isGovStaff()`/etc. rules check resolve to `false` via `exists()` guards — fails closed, not open.
- A suspended user with a still-valid Auth session is blocked at the profile-status check, independent of role.

### Security considerations
Authentication (identity) and authorization (role) are **architecturally separate** on this platform — no custom-claims/JWT-embedded-role scheme is used. This means a role change takes effect on the citizen's very next Firestore request (no stale token to wait out), at the cost of one extra document read per rules evaluation — a deliberate trade-off given Firestore's rules-engine `get()` is cheap and cached within a single rules evaluation.

### Complexity
1 Auth round trip + 1 Firestore read (profile) client-side; the equivalent `get()` is repeated server-side per rules evaluation (see Algorithm 3). **Time**: O(1). **Space**: O(1).

---

## 3. RBAC Authorization

**Purpose**: The actual, unbypassable "can this exact request proceed" decision — the boundary described in [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) §8's Authentication vs. Authorization table.

**Inputs**: `request.auth.uid`, the target document's current state (`resource.data`) and proposed state (`request.resource.data`), the caller's own `congoleseProfiles/{uid}` document (fetched via `get()` inside the rule itself).

**Outputs**: A boolean `allow`/`deny` for the specific read/write, evaluated by Firestore's rules engine before any data is returned or written — never by application code.

**Implementation location**: [`firestore.rules:18-388`](../firestore.rules) — the full helper-function block (`isAdmin`, `isGovStaff`, `isEmbassyOfficer`, `isEmbassySupervisor`, `isMinistryStaff`, `isMinistryStaffOf(code)`, `isMinistryAdmin`, `isMinistryAdminOf(code)`, `isAnyRegistryStaff`, `canStaffCitizenRegistry`/`canStaffBusinessRegistry`/`canStaffVehicleRegistry`/`canStaffPropertyRegistry`, `isSupportStaff`), then referenced in every one of the ~115 collection-specific `match` blocks.

### Step-by-step
1. Every helper starts with `isSignedIn()` (`request.auth != null`) — anonymous callers short-circuit to `false` immediately.
2. Role helpers (`isAdmin()`, `isSupportStaff()`) do a single `get()` on the caller's own profile and compare one field.
3. Compound helpers (`isGovStaff()`, `isMinistryStaffOf(code)`) OR together multiple role checks — e.g. `isGovStaff() = isAdmin() || isEmbassyOfficer() || isEmbassySupervisor()`.
4. Scoped helpers additionally compare a *parameter* against a field on the caller's profile — `isMinistryStaffOf(code)` checks `callerMinistryCode() == code`, so a Commerce ministry staffer's helper call for `code = 'justice'` returns `false` even though `isMinistryStaff()` alone would be `true`.
5. Each collection's `match` block composes these helpers with ownership checks (`resource.data.userId == request.auth.uid`) and field-level diff checks (`request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`), so "is this role allowed" and "is this specific field change allowed" are both enforced in the same expression.
6. Firestore evaluates the whole boolean expression server-side, per request, with no caching across requests — a role revoked mid-session takes effect on the very next write attempt.

### Pseudocode
```
function isMinistryStaffOf(code):
    return isMinistryStaff() and callerMinistryCode() == code

function isMinistryStaff():
    return isSignedIn()
       and exists(congoleseProfiles[auth.uid])
       and get(congoleseProfiles[auth.uid]).ministryRole in ['ministry_staff', 'ministry_admin']

# Composed at the point of use, e.g. serviceApplications.update:
allow update: if (
    canTriageServiceApplication(resource.serviceType)
    and resource.applicantUserId != auth.uid        # self-approval block
    and (canDecideServiceApplication(resource.serviceType)
         or request.resource.status in ['under_review', 'more_information_required'])
  )
  or (isSignedIn() and resource.applicantUserId == auth.uid and <owner-editable-fields-only>)
```

### Edge cases
- **Missing optional fields**: `ministryRole`/`ministryCode`/`registryRole`/`provinceScope` don't exist on every historical profile document; every reference uses `.data.get('field', null)` (safe accessor with default), never bare dot access, so an old profile without the field doesn't throw and simply resolves to "no elevated access" rather than an error.
- **Self-escalation**: a `ministry_admin` can assign staff to *their own* ministry only, and can never modify their own `role`/`ministryCode` through that door; `isSelfLockout()` separately blocks an admin from demoting or suspending their own account (see Algorithm 21/RBAC self-lockout note).
- **Self-approval**: `resource.data.applicantUserId != request.auth.uid` is a required conjunct on the government-staff branch of `serviceApplications.update`, so a staff member who is also the applicant on their own application falls through to the ordinary citizen branch — narrower permissions, verified in `tests/embassyPortal.test.js`.

### Security considerations
This is the **actual** authorization boundary — not the React route guards, which are UX-only and independently bypassable (disable JS, hit the URL directly) without gaining any real access, because the identical check re-runs server-side. Every collection in `firestore.rules` denies by default (`match /{document=**} { allow read, write: if false; }`); each collection's `match` block is an explicit, auditable opt-in rather than an opt-out.

### Complexity
Each helper call is 0–1 `get()` (Firestore caches repeated `get()`s on the same document *within one rules evaluation*, so calling `isMinistryStaffOf()` twice in the same rule doesn't double the read). A compound expression with N helper calls is O(1) in practice, not O(N) reads. **Space**: O(1) — no state carried between evaluations.

---

## 4. Province / Jurisdiction Scoping

**Purpose**: A fourth, independent narrowing axis on top of role/ministry — restrict a ministry staffer's authority to one of DRC's ~26 provinces instead of the whole country, without touching the ministry-membership check itself.

**Inputs**: The caller's `congoleseProfiles.provinceScope` field (nullable string), a `ministryCodeValue` parameter, and a target `province` value (usually a field on the resource being accessed).

**Outputs**: Boolean — whether the caller's ministry authority extends to this specific province.

**Implementation location**: [`firestore.rules:157-164`](../firestore.rules) (`callerProvinceScope()`, `isProvincialStaffOf()`).

### Step-by-step
1. Read the caller's own `provinceScope` field via the same safe `.get(field, null)` pattern used for the other optional role axes.
2. `isProvincialStaffOf(code, province)` first requires ordinary ministry membership of `code` (`isMinistryStaffOf(code)`) — province scoping never substitutes for ministry membership, only narrows it.
3. If `provinceScope` is `null` (the default for every staffer until an admin explicitly assigns one), the check passes for *any* province — additive-only design, so this feature shipping never silently narrowed an existing account's access.
4. If `provinceScope` is set, it must exactly equal the target `province` for the check to pass.

### Pseudocode
```
function isProvincialStaffOf(ministryCode, targetProvince):
    if not isMinistryStaffOf(ministryCode): return false
    scope = callerProvinceScope()          # null unless an admin assigned one
    return scope == null or scope == targetProvince
```

### Edge cases
- A staffer with no `provinceScope` assigned behaves exactly as they did before this feature existed — national authority within their ministry. This is a deliberate default, not an oversight (see the `firestore.rules` comment at line 143).
- A resource with no province field, or an empty-string province, will only match a caller whose `provinceScope` is also `null` or the empty string — this is why callers of `isProvincialStaffOf` are expected to pass a real province value, not assume it's always populated.

### Security considerations
Province scoping is deliberately orthogonal to ministry membership — a Commerce staffer scoped to Kinshasa cannot touch Katanga's Commerce data, but scoping does not grant any authority a national Commerce staffer wouldn't otherwise have; it can only ever narrow, never widen.

### Complexity
O(1) — one additional field comparison on top of the ministry-membership check (Algorithm 3), no extra Firestore read (the same `get()` result is reused).

---

## 5. Government Application State Transition

**Purpose**: Enforce a specific, small set of legal status transitions for `serviceApplications` — both so the workflow makes sense (you can't approve a draft) and so a compromised or buggy client can't jump straight to `approved`.

**Inputs**: `resource.data.status` (current), `request.resource.data.status` (proposed), the caller's role/ownership relative to the document.

**Outputs**: Boolean allow/deny on the `update`, enforced identically regardless of which client or code path attempts it.

**Implementation location**: [`firestore.rules:1582-1605`](../firestore.rules) (the `serviceApplications.update` rule) + the flowchart/sequence/state diagrams in [`WORKFLOWS.md`](WORKFLOWS.md) §10.

### Step-by-step (server-enforced state machine)
1. **Staff branch** (`canTriageServiceApplication(serviceType)` and not the applicant themselves): may move status to `under_review` or `more_information_required` unconditionally (triage); moving to `approved`/`rejected` additionally requires `canDecideServiceApplication(serviceType)` — a stricter, supervisor/ministry-admin-only permission (Algorithm 3's officer-vs-supervisor escalation).
2. **Applicant branch** (`resource.data.applicantUserId == request.auth.uid`): limited to exactly three self-service transitions —
   - `draft → draft | submitted | withdrawn`
   - `submitted → withdrawn` (only before review begins)
   - `more_information_required → submitted` (resubmit after edits)
3. Every other identity/history field (`applicantUserId`, `citizenId`, `reviewerId`, `reviewedAt`, `createdAt`) is required to stay unchanged (`request.resource.data.field == resource.data.field`) on the applicant branch — a citizen can change their *own answers*, never the audit trail.
4. On approval of a `driver_license`/`police_clearance` application, application code (not the rules layer) performs the service-specific issuance side effect — see Algorithm 8.

### Pseudocode
```
function canTransition(caller, application, newStatus):
    if isStaffBranch(caller, application):
        if newStatus in ['under_review', 'more_information_required']:
            return canTriage(application.serviceType)
        if newStatus in ['approved', 'rejected']:
            return canDecide(application.serviceType)   # stricter tier
        return false
    if caller.uid == application.applicantUserId:
        return (application.status, newStatus) in {
            ('draft', 'draft'), ('draft', 'submitted'), ('draft', 'withdrawn'),
            ('submitted', 'withdrawn'),
            ('more_information_required', 'submitted'),
        }
    return false
```

### State diagram
```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted: applicant submits
    draft --> withdrawn: applicant withdraws
    submitted --> withdrawn: applicant withdraws (pre-review only)
    submitted --> under_review: staff triage
    under_review --> more_information_required: staff requests info
    more_information_required --> submitted: applicant resubmits
    under_review --> approved: supervisor/ministry-admin decides
    under_review --> rejected: supervisor/ministry-admin decides
    approved --> expired: time-based (permits)
    approved --> renewed: renewal application approved
```

### Edge cases
- A staff member who is also the applicant is explicitly excluded from the staff branch (`resource.data.applicantUserId != request.auth.uid`), falling through to the ordinary applicant branch — no self-approval path exists, even accidentally.
- Once `submitted`, a citizen cannot withdraw after staff marks it `under_review` — the transition table simply has no entry for that pair, so the write is denied.
- A ministry's staff can only decide applications whose `serviceTypeMinistryCode(serviceType)` maps to *their own* ministry, checked per-document, not just per-caller — Commerce staff cannot approve Justice applications even if the general `isMinistryStaff()` check would pass.

### Security considerations
The transition table is enforced **twice**, independently: `AdminServiceApplicationDetail.jsx` only exposes the UI actions that make sense for the current status (defense-in-depth, UX), and `firestore.rules` re-validates the transition unconditionally regardless of what UI action produced the write. Bypassing the UI gains nothing.

### Complexity
O(1) — a fixed, small set of allowed `(from, to)` pairs checked as boolean OR conditions, independent of application volume.

---

## 6. Duplicate Application/Submission Prevention

**Purpose**: Prevent the same citizen from creating two active records for the same target (a job application, a brand-new driver's license application) — structurally, not via a race-prone "query then create."

**Inputs**: Varies by domain — `(jobId, applicantUserId)` for jobs; `(uid, serviceType='driver_license', licenseRequestType='new')` for licenses.

**Outputs**: Either a successful create, or a rejected attempt (a thrown application-level error, or a Firestore document-ID collision).

**Implementation location**: [`src/services/jobApplicationsService.js:18-31`](../src/services/jobApplicationsService.js) (`applicationIdFor`, `applyToJob`) and [`src/services/driverLicensesService.js:337-359`](../src/services/driverLicensesService.js) (`hasBlockingNewApplication`).

### Two distinct strategies actually used

**A — Deterministic document ID (jobs)**: the Firestore document ID itself is `${jobId}_${applicantUserId}`, computed by a pure function with no randomness. A second `applyToJob` call for the same job+applicant computes the *same* ID, so Firestore's own create semantics (a `setDoc`/`addDoc` at an existing ID is treated as an overwrite the rules explicitly forbid for this collection) reject it — this is immune to the race condition a "query for an existing application, then create if none found" approach would have under concurrent double-submits (two tabs, a flaky retry), because there is no query-then-act gap at all.

**B — Status-set membership check (driver license "new" applications)**: query all of the citizen's `serviceApplications`, and block a new `driver_license`/`new` submission if any existing one is in `['draft', 'submitted', 'under_review', 'more_information_required', 'approved']`. This *is* a query-then-act check (weaker than strategy A), but is domain-appropriate here: `serviceApplications` has no natural deterministic key across submission attempts, and a driver's-license application form is a deliberate, human-paced action (not a double-click-prone button), so the residual race window is an accepted trade-off rather than an oversight.

### Pseudocode
```
# Strategy A — deterministic ID
function applyToJob(user, job, fields):
    id = f"{job.id}_{user.uid}"
    if exists(jobApplications[id]): throw "You've already applied to this job."
    setDoc(jobApplications[id], {...fields, status: 'applied'})

# Strategy B — status-set membership
function hasBlockingNewApplication(uid):
    apps = query(serviceApplications, applicantUserId == uid)
    return any(a.serviceType == 'driver_license'
               and a.licenseRequestType == 'new'
               and a.status in BLOCKING_STATUSES
               for a in apps)
```

### Edge cases
- Strategy A: a *withdrawn* job application's document still exists at that deterministic ID, so `applyToJob` correctly still reports "already applied" rather than allowing a re-apply — reapplying to a job you withdrew from is not supported by this data model (the UI would need a distinct re-open action, not currently implemented).
- Strategy B: renewals/replacements/upgrades are exempt by design (`licenseRequestType !== 'new'`) since those are explicitly *about* an existing license, validated by a different check (Algorithm 8's `existingLicenseNumber` re-validation).

### Security considerations
Strategy A's guarantee holds even against a malicious client attempting to race two simultaneous requests, because the collision is enforced by Firestore's document-creation semantics, not application logic timing. Strategy B is enforced client-side only in `driverLicensesService.js` — a determined attacker bypassing the UI could theoretically create a second `draft` application directly against Firestore rules (which don't independently re-check this cross-document invariant), a known, narrow gap distinct from the strongly-enforced rules-layer checks elsewhere in this document.

### Complexity
Strategy A: O(1) — one read + one conditional write, independent of how many total applications exist. Strategy B: O(n) where n = the citizen's total `serviceApplications` count (typically single digits per person) — a full query, filtered client-side.

---

## 7. Business Registration Validation

**Purpose**: Enforce that a new `businesses` document is well-formed, correctly owned, and starts in a legal initial state — entirely server-side, so no client bug or malicious request can create an inconsistent record.

**Inputs**: `request.resource.data` — the proposed new document.

**Outputs**: Boolean allow/deny on `create`.

**Implementation location**: [`firestore.rules:1109-1178`](../firestore.rules) (`isValidBusinessCategory()` + the `businesses` match block).

### Step-by-step
1. **Ownership binding**: `ownerUserId == request.auth.uid` and `ownerEmail == request.auth.token.email` — both must match the token performing the write, not client-supplied values that could impersonate another user.
2. **Required-field validation**: `businessName` must be a non-empty string (`isNonEmptyString`); `category` must be one of a fixed 17-value enum (`isValidBusinessCategory()`).
3. **Initial-state validation**: `status` must be `draft` or `pending_approval` (never directly `approved`); `featured`, `ratingSum`, `reviewCount` must all start at their zero/false defaults — a citizen cannot self-issue a featured, pre-reviewed listing.
4. **Shape validation**: `keys().hasOnly([...])` — an explicit closed field list; any extra field on the write is rejected outright, not silently dropped.
5. On **update**, a parallel but distinct rule enforces the state machine (`draft → draft|pending_approval`, `pending_approval → pending_approval` [admin-only in practice, since only admin can move it to `approved`], `approved → approved|closed`, `closed → closed`) plus `affectedKeys().hasOnly([...])` so an owner edit can never touch `featured`/`ratingSum`/`reviewCount`/`ownerUserId`/`createdAt`.

### Pseudocode
```
function canCreateBusiness(caller, data):
    return isSignedIn()
       and data.ownerUserId == caller.uid
       and data.ownerEmail == caller.tokenEmail
       and isNonEmptyString(data.businessName)
       and data.category in BUSINESS_CATEGORIES        # fixed 17-value enum
       and data.status in ['draft', 'pending_approval']
       and data.featured == false
       and data.ratingSum == 0 and data.reviewCount == 0
       and data.adminMessage == ''
       and keysMatchExactly(data, ALLOWED_BUSINESS_FIELDS)
```

### Edge cases
- An owner attempting to create with `status: 'approved'` directly is rejected — approval is exclusively an admin `update`, never expressible at `create` time.
- A field not in the allowlist (e.g. an attacker adding a `verified: true` field) fails the whole write, not just that field — `keys().hasOnly()` is all-or-nothing.

### Security considerations
This is a textbook allowlist-both-fields-and-values validation pattern applied at the database layer, not just in a client-side form — the same discipline as Algorithm 1's public-mirror allowlist, applied here to *write* validation instead of *read* sanitization. A malicious or buggy client cannot create a business with denormalized aggregate fields pre-seeded to fabricate popularity.

### Complexity
O(1) — fixed-size field/enum checks, independent of the number of existing businesses.

---

## 8. License / Identifier Generation

**Purpose**: Mint globally-unique, human-readable identifiers — a citizen ID, a driver's license number — with a collision-proof guarantee appropriate to each identifier's structure.

**Inputs**: None beyond an atomic counter document (citizen ID) or a `maxAttempts` bound (license number).

**Outputs**: A new, guaranteed-unique identifier string.

**Implementation location**: [`src/services/identityService.js:47-108`](../src/services/identityService.js) (`generateCitizenIdentity`) and [`src/services/driverLicensesService.js:30-58`](../src/services/driverLicensesService.js) (`generateUniqueLicenseNumber`).

### Two distinct strategies

**A — Atomic counter transaction (citizen ID / member number)**: `citizenId` format is `CD-{year}-{sequence:06d}`; `memberNumber` is `CU-{sequence:06d}`. Both derive from one monotonically-increasing integer stored at `counters/citizenId`, incremented inside a Firestore `runTransaction` — Firestore transactions guarantee that two concurrent callers can never read-then-write the same counter value, so no two citizens can ever receive the same sequence number, even under real concurrency (e.g. two browser tabs, or two users completing verification in the same second). The profile update and the `publicVerifications` mirror creation happen in the same atomic `writeBatch`.

**B — Random-with-retry (driver license number)**: format `CU-DL-{10 random chars}` from a 33-character alphabet (uppercase alphanumeric minus `0/O/1/I` to avoid visual ambiguity on a printed card) — 33¹⁰ ≈ 1.8 × 10¹⁵ possible values. Rather than a transaction, this generates a candidate and checks for existence via a direct document read (cheap, since the license number *is* the document ID); retries up to `maxAttempts` (10) on collision. Given the keyspace size, a first-attempt collision is astronomically unlikely — the retry loop is a correctness guarantee for the theoretical case, not something expected to actually trigger.

### Pseudocode
```
# Strategy A — atomic counter
function generateCitizenIdentity(uid, profile):
    if profile.citizenId: return profile.citizenId     # idempotent short-circuit
    sequence = runTransaction(db, tx => {
        counter = tx.get(counters['citizenId'])
        next = counter.exists ? counter.value + 1 : 1
        tx.set/update(counters['citizenId'], next)
        return next
    })
    citizenId = f"CD-{currentYear}-{sequence:06d}"
    batch.update(congoleseProfiles[uid], {citizenId, memberNumber})
    batch.set(publicVerifications[citizenId], sanitizedMirror)
    batch.commit()

# Strategy B — random + retry
function generateUniqueLicenseNumber(maxAttempts=10):
    for attempt in 1..maxAttempts:
        candidate = "CU-DL-" + random10Chars(ALPHABET_33)
        if not exists(driverLicenses[candidate]): return candidate
    throw "Could not generate a unique license number."
```

### Edge cases
- Strategy A is called lazily, once per user, on first profile load after the citizenId feature shipped — a backfill path (`useIdentity.js`) checks `publicVerifications` existence separately from the counter check, so a user whose `citizenId` was generated *before* the mirror collection existed still gets a mirror created on their next load, without burning a new sequence number.
- Strategy A short-circuits before touching the transaction at all if `profile.citizenId` already exists — prevents a double-click or re-render from wasting a sequence number.
- `firestore.rules`' `isValidIdentityFieldChange()` makes `citizenId`/`memberNumber`/`registrationDate` write-once at the database layer — even if application code had a bug, the rules layer independently prevents these fields from ever being edited after first write.

### Security considerations
Sequence numbers are not secret (a citizen ID's whole purpose is public verifiability), so predictability is not a vulnerability here — unlike a session token or password reset code, which this codebase generates differently (Firebase Auth's own cryptographically random tokens, not this pattern).

### Complexity
Strategy A: O(1) — one transaction (internally 1 read + 1 write) + one batch (2 writes), independent of total citizen count. Strategy B: O(k) expected reads where k is the number of collision retries — O(1) in practice given the keyspace size; O(maxAttempts) = O(10) worst case.

---

## 9. QR / Deep-Link Verification

**Purpose**: Convert a scanned QR payload or tapped universal link into a safe internal navigation — never an arbitrary URL open, and never a raw pass-through of external input to the router.

**Inputs**: A raw scanned string (from the camera) or a full URL (from an OS-level App Link/Universal Link event).

**Outputs**: Either a validated internal path string (`/verify/license/CU-DL-XXXXXXXXXX`) or `null` (unrecognized/rejected).

**Implementation location**: [`src/mobile/qrScanner.js:13-49`](../src/mobile/qrScanner.js) (`resolveScannedValue`), reused by [`src/mobile/deepLinks.js:11-45`](../src/mobile/deepLinks.js) (`resolveDeepLinkPath` — a broader allowlist covering ordinary in-app navigation, not just verification codes).

### Step-by-step
1. If the input parses as a full URL, its `origin` must match the app's own origin (or, only in a Vite dev build — `import.meta.env.DEV` — `localhost`/`127.0.0.1`). Any other origin is rejected immediately, before pattern matching even runs.
2. If it's not a parseable URL, it must be a bare path starting with `/` — otherwise rejected.
3. The resulting path is tested against a **fixed, ordered list of regular expressions**, each scoped to one known verification route shape (`/verify/police-clearance/:id`, `/verify/license/:id`, `/verify/business/:id`, `/verify/vehicle/:id`, and a catch-all `/verify/:id` — deliberately ordered *last* so it doesn't shadow the more specific patterns above it).
4. The first matching pattern's `build()` function reconstructs a clean path from only the matched capture group — the original string is never used verbatim, so no unmatched suffix or query string can smuggle through.
5. No match at any step → `null`. The caller (deep link handler, QR scan result handler) treats `null` as "do nothing" — never a fallback to opening the raw value as a URL/webview.

### Pseudocode
```
VERIFY_PATTERNS = [
    (/^\/verify\/police-clearance\/([A-Za-z0-9-]+)$/, id => `/verify/police-clearance/${id}`),
    (/^\/verify\/license\/([A-Za-z0-9-]+)$/,           id => `/verify/license/${id}`),
    (/^\/verify\/business\/([A-Za-z0-9-]+)$/,          id => `/verify/business/${id}`),
    (/^\/verify\/vehicle\/([A-Za-z0-9-]+)$/,           id => `/verify/vehicle/${id}`),
    (/^\/verify\/([A-Za-z0-9-]+)$/,                    id => `/verify/${id}`),   # must be last
]

function resolveScannedValue(raw):
    if looksLikeUrl(raw):
        url = parseUrl(raw)
        if url.origin != OWN_ORIGIN and not isLocalDevOrigin(url.origin): return null
        path = url.pathname
    elif raw.startsWith('/'):
        path = raw
    else:
        return null

    for (pattern, build) in VERIFY_PATTERNS:
        match = pattern.exec(path)
        if match: return build(match)
    return null
```

### Once resolved: what the verification page itself does
Every `/verify/*` page (`VerifyCitizenId.jsx`, `VerifyDriverLicense.jsx`, etc.) reads **only** the corresponding `public*Verifications` mirror collection (Algorithm 20), never the private source record — so even a successfully-resolved, legitimate verification link cannot be used to pull private data, only the deliberately-published status/name/validity fields.

### Edge cases
- A malformed or partially-matching path (e.g. `/verify/license/DROP TABLE` — not that Firestore has tables, but illustrating injection-shaped input) fails the `[A-Za-z0-9-]+` character class and returns `null`.
- The catch-all `/verify/:id` pattern is intentionally last in the list — if it were first, it would greedily match `/verify/license/XYZ` as `id = "license"` before the more specific pattern ever got a chance.
- `deepLinks.js`'s broader allowlist (jobs, scholarships, government services, businesses, etc.) follows the identical "match against a fixed regex list or drop it" discipline — confirmed against real routes in `App.jsx` during the V11.0 audit, not guessed.

### Security considerations
This is a strict allowlist, not a denylist/sanitizer — a link that doesn't match a known-good shape is dropped outright rather than "cleaned" and used anyway, which is the safer of the two general approaches to untrusted external input (an attacker cannot find a bypass for a pattern that was never permissive in the first place).

### Complexity
O(k) where k = number of patterns checked (currently 5, or ~15 in `deepLinks.js`) — a small constant, evaluated once per scan/link-open, not per app render.

---

## 10. Document / Identity Verification

**Purpose**: Decide, automatically, whether a citizen's uploaded identity documents satisfy the platform's verification policy — and if so, transition their profile to `verified` with no manual admin click required for the final step.

**Inputs**: The set of the citizen's `identityDocuments` (each with a `documentType` and `status`), the citizen's current profile status.

**Outputs**: `true`/`false` (whether documents suffice) from the pure check function; a batched Firestore write (profile + public mirror status) plus an audit log entry as the side effect when verification actually finalizes.

**Implementation location**: [`src/services/verificationService.js`](../src/services/verificationService.js) (`hasRequiredApprovedDocuments`, `maybeFinalizeVerification`), called after every individual document approval action in the admin document-review UI.

### Step-by-step
1. Filter the citizen's documents to `status === 'approved'` only — pending or rejected documents never count toward verification.
2. Check for at least one approved document whose type is in the primary-ID allowlist (`PRIMARY_ID_TYPES` — national ID, passport, driver's license, residence permit, refugee card) **and** at least one approved `selfie`.
3. `maybeFinalizeVerification` is a guarded wrapper: it does nothing if the profile is already `verified` (idempotent — never re-runs side effects for an already-verified citizen), and nothing if the document check fails.
4. On success: one `writeBatch` updates `congoleseProfiles.status → verified` (+`verifiedAt`, `verifiedBy`) and, if a `citizenId` already exists, the corresponding `publicVerifications` mirror in the same atomic batch.
5. A best-effort (non-blocking) call separately syncs `publicCitizenProfiles.status`, and an audit log entry (`verificationAuditLogs`) records the automatic decision, attributed to the admin whose document approval triggered it.

### Pseudocode
```
function hasRequiredApprovedDocuments(documents):
    approved = filter(documents, d => d.status == 'approved')
    hasPrimaryId = any(d in approved where d.documentType in PRIMARY_ID_TYPES)
    hasSelfie    = any(d in approved where d.documentType == 'selfie')
    return hasPrimaryId and hasSelfie

function maybeFinalizeVerification(admin, profile, documents):
    if profile.status == 'verified': return false
    if not hasRequiredApprovedDocuments(documents): return false
    batch.update(congoleseProfiles[profile.id], {status: 'verified', verifiedAt: now, verifiedBy: admin.uid})
    if profile.citizenId:
        batch.update(publicVerifications[profile.citizenId], {status: 'verified', ...})
    batch.commit()
    syncPublicCitizenProfileStatus(profile.id, 'verified')   # best-effort, non-blocking
    logAuditEvent({type: 'profile_verification_change', ...})
    return true
```

### Edge cases
- A citizen who uploads and gets *only* a primary ID approved (no selfie yet) remains `pending_verification` indefinitely until the second document is separately reviewed and approved — the function is re-run after *every* document approval, not just once, so the moment the second condition is met, verification finalizes automatically on that later call.
- Re-running this function for an already-verified citizen (e.g. an admin re-approving a document for record-keeping) is a guaranteed no-op — checked first, before any document filtering even happens.
- A citizen with zero `citizenId` yet (hasn't visited their Identity Dashboard, which lazily generates it — Algorithm 8) still gets `congoleseProfiles.status` verified; the `publicVerifications` sync is conditional and simply deferred until `generateCitizenIdentity` runs later.

### Security considerations
Verification status is never client-settable — every write path goes through admin-gated document review, never a citizen self-declaring their own status. The batched write means a profile can never end up in a state where `congoleseProfiles.status` says "verified" but the public mirror still says something stale, or vice versa, for the two-document-in-one-batch case.

### Complexity
O(d) where d = the citizen's total document count (typically 2–5) for the filter/scan — negligible. **Firestore ops**: 1 batch (1–2 writes) + 1 best-effort update + 1 audit log write on the success path; 0 writes on the no-op path.

---

## 11. Search / Filtering

**Purpose**: Let a user find something (a person, job, business, registry record) across collections that have no dedicated full-text search backend — Firestore does not support free-text/substring queries natively.

**Inputs**: A search string; for staff registry search, a `permissions` object describing which registries the caller may query.

**Outputs**: A ranked-by-recency or unranked array of matching documents, capped per category.

**Implementation location**: [`src/pages/GlobalSearch.jsx:41-129`](../src/pages/GlobalSearch.jsx) (public, anonymous-safe universal search) and [`src/services/universalRegistrySearchService.js`](../src/services/universalRegistrySearchService.js) (staff-only registry search).

### Two distinct implementations, one shared pattern: fetch-then-filter-client-side

**Public search (`GlobalSearch.jsx`)**:
1. Debounce the raw keystroke input by 350ms into `debouncedSearch`, and require a 2-character minimum before querying at all — avoids firing a fetch on every keystroke.
2. For the selected category (or all 9 categories, if "All" is selected), fetch that category's **entire public collection** — `publicCitizenProfiles`, `jobs` (published only), `scholarships`, `events`, `news`, `businesses` (approved only), `hospitals`, `schools`, `legalAid` — via `Promise.all`, reusing each domain's own service function where one exists rather than a raw query.
3. Matching happens client-side, after the fetch: `JSON.stringify(item).toLowerCase().includes(search.toLowerCase())` — a deliberately simple whole-object substring match, not a weighted/tokenized search.
4. Every source collection queried here is one Firestore rules already allow **anonymous** reads on — this page never touches a private collection, so the search boundary is identical to the read boundary already enforced by rules; the page adds no new exposure.

**Staff registry search (`universalRegistrySearchService.js`)**:
1. Takes an explicit `permissions` object (derived from the caller's role, via `useRegistryRole()`) rather than checking roles itself — deliberately has "no opinion" on who can call it; Firestore rules remain the actual enforcement point.
2. For each registry the caller is permitted to search (citizen/business/vehicle/property), fetches the full collection and filters client-side against a small set of per-domain fields (e.g. citizen: `citizenId, email, firstName, lastName, memberNumber`; vehicle: `vin, plateNumber, make, model`).
3. Results are capped at 20 per category (`.slice(0, 20)`).

### Pseudocode
```
function universalSearch(term, permissions):
    needle = term.trim().toLowerCase()
    if needle == '': return emptyResults()
    tasks = []
    if permissions.canStaffCitizenRegistry:
        tasks.push(fetchAndFilter('congoleseProfiles', ['citizenId','email','firstName','lastName','memberNumber'], needle))
    if permissions.canStaffBusinessRegistry:
        tasks.push(fetchAndFilter('businessRegistry', ['registrationNumber','businessName'], needle))
    # ... vehicle, property, same pattern
    await Promise.all(tasks)
    return results   # each capped at 20

function fetchAndFilter(collectionName, fields, needle):
    docs = getDocs(collection(collectionName))          # WHOLE collection
    return docs.filter(d => fields.any(f => d[f]?.toLowerCase().includes(needle))).slice(0, 20)
```

### Edge cases
- Below the 2-character minimum, the public search simply shows nothing new rather than clearing stale results mid-keystroke (avoids a jarring flash while typing).
- A term with no matches in any category returns empty arrays, not an error — `hasAnyMatch` is computed separately from the fetch itself.
- The staff registry search's "fetch whole collection" approach is explicitly **not** scalable to a very large registry — acceptable at the platform's current data volumes, flagged as a known scaling limitation (see [`COMPANY_TECHNICAL_OVERVIEW.md`](COMPANY_TECHNICAL_OVERVIEW.md) "What I would improve next").

### Security considerations
Both implementations deliberately delegate the actual access-control decision to Firestore rules rather than re-implementing it — `universalSearch` takes permissions as an input rather than deriving them, so a bug in this file can at most search a collection the caller wasn't *intended* to see, but the rules layer would still reject the underlying read. This mirrors the "fetch the collection, let rules decide what comes back" pattern already established elsewhere in the admin tooling.

### Complexity
**Time**: O(n·f) per category, where n = total documents in that collection and f = number of fields checked per document — a full collection scan, not an indexed lookup (Firestore has no native substring index). **Space**: O(n) for the fetched collection, O(k) for the capped result (k=20). This is the single most consequential scalability constraint identified in this codebase — see the note above.

---

## 12. Notification Routing

**Purpose**: Deliver an in-app notification to the correct recipient and, separately and much more narrowly, an actual push notification for a fixed allowlist of high-value event types.

**Inputs**: `{ to (email), from, fromUserId, type, message, relatedRoute }`.

**Outputs**: A `notifications` document the recipient's client picks up in real time via `onSnapshot`; optionally (staff-triggered only) a push notification via FCM.

**Implementation location**: [`src/services/notificationService.js`](../src/services/notificationService.js) (`createNotification`) + `api/push-sender.js` (the only code path that can actually call FCM) + `NotificationsCenter.jsx` (the recipient-side subscription).

### Step-by-step
1. **Routing key is the recipient's email**, not their uid — `notifications.to == request.auth.token.email` is the rules check every recipient's client query relies on. This matches Firebase Auth's own identity model (email/password), where the token already carries a verified email claim.
2. `createNotification` writes one document per notification event — no fan-out/broadcast primitive; each caller decides exactly who the one recipient is (e.g. `applyToJob` notifies the job's `employerEmail`; `updateApplicationStatus` notifies the applicant's stored `applicantEmail`).
3. The recipient's `NotificationsCenter.jsx` subscribes once, live, to `where('to', '==', myEmail)` — no polling, no separate "check for new notifications" endpoint.
4. Push delivery is a **separate, deliberately narrower** path: `api/push-sender.js` independently verifies the caller's Firebase ID token server-side, checks the caller's role (must be privileged staff), and checks the notification `type` against a fixed allowlist before ever calling FCM — an ordinary in-app notification write does **not** automatically trigger a push; the two systems are not wired together end-to-end.

### Pseudocode
```
function createNotification({to, from, fromUserId, type, message, relatedRoute}):
    addDoc(notifications, {
        to, from, fromUserId, type, message,
        relatedRoute: relatedRoute or '',
        read: false, createdAt: now()
    })

# Recipient side (NotificationsCenter.jsx):
onSnapshot(query(notifications, where('to', '==', myEmail)), render)

# Separate, narrower push path (api/push-sender.js):
function sendPush(callerToken, targetUid, type, payload):
    caller = verifyIdToken(callerToken)              # server-side, firebase-admin
    if not isPrivilegedStaff(caller): reject(403)
    if type not in PUSH_TYPE_ALLOWLIST: reject(400)
    tokens = getDocs(pushTokens where userId == targetUid)
    FCM.send(tokens, payload)
    log(pushSendLogs, {caller, targetUid, type})
```

### Edge cases
- A recipient with no verified email on their Auth account (not applicable here, since email/password requires one at signup) would never match any `to` query — not a real-world case in this codebase's auth model.
- Self-service notification types (new message, new follower) are created directly by the triggering user's own client, gated by `type` allowlist in `firestore.rules`; admin-triggered types (application review outcomes) are written by admin-authenticated code paths that predate `createNotification` and write directly.

### Security considerations
Routing by `token.email` rather than a client-supplied `to` UID means a caller cannot spoof a notification's target identity claim independent of their own token — but a caller could still address a notification to *any* email address they choose as the value (there's no check that `to` is a real user), which is an accepted low-severity gap: worst case is a spurious notification never seen by anyone, not a privilege escalation. The push path is far more tightly gated (server-verified role + fixed type allowlist) precisely because a push notification is a much louder, more consequential action than an in-app badge.

### Complexity
O(1) — one write per notification event, one live query subscription per recipient session. Push: O(t) where t = the target's registered push token count (typically 1 per device).

---

## 13. Crisis Report Sanitization

**Purpose**: Publish a public-safe alert derived from a private, reporter-identified crisis report — without exposing the reporter's identity, exact contact details, or any location detail finer than the reporter explicitly consented to share.

**Inputs**: A reviewed, admin-verified `crisisReports` document; the reporter's display name (only used if the reporter opted in).

**Outputs**: A `publicCrisisAlerts` document, keyed by the same ID as the source report (deterministic — idempotent re-publish/update).

**Implementation location**: [`src/services/crisisReportsService.js:93-109`](../src/services/crisisReportsService.js) (`publishCrisisAlert`), triggered from the admin crisis review dashboard after `status → verified`.

### Step-by-step
1. Copy category/title/description/urgency/`peopleAffectedCount` unconditionally — these are never identity- or precise-location-bearing by construction of the report form.
2. `province` (DRC has ~26 — coarse, non-identifying on its own) is **always** included, even if the reporter declined to share finer location, so map-based public filtering keeps working regardless of consent choices.
3. `territory` and `cityVillage` (finer-grained) are included **only if** `report.showLocationPublicly === true` — otherwise both are published as empty strings.
4. The free-text `approximateLocation` field is **never** published under any circumstance — the field's whole purpose is a human-readable note that can contain identifying detail ("behind the church near my house"), which no boolean consent flag could safely gate.
5. `reporterDisplayName` is included only if `report.showIdentityPublicly === true`; the reporter's `uid` (`reporterId`) is never copied to the public document at all, consent or not.
6. Written with `setDoc` (not `addDoc`) at `publicCrisisAlerts/{report.id}` — the same ID as the source, so re-verifying or re-publishing a report is an idempotent upsert, and a later status change (`resolved`, `archived`) is a trivial field update on the same document rather than a lookup-then-update.

### Pseudocode
```
function publishCrisisAlert(report, reporterDisplayName):
    payload = {
        category: report.category, title: report.title, description: report.description,
        province: report.province or '',                                  # always coarse
        territory:   report.showLocationPublicly ? report.territory   or '' : '',
        cityVillage: report.showLocationPublicly ? report.cityVillage or '' : '',
        # approximateLocation: NEVER copied — no branch produces it
        urgency: report.urgency, peopleAffectedCount: report.peopleAffectedCount or 0,
        reporterDisplayName: report.showIdentityPublicly ? (reporterDisplayName or '') : '',
        # reporterId / reporter uid: NEVER copied — no branch produces it
        status: 'verified', publishedAt: now(),
    }
    setDoc(publicCrisisAlerts[report.id], payload)     # deterministic ID — idempotent
```

### Edge cases
- A report that fails admin review never reaches this function at all — it's called exactly once, from the "verify" action, never automatically.
- Re-verifying an already-published report simply overwrites the same document with (possibly updated) sanitized fields — no duplicate alert is ever created.
- A reporter who opts into `showLocationPublicly` but leaves `territory`/`cityVillage` blank on the original report publishes empty strings, not an error — the function doesn't require these fields to be populated, only gates them if they are.

### Security considerations
This is a **positive allowlist with layered consent gates** — three independent tiers (always-public coarse data / opt-in fine location / never-public free text), rather than a single "strip PII" pass that would be easy to get subtly wrong for a free-text field. The identical pattern (deterministic-ID sanitized mirror, `reporterId`/precise-location never copied) is reused for `publicAgricultureAlerts` and `publicInfrastructureAlerts` — see Algorithm 20.

### Complexity
O(1) — one write, independent of report volume.

---

## 14. Missing Person Visibility

**Purpose**: Decide which `missingPersonReports` are shown on the public, anonymous-reachable missing-persons page — the one crisis-adjacent domain that does **not** use a separate sanitized-mirror collection, because the report itself was designed from the start to contain no sensitive reporter data.

**Inputs**: The `missingPersonReports` collection; a status filter.

**Outputs**: An array of publicly-visible cases.

**Implementation location**: [`src/services/missingPersonsService.js:68-75`](../src/services/missingPersonsService.js) (`listPublicMissingPersonCases`).

### Step-by-step
1. Query `missingPersonReports` where `status in ['verified_missing', 'located']` — a status-gate, not a field-level redaction, and not a separate collection.
2. This works safely (unlike, say, `congoleseProfiles`) because the document schema for this collection was deliberately designed to hold **no** sensitive reporter data in the first place: `reporterId` is a bare uid (used only for ownership checks, never displayed), and there is no reporter email/phone field on this collection at all — only `safeContactMethod`, a value the reporter explicitly typed in as the contact info they're comfortable publishing (e.g. a hotline number, not their personal cell).
3. Results are sorted newest-first client-side (no server-side `orderBy`, matching the "no full-text search backend, fetch and sort client-side" pattern used throughout this codebase).

### Pseudocode
```
function listPublicMissingPersonCases():
    docs = query(missingPersonReports, where('status', 'in', ['verified_missing', 'located']))
    return sortByCreatedAtDesc(docs)
    # no field-level filtering needed — the schema itself never held
    # sensitive reporter data (see buildFieldPayload in missingPersonsService.js)
```

### Edge cases
- A `submitted` (not-yet-reviewed) case is invisible to the public query — an unreviewed report cannot leak, even though it lives in the same collection as published ones, because Firestore's `where('status', 'in', [...])` excludes it structurally, not just at the UI layer (the equivalent `firestore.rules` read rule for this collection independently enforces the same status gate).
- A `located`/resolved case remains visible (rather than being hidden once resolved) — the public page's purpose includes showing positive outcomes, not just open cases.

### Security considerations
This is a deliberately **different** pattern from the sanitized-mirror approach used for citizen profiles and crisis reports (Algorithms 1 and 13) — chosen because the underlying document was designed narrowly enough from the start that a status-gate alone is sufficient. This is a documented, intentional exception, not an inconsistency: see the field-payload comment in `missingPersonsService.js` explaining why no separate public collection was needed here.

### Complexity
O(n) where n = total `missingPersonReports` (a single filtered query) — Firestore executes the `status in [...]` filter server-side (it's an indexed equality-style query), so this is a normal indexed read, not a client-side full-collection scan like Algorithm 11.

---

## 15. Offline Draft Queue

**Purpose**: Let a citizen keep working (filling forms, taking actions) while offline or on a weak connection, by persisting intended writes locally and replaying them once connectivity returns.

**Inputs**: `type` (which handler applies), `payload` (the data to eventually write), optional `baseVersion` (a staleness marker for later conflict detection).

**Outputs**: A locally-persisted draft record with a stable `id`.

**Implementation location**: [`src/mobile/draftQueue.js:1-89`](../src/mobile/draftQueue.js) (`enqueueDraft`, `readQueue`, `writeQueue`).

### Step-by-step
1. Storage backend is platform-conditional: Capacitor `Preferences` on native (iOS/Android), `localStorage` on web — chosen because drafts are ordinary citizen-authored form data, not secrets (contrast with `secureStorage.js`, used for actual sensitive material like biometric-gated tokens).
2. `enqueueDraft` reads the whole current queue (an array), appends a new draft object (`id, type, payload, baseVersion, status: 'pending', attempts: 0, lastError: null, createdAt`), and writes the whole array back — a full read-modify-write of a single JSON blob, not a per-item storage key.
3. `id` generation prefers `crypto.randomUUID()`, falling back to a timestamp+random-suffix string on environments without it.
4. The module deliberately places a **contract**, not an enforcement mechanism, on every registered handler: a handler must itself be idempotent, using the draft's stable `id` as (or as part of) the eventual Firestore document ID or a server-checked dedup field — this queue only guarantees it won't enqueue the *same local draft* twice or re-run a handler mid-flight (see Algorithm 16), not that a retried write can't duplicate data if the handler itself isn't written idempotently.

### Pseudocode
```
function enqueueDraft(type, payload, baseVersion=null):
    queue = readQueue()
    draft = { id: generateId(), type, payload, baseVersion,
              status: 'pending', attempts: 0, lastError: null, createdAt: now() }
    queue.append(draft)
    writeQueue(queue)
    return draft.id

function readQueue():
    return isNative() ? JSON.parse(Preferences.get(KEY) or '[]')
                       : JSON.parse(localStorage.getItem(KEY) or '[]')
```

### Edge cases
- `localStorage` write failure (quota exceeded / private browsing restrictions) is caught and silently ignored — the in-memory caller for that session still has the queue, but it won't survive a reload; documented as an accepted limitation, not silently masked (a comment notes "nothing more can be done here").
- An empty or corrupted stored value parses to `[]` rather than throwing, so a queue read never crashes the app on startup.

### Security considerations
Drafts are stored unencrypted by design — this is an explicit, documented choice (not an oversight) because draft form data (a partially-filled business registration, say) is not classified as sensitive the way an auth token or biometric key is; those use `secureStorage.js` instead, a genuinely separate module.

### Complexity
**Time**: O(n) per `enqueueDraft`/`removeDraft`/`updateDraft` call, where n = current queue length (full array read + write) — acceptable given queues are expected to hold at most a handful of pending drafts per user, not thousands. **Space**: O(n) — the whole queue held in the platform's key-value store as one JSON blob.

---

## 16. Offline Synchronization

**Purpose**: Replay every queued draft against its real handler once connectivity is available, without double-processing a draft that's mid-flight or already synced.

**Inputs**: `handlers` — a map from `type` to an async function `(payload, draft) => void`.

**Outputs**: `{ synced: [ids], failed: [ids], conflicts: [ids] }`.

**Implementation location**: [`src/mobile/draftQueue.js:97-128`](../src/mobile/draftQueue.js) (`syncQueue`), invoked when `src/mobile/network.js` detects a transition from offline to online.

### Step-by-step
1. Read the full current queue.
2. For each draft, **skip** (don't even attempt) any already marked `status === 'syncing'` — a guard against re-entrant `syncQueue()` calls (e.g. a network-flap that fires the online event twice in quick succession) processing the same draft concurrently.
3. Look up the handler for the draft's `type`; skip silently if none is registered (forward-compatible: an older app version's queued draft of a since-removed type doesn't crash the whole sync pass).
4. Mark the draft `syncing`, then invoke its handler.
5. On success: `removeDraft` — synced drafts don't linger in the queue.
6. On failure: branch by whether the thrown error is a tagged conflict (Algorithm 17) or an ordinary failure (Algorithm 18) — each updates the draft's stored `status` differently.
7. Return per-draft-ID buckets so the caller (typically a "Sync status" UI banner) can report exactly what happened, not just an aggregate success/fail count.

### Pseudocode
```
function syncQueue(handlers):
    queue = readQueue()
    results = { synced: [], failed: [], conflicts: [] }
    for draft in queue:
        if draft.status == 'syncing': continue          # already in flight
        handler = handlers[draft.type]
        if not handler: continue                         # unknown type, skip
        updateDraft(draft.id, { status: 'syncing' })
        try:
            handler(draft.payload, draft)
            removeDraft(draft.id)
            results.synced.append(draft.id)
        except err:
            if err.conflict:
                updateDraft(draft.id, { status: 'conflict', lastError: err.message })
                results.conflicts.append(draft.id)
            else:
                updateDraft(draft.id, { status: 'failed', attempts: draft.attempts + 1, lastError: err.message })
                results.failed.append(draft.id)
    return results
```

### Edge cases
- Drafts are processed **sequentially** (a `for` loop with `await` inside, not `Promise.all`) — deliberate, since two drafts of the same `type` (e.g. two edits to the same record queued while offline) must apply in original order, not race each other.
- A draft stuck in `syncing` from a crashed previous sync (app killed mid-write) would be skipped forever by the guard in step 2 — a known limitation with no automatic self-healing; a manual "retry" UI action would need to explicitly reset such a draft's status, which is not currently implemented as an automatic timeout.

### Security considerations
Each handler is expected to perform exactly the same authorization-gated write it would if called online — `syncQueue` itself has no elevated privilege; a queued draft's eventual write is checked by the same `firestore.rules` as any live request, at replay time, not at enqueue time. A draft queued while a user had permission, replayed after that permission was revoked, would correctly fail at replay (Algorithm 18 territory), not silently succeed.

### Complexity
O(n) handler invocations for a queue of n drafts, executed sequentially (not parallelized) — O(n) wall-clock round trips in the worst case, an explicit ordering-correctness trade-off over raw throughput.

---

## 17. Conflict Detection

**Purpose**: Prevent a queued offline write from silently overwriting a server record that changed more recently than the client's last known state — surface it to the user instead of guessing.

**Inputs**: A handler's own comparison of the draft's `baseVersion` against the current server state, at replay time.

**Outputs**: A tagged `Error` (`err.conflict === true`) that `syncQueue` (Algorithm 16) recognizes and routes to the `conflicts` bucket rather than blind-retrying it.

**Implementation location**: [`src/mobile/draftQueue.js:130-134`](../src/mobile/draftQueue.js) (`createConflictError` — the primitive); actual conflict *checks* are the responsibility of each individual handler function registered with `syncQueue`, since only the handler knows its collection's staleness semantics.

### Step-by-step
1. A handler, before (or as part of) performing its write, compares the draft's stored `baseVersion` (whatever "last known server state" marker the enqueueing code captured — typically a server `updatedAt` millis value) against the record's actual current server state.
2. If the server record has moved on since `baseVersion` was captured (someone else — or the same user from another device — wrote a newer version), the handler throws `createConflictError("message")` instead of proceeding with its write.
3. `syncQueue` catches this specifically (`err.conflict === true`), and marks the draft `status: 'conflict'` rather than `'failed'` — a distinct state so the UI can present "this changed on the server, review before resyncing" rather than a generic retry prompt.
4. A conflicted draft **is not automatically retried** by any future `syncQueue()` call — it remains queued in `conflict` status until a person (via a UI action) explicitly resolves it (e.g. discard the local draft, or force-overwrite after reviewing the difference), preventing exactly the "silently overwrite newer server state" failure mode the whole design exists to avoid.

### Pseudocode
```
function createConflictError(message):
    err = new Error(message)
    err.conflict = true
    return err

# Inside a registered handler (illustrative — each handler implements its own):
async function myHandler(payload, draft):
    current = await getDoc(targetDocRef)
    if current.updatedAt.millis > draft.baseVersion:
        throw createConflictError("Server record changed since this draft was queued.")
    await performWrite(payload)
```

### Edge cases
- A handler with no `baseVersion` check at all (the simplest possible handler) never produces a conflict — conflict detection is opt-in per handler, not automatic; whether a given draft type needs it depends on whether concurrent edits to that record type are plausible.
- Two conflicting drafts of the *same* record queued back-to-back: the first replay either succeeds (updating the server state) or conflicts; either way, the second draft's own `baseVersion` check runs against whatever the server now holds, independently.

### Security considerations
This is purely a data-integrity mechanism, not an access-control one — a conflict check happens *after* the handler's write would otherwise be authorized by `firestore.rules`; it protects against a legitimate, authorized-but-stale write clobbering a legitimate, newer one, not against unauthorized access.

### Complexity
O(1) additional read (the staleness check) per handler invocation that implements one — the cost is one extra `getDoc` before the "real" write, not a full history scan.

---

## 18. Retry Handling

**Purpose**: Distinguish a transient failure (network blip, temporary Firestore unavailability) from a permanent conflict, and give the queued draft another chance without a person having to manually resubmit the original form.

**Inputs**: A thrown, non-conflict error from a handler during `syncQueue`.

**Outputs**: The draft remains in the queue with `status: 'failed'`, `attempts` incremented, and `lastError` recorded — eligible to be picked up by the *next* `syncQueue()` call (automatic, on the next reconnect event, or manual, via a "Retry" UI button).

**Implementation location**: [`src/mobile/draftQueue.js:112-122`](../src/mobile/draftQueue.js) — the `else` branch of `syncQueue`'s per-draft `try/catch`.

### Step-by-step
1. A handler throws any error that is **not** tagged `.conflict === true` (Algorithm 17) — e.g. a network timeout, a transient Firestore `unavailable`, or a genuine bug.
2. `syncQueue` catches it, updates the draft: `status: 'failed'`, `attempts: draft.attempts + 1`, `lastError: err.message`.
3. The draft is **not** removed from the queue — unlike a conflict (which waits for explicit user resolution) or a success (which is deleted), a `failed` draft is left eligible for the very next `syncQueue()` invocation to simply try again, no special-casing needed, since `syncQueue`'s main loop has no `status == 'failed'` exclusion (only `'syncing'` is skipped).
4. There is no built-in maximum-attempts cutoff or exponential backoff in this module — `attempts` is tracked and exposed for a UI to display ("this failed 3 times") or for a future policy to act on, but the queue itself will retry indefinitely on every sync pass until it either succeeds or is manually removed.

### Pseudocode
```
# Inside syncQueue's per-draft loop:
catch err:
    if err.conflict:
        ...  # Algorithm 17
    else:
        updateDraft(draft.id, {
            status: 'failed',
            attempts: draft.attempts + 1,
            lastError: err.message or 'Sync failed'
        })
        results.failed.append(draft.id)
        # draft is NOT removed — next syncQueue() call will retry it automatically
```

### Edge cases
- A draft that fails on every single attempt (e.g. its handler has a genuine bug, or references data that will never become valid) retries forever with no automatic circuit-breaker — a known, accepted simplicity trade-off for a queue expected to hold a handful of items at a time, not a production message-queue workload; `attempts` is available for a future UI-level "give up after N" policy if needed.
- `err.message` may be `undefined` for some thrown values (e.g. a plain string throw) — guarded with `|| 'Sync failed'` so `lastError` is always a displayable string.

### Security considerations
None specific — retrying an authorized-but-transiently-failed write is safe by construction, since each retry re-runs the same handler, which re-checks `firestore.rules` authorization at that later point in time (Algorithm 16's note applies here too: a retry after permission was revoked correctly fails again, it doesn't succeed just because it's a retry).

### Complexity
O(1) per failed attempt — a single object field update. Overall queue-clearing time for a persistently-failing draft is unbounded (no backoff/cutoff), bounded only by how often `syncQueue()` itself is invoked.

---

## 19. Deep-Link Validation

See **Algorithm 9** (QR / Deep-Link Verification) — `src/mobile/deepLinks.js`'s `resolveDeepLinkPath` shares the identical allowlist-regex-match discipline as `qrScanner.js`'s `resolveScannedValue`, extended to cover ordinary in-app navigation links (jobs, scholarships, government services, crisis alerts, businesses, infrastructure, health facilities, profiles) in addition to verification codes. It is documented once, under Algorithm 9, rather than duplicated here, because it is genuinely the same algorithm applied to a broader pattern list — not a separate implementation.

**Implementation location**: [`src/mobile/deepLinks.js:11-45`](../src/mobile/deepLinks.js).

**One addition specific to deep links (vs. QR)**: `initDeepLinks(navigate)` registers a Capacitor `App.addListener('appUrlOpen', ...)` handler — every OS-level Android App Link / iOS Universal Link open event is routed through `resolveDeepLinkPath` before `navigate()` is ever called; an unrecognized link is dropped (the app simply stays on whatever screen it was already showing) rather than falling back to any default route.

---

## 20. Public / Private Data Separation (the general pattern)

**Purpose**: The single architectural pattern underlying Algorithms 1, 8, 9, and 13 — stated once, generally, since it recurs across nearly every domain in this platform: **never make a private document conditionally, partially readable; instead, write a physically separate, purpose-built public document containing only what was deliberately decided safe to publish.**

**Why this pattern instead of field-level read rules**: Firestore Security Rules can grant or deny a read of an *entire document*, but cannot redact individual fields within an allowed read — there is no way to say "let anyone read this document, but hide the `email` field." The only way to expose "some but not all" of a document's data is to **write a second document** containing only the safe subset.

**Where this pattern is implemented** (every instance across the codebase, confirmed against `firestore.rules` and the corresponding service file):

| Private source | Public mirror | Sync trigger |
|---|---|---|
| `congoleseProfiles` | `publicCitizenProfiles` | Profile create/update, admin status change, follow/unfollow (Algorithm 1) |
| `congoleseProfiles` (post-citizenId) | `publicVerifications` | Citizen ID generation, verification finalize (Algorithm 8, 10) |
| `driverLicenses` | `publicLicenseVerifications` | License issue/suspend/revoke/reactivate (Algorithm 8) |
| `policeClearanceCertificates` | `publicPoliceClearanceVerifications` | Certificate issue/status change |
| `businessRegistry` | `publicBusinessRegistryVerifications` | Registration approval |
| `vehicleRegistry` | `publicVehicleVerifications` | Registration approval |
| `crisisReports` | `publicCrisisAlerts` | Admin verification (Algorithm 13) |
| `cropDiseaseReports` | `publicAgricultureAlerts` | Admin verification |
| `infrastructureReports` | `publicInfrastructureAlerts` | Admin verification |

**Common implementation shape**, generalized from the table above:

```
function syncPublicMirror(privateRecord, trigger):
    if not shouldBePublic(privateRecord):        # status/visibility gate
        delete(publicMirror[privateRecord.id])
        return
    publicDoc = {
        # ALLOWLIST — every field explicitly named, nothing copied by default
        field_a: privateRecord.field_a,
        field_b: consentGate ? privateRecord.field_b : '',
        # sensitive fields (uid, email, phone, precise location, ...) simply
        # never appear on the right-hand side of any assignment here
    }
    setDoc(publicMirror[privateRecord.id], publicDoc, {merge: true})   # or deterministic-ID upsert
```

**Two structural properties every instance shares**, verified by re-reading each service file:
1. **Deterministic ID, matching the source record's ID** (or, for `publicVerifications`, the citizen's own `citizenId`) — makes republishing/status-syncing an idempotent upsert, never a duplicate.
2. **A single, named build function per mirror** (`buildPublicCitizenProfileDoc`, `buildPublicVerificationDoc`, etc.) that every caller goes through — the allowlist is defined in exactly one place per mirror, so it cannot drift between call sites over time.

### Security considerations
This pattern is the platform's primary defense against the exact class of bug that caused the V12.0 "Public Profile Privacy Fix" (see [`DATABASE.md`](DATABASE.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md)) — a public page that read the private collection directly, filtered only by client-side logic that a Firestore rule couldn't actually enforce per-field. After that fix, every public-facing page in the codebase was migrated to read exclusively from a `public*` mirror collection, confirmed by the anonymous-access denial test sweep (`tests/` — see [`TESTING.md`](TESTING.md)).

### Complexity
O(1) per sync (Algorithm 1's complexity note applies identically here) — the pattern's cost is constant per record regardless of the private document's overall size, since only allowlisted fields are ever touched.

---

## Summary table

| # | Algorithm | Location | Dominant complexity |
|---|---|---|---|
| 1 | Public Profile Sanitization | `publicCitizenProfileService.js` | O(1) |
| 2 | Authentication / Role Resolution | `Login.jsx`, `Protected*` guards, rules | O(1) |
| 3 | RBAC Authorization | `firestore.rules` helpers | O(1) per check |
| 4 | Province/Jurisdiction Scoping | `firestore.rules:157-164` | O(1) |
| 5 | Government Application State Transition | `firestore.rules:1582-1605` | O(1) |
| 6 | Duplicate Application Prevention | `jobApplicationsService.js`, `driverLicensesService.js` | O(1) / O(n) |
| 7 | Business Registration Validation | `firestore.rules:1109-1178` | O(1) |
| 8 | License / Identifier Generation | `identityService.js`, `driverLicensesService.js` | O(1) / O(k) |
| 9 | QR / Deep-Link Verification | `qrScanner.js`, `deepLinks.js` | O(k) patterns |
| 10 | Document / Identity Verification | `verificationService.js` | O(d) documents |
| 11 | Search / Filtering | `GlobalSearch.jsx`, `universalRegistrySearchService.js` | O(n) full scan |
| 12 | Notification Routing | `notificationService.js`, `api/push-sender.js` | O(1) |
| 13 | Crisis Report Sanitization | `crisisReportsService.js` | O(1) |
| 14 | Missing Person Visibility | `missingPersonsService.js` | O(n) indexed query |
| 15 | Offline Draft Queue | `draftQueue.js` | O(n) queue length |
| 16 | Offline Synchronization | `draftQueue.js` (`syncQueue`) | O(n) sequential |
| 17 | Conflict Detection | `draftQueue.js` (`createConflictError`) + handlers | O(1) per handler |
| 18 | Retry Handling | `draftQueue.js` (`syncQueue` failure branch) | O(1) per attempt |
| 19 | Deep-Link Validation | `deepLinks.js` (= Algorithm 9) | O(k) patterns |
| 20 | Public/Private Data Separation | (pattern across 9 collection pairs) | O(1) per sync |

*n = collection/queue size, k = pattern-list or retry-attempt count, d = a citizen's document count. All Firestore-operation complexities count round trips, not in-memory work.*
