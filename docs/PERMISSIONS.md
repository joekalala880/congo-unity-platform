# Congo Unity Platform — Permission Matrix

**Generated from the current `firestore.rules` (V12.0).** This is a living
document — regenerate/update it whenever a role helper function or a
collection's rules block changes. **Firestore rules are the authoritative
security boundary.** Every check below is a Firestore Security Rules
function, enforced on every read/write regardless of what the client UI
does or doesn't show. The React app's role-based UI (hiding a button,
disabling a link) is a *convenience*, never a permission — removing a
button from the UI does not and must not substitute for a rule.

## How to read this

Each role section lists:
- **Enforced by**: the exact rule helper function(s) in `firestore.rules` that grant it.
- **Scope**: what it can touch, in plain terms.
- **Representative collections**: real collection names it governs (not exhaustive — this app has 100+ collections; see `firestore.rules` directly for the full list).

Actions use these verbs consistently: **read**, **create**, **update**,
**approve/reject** (a status-transition subset of update), **suspend/revoke**
(another status-transition subset), **verify** (public-facing
attestation, e.g. a police clearance certificate's public verification
page).

---

## Citizen (default, no elevated role)

**Enforced by**: ownership checks (`resource.data.ownerUserId ==
request.auth.uid`, `resource.data.userId == request.auth.uid`,
`resource.data.applicantUserId == request.auth.uid`, or equivalent,
depending on the collection) plus `isSignedIn()`.

**Scope**: full control of their own records; read of public/active
reference data; no visibility into any other citizen's private records.

**Representative collections**: `congoleseProfiles` (own doc — with an
explicit `isValidIdentityFieldChange()` allowlist restricting which
fields a citizen may change on their own profile, so a citizen cannot,
for example, set their own `role` or `status` field — see "Privilege
escalation" below), `serviceApplications` (own, `applicantUserId`),
`driverLicenses` (own), `notifications`/`savedItems`/`pushTokens` (own),
`businesses`/`startups`/`marketplaceListings` (as `ownerUserId`),
`agricultureProfiles`/`farms` (own), `crisisReports`/`missingPersons`
(own submissions), `courseRegistrations`/`jobApplications` (own).

## Student

Not a distinct Firestore role — a citizen who has a `courseRegistrations`
document for a given course. Grants read of that course's
`courseAnnouncements` and their own registration/grade-adjacent fields
where the education services model exposes them. No elevated write
access beyond a normal citizen's own records.

## Teacher

**Enforced by**: `isAssignedTeacherOf(courseId)` — checks a
`teacherAssignments` document links this uid to that specific course.

**Scope**: create/update `courseAnnouncements` **only** for courses
they're assigned to — not course-wide admin, not other teachers'
courses.

## Parent/Guardian

Not implemented as a distinct role or relationship in this codebase —
there is no `guardianOf`/`parentUserId` link anywhere in `firestore.rules`
or the data model. **Gap, not a hidden feature**: any "on behalf of a
minor" access some other role appears to imply is actually ministry/admin
staff acting under their own elevated role, not a parent-specific grant.

## Business Owner

**Enforced by**: `resource.data.ownerUserId == request.auth.uid` on
`businesses`, plus `businessStaff` membership checks for staff they've
added.

**Scope**: full control of their own business listing(s), licenses,
staff roster, reviews-response; no access to any other owner's business
internals (public/approved fields are readable by anyone, same as any
citizen).

## Recruiter

Not a distinct Firestore role — a business owner or `businessStaff`
member posting/managing `jobs` under their own business. Same
`ownerUserId`/staff-membership enforcement as Business Owner above.

## Farmer

**Enforced by**: ownership on `agricultureProfiles`, `farms`,
`cropListings`, `agriculturalOpportunities` (as creator).

**Scope**: full control of their own farm/profile/listings; read of
approved cooperative and marketplace data.

## Cooperative Admin

**Enforced by**: `isCooperativeAdminOf(cooperativeId)`.

**Scope**: manage membership and cooperative-level records for **that
one cooperative only** — not other cooperatives, not farmer-level records
that belong to individual members outside cooperative-shared fields.

## Cooperative Member

**Enforced by**: `isActiveCooperativeMember(cooperativeId)`.

**Scope**: read cooperative-internal (non-public) content for
cooperatives they actually belong to; no write access beyond their own
farmer-level records.

## Ministry Officer

**Enforced by**: `isMinistryStaff()` (`congoleseProfiles.ministryRole in
['ministry_staff','ministry_admin']`) combined with
`isMinistryStaffOf(code)` to scope to **one ministry** via
`congoleseProfiles.ministryCode`.

**Scope**: triage/read/update within their own ministry's domain only —
a Justice ministry officer cannot touch Health ministry records, and vice
versa. Where `isProvincialStaffOf(code, province)` additionally applies
(V9.0 Phase 23), scope narrows further to one province within that
ministry.

**Representative collections**: `serviceApplications` (by `serviceType`
→ ministry mapping), `legalAidResources`/`courtDirectory` (Justice),
`hospitals`/`healthProfessionals` (Health), `schools`/`courses`
(Education), `infrastructureRecords`/`infrastructureProjects`
(Infrastructure), `farmerRegistry`/`cooperatives` (Agriculture).

## Ministry Admin

**Enforced by**: `isMinistryAdminOf(code)` — the escalation tier above
Ministry Officer within the same ministry (`ministryRole ==
'ministry_admin'` + matching `ministryCode`).

**Scope**: everything a Ministry Officer of that ministry can do, plus
final approve/reject/suspend/revoke decisions and any ministry-level
configuration (e.g. announcements) that officers can only draft/recommend.

## Registry Officer

**Enforced by**: one of `isCitizenRegistryOfficer()`,
`isBusinessRegistryOfficer()`, `isVehicleRegistryOfficer()`,
`isPropertyRegistryOfficer()` — each scoped to **exactly one** registry
type via `callerRegistryRole()`.

**Scope**: deliberately **not** shared across registry types — a Vehicle
Registry Officer has no Property Registry access and vice versa. Property
is treated as the most sensitive registry: even `isRegistryAdmin()` (see
below) is **not** sufficient there; only `isAdmin()` or the specific
Property Registry Officer role can staff it (`canStaffPropertyRegistry()`).

## Registry Admin

**Enforced by**: `isRegistryAdmin()` (`callerRegistryRole() ==
'registry_admin'`).

**Scope**: can staff Citizen, Business, and Vehicle registries (via each
`canStaff*Registry()` helper including `isRegistryAdmin()` in its OR
chain) — but explicitly **excluded** from Property Registry staffing,
which requires `isAdmin()` or `isPropertyRegistryOfficer()` specifically.
Also included in `isAnyRegistryStaff()` for cross-registry citizen
lookup/search only, never for a specific registry's write access.

## Provincial Staff

**Enforced by**: `isProvincialStaffOf(ministryCodeValue, province)` — an
additional, optional narrowing on top of `congoleseProfiles.ministryRole`
+ `ministryCode`, via a `provinceScope` field. Absent/null `provinceScope`
means no provincial restriction (national-level staff for that ministry).

**Scope**: identical to that ministry's Ministry Officer/Admin tier, but
further limited to records tagged with their one assigned province.

## Embassy Officer

**Enforced by**: `isEmbassyOfficer()` (`congoleseProfiles.role ==
'embassy_officer'`), included in `isGovStaff()`.

**Scope**: triage-level government-services actions — read, mark under
review, request more information, citizen lookup, document verification
reads. **Cannot** make final approve/reject decisions or
suspend/revoke/reactivate a license — that's `isGovSupervisorOrAdmin()`
only.

## Embassy Supervisor

**Enforced by**: `isEmbassySupervisor()`, included in both
`isGovStaff()` and `isGovSupervisorOrAdmin()`.

**Scope**: everything an Embassy Officer can do, plus final
approve/reject decisions, revoke/suspend/reactivate a license, publish a
government announcement, delete a record.

## Super Admin

**Enforced by**: `isAdmin()` (`congoleseProfiles.role == 'admin'`) — the
single universal override, included in nearly every other role helper's
OR chain across the entire rules file.

**Scope**: everything. The only role that can staff the Property
Registry without holding the specific Property Registry Officer role,
the only role with unrestricted `congoleseProfiles.role` write access to
grant/revoke every other role in this list, and the read/write target
for `aiUsageLogs` and every `*AuditLog` collection.

---

## Cross-cutting guarantees (checked against `firestore.rules`, not asserted)

- **Self-escalation is blocked**: `congoleseProfiles`'s `allow update`
  rule lets a citizen touch their own document only through an explicit
  `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`
  allowlist of contact/bio fields (name, phone, province, bio,
  emergency contact, etc.) — `role`, `status`, `ministryRole`,
  `ministryCode`, `registryRole`, and `provinceScope` are simply absent
  from that list, so any attempt to change them fails the `hasOnly` check
  outright. Separately, the `allow create` rule pins a brand-new profile's
  `role` to `"citizen"` and explicitly rejects a first-ever signup that
  tries to stuff `ministryCode`/`ministryRole`/`registryRole`/
  `provinceScope` into the document before any admin has touched it. Only
  `isAdmin()` (and, within a narrow, non-self-targeting allowlist,
  `isMinistryAdmin()` assigning *other* users into *their own* ministry —
  see the `congoleseProfiles` update rule's ministry-admin branch) can
  write those fields.
- **Audit logs are append-only**: every `*AuditLog` collection
  (`serviceApplicationAuditLogs`, `driverLicenseAuditLogs`,
  `ministryAuditLogs`, `registryAuditLogs`, `verificationAuditLogs`, and
  others) denies `update` and `delete` unconditionally — once written, an
  entry cannot be edited or removed by anyone, including admins, through
  the client SDK.
- **Public verification only exposes safe fields**: pages like
  `VerifyPoliceClearance.jsx`/`VerifyDriverLicense.jsx`/`VerifyCitizenId.jsx`
  read from dedicated `public*Verifications` mirror collections
  containing only the minimum fields needed to confirm authenticity
  (name, status, validity dates, certificate number) — never the full
  source application/document record.

## Known gap

This document itself is hand-maintained against the current
`firestore.rules`; there is no automated test that fails CI if this file
drifts out of sync with a future rules change. Recommended for V13: a
small script that extracts every `function is*()`/`allow` block and
diffs it against this file's claims.
