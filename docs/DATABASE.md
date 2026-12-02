# Congo Unity — Database Documentation

> Part of the [documentation index](README.md). Covers Sections 5 (Firestore Data Model) and 6 (Entity Relationship Diagram).

Firestore is a **document-oriented NoSQL database**, not relational — there are no schemas enforced by the database itself, no SQL foreign keys, and no joins. Every "relationship" below is a plain string field on one document holding another document's ID (or, for `congoleseProfiles`/`publicCitizenProfiles`/most license and license-like collections, the document's own ID *is* the natural key — e.g. `driverLicenses/{licenseNumber}`). All access control is enforced entirely by `firestore.rules` (deny-by-default), not by the data model.

As of this document, `firestore.rules` defines **~115 top-level collections**. This document covers every collection family in depth and lists the rest by domain grouping rather than repeating the same ownership pattern 115 times.

## 5. Firestore Data Model — Major Collections

### Identity & Profile

| Collection | Purpose | Key fields | Ownership | Public/Private | Create | Read | Update | Delete |
|---|---|---|---|---|---|---|---|---|
| `congoleseProfiles` | The private, canonical citizen profile — one per registered user, doc ID = uid | `userId, email, role, status, visibility, citizenId, phone, dateOfBirth, ministryCode, ministryRole, registryRole` | `userId == uid` | **Private** (visibility-gated, signed-in only as of this pass) | Owner (self, on signup) | Owner, gov/ministry/registry staff, or a signed-in caller if `visibility=="public"`/`"verified-only"`(+verified) | Owner (display fields only), admin (any field), ministry_admin (own-ministry staff assignment only) | Admin only |
| `publicCitizenProfiles` | Sanitized **public mirror** of a citizen who opted into public visibility | `userId, firstName, lastName, profileImageUrl, province, currentCountry, status, followerIds` | `userId == uid` (doc ID = uid) | **Public** (`allow read: if true`) | Owner, gated on their private profile currently being `visibility=="public"` | Anyone | Owner (display fields), admin/gov/ministry (status only), any signed-in user (followerIds, ±1 own uid only) | Owner or admin |
| `identityDocuments` | Uploaded ID document metadata (Cloudinary refs, not the files themselves) | `userId, documentType, status` | `userId == uid` | **Private** | Owner | Owner, admin/gov staff | Admin (review status) | Admin |
| `publicVerifications` | Sanitized mirror keyed by `citizenId`, powers `/verify/:citizenId` | `userId, citizenId, firstName, status, verifiedAt` | derived from owner's citizenId | **Public** | Owner (on citizenId generation) | Anyone | Owner (display fields), admin (status) | — |
| `verificationAuditLogs` | Append-only log of verification actions | `actorId, type, message` | staff-authored | **Private** (admin, or the citizen who is the subject of the entry) | Admin/gov staff | Admin/gov staff | — (append-only) | — |

### Government Services

| Collection | Purpose | Ownership | Public/Private |
|---|---|---|---|
| `serviceApplications` | Unified application pipeline — passport, driver's license, police clearance, birth/death/marriage certificates, permits (`serviceType` discriminates) | `applicantUserId` | Private |
| `serviceApplicationAuditLogs` | Append-only review history | actor-authored | Private, staff-only |
| `driverLicenses` | Issued licenses, doc ID = license number | `holderUserId` | Private (record); `publicLicenseVerifications` is the public mirror |
| `driverLicenseAuditLogs` | Append-only issuance/suspension history | actor-authored | Private, staff-only |
| `publicLicenseVerifications` | Sanitized mirror for `/verify/license/:licenseNumber` | derived | Public |
| `appointments` | Embassy/consular appointment scheduling | `citizenUserId` | Private |
| `governmentAnnouncements` | Ministry-published announcements | staff-authored | Public read, staff write |
| `ministries` | Ministry registry (code, name) | admin-managed | Public read, super-admin write |
| `ministryAuditLogs` | Append-only, scoped to actor's own ministry | actor-authored | Private, staff-only |
| `nationalRegistry` | National identity registry, doc ID = `citizenId` | registry-managed | Private, registry-staff |

### Justice & Public Safety

| Collection | Purpose | Public/Private |
|---|---|---|
| `policeClearanceCertificates` | Issued certificates | Private (record); `publicPoliceClearanceVerifications` public mirror |
| `legalAidResources` / `legalAidResourceClaims` | Legal aid directory (self-service listings) + ownership claims | Public directory, private claims |
| `courtDirectory` / `courtStaff` | Court information directory + assigned staff | Public directory, private staff assignment |
| `publicSafetyResources` | Public safety directory | Public |

### Health

`hospitals`, `healthProfessionals` (public directories) · `patientProfiles`, `medicalAppointments` (private, patient-owned) · `healthAuditLogs` (private, staff-only).

### Education

`schools` (public directory) · `studentProfiles`, `courseRegistrations` (private, student-owned) · `courses`, `teacherAssignments`, `courseAnnouncements` · `educationAuditLogs` (private, staff-only).

### Business & Commerce

`businesses`, `businessReviews` (public) · `businessRegistry`, `publicBusinessRegistryVerifications` (record + public mirror) · `businessLicenses`, `businessStaff` (private, owner-managed) · `businessAuditLogs`, `businessReports`, `contentReports` (private, staff-only).

### Startups, Investment, Procurement, Marketplace

`startups`, `startupPrograms`, `startupOpportunities`, `mentors` (public discovery) · `startupFounderLinks`, `startupStaff`, `startupMentorshipRequests` (private, consent-based) · `investmentOpportunities`, `investmentInterests` · `procurementOpportunities`, `procurementInterests` · `marketplaceListings`, `marketplaceInquiries` · each domain's own `*AuditLogs`.

### Agriculture & Environment

`farmers`, `cooperatives`, `cooperativeMembers`, `farmPropertyLinks` · `agriculturalOpportunities`, `agricultureProfiles` · `cropDiseaseReports` (private submission) → `publicAgricultureAlerts` (sanitized public mirror) · `environmentResources`, `waterResources` · `agricultureAuditLogs`.

### Infrastructure & Transport

`infrastructureRecords`, `infrastructureProjects` (public) · `infrastructureReports` (private citizen reports) → `publicInfrastructureAlerts` (sanitized mirror) · `transportOperators`, `transportRoutes`, `vehicleInspections` · `utilityProviders` · `infrastructureAuditLogs`.

### Registry Platform

`businessRegistry`, `vehicleRegistry` (+ `transfers` subcollection), `propertyRegistry` (+ `transfers` subcollection) — all private, registry-staff-managed, each with a `publicXVerifications` mirror · `registryAuditLogs`.

### Crisis & Emergency

| Collection | Purpose | Public/Private |
|---|---|---|
| `crisisReports` | Private citizen-submitted incident reports | Private (reporter + admin only) |
| `publicCrisisAlerts` | Sanitized public mirror — reporter identity stripped | Public |
| `missingPersonReports` | Missing-persons cases | Mixed — case details private, public-facing fields visible per record |
| `emergencyResources` | Emergency contact/resource directory | Public |
| `crisisAuditLogs` | Append-only staff review history | Private, staff-only |

### Jobs, Social & Messaging

`jobs`, `companies`, `scholarships`, `news`, `announcements`, `events`, `eventAttendees` (+ `organizerInfo` subcollection) — public, status-filtered · `jobApplications`, `jobReports`, `eventReports` — private · `communityPosts`, `congoGalleryItems` — public · `conversations`, `messages` — private, participant-only · `notifications` — private, email-addressed, `to == request.auth.token.email` · `savedItems`, `candidateProfiles` — private, owner-only.

### Platform / Moderation / Support

`blockedUsers`, `userReports` — private, self-managed/admin-reviewed · `supportTickets` — private, owner + support-staff (`isSupportStaff()` — a narrow role that gains **no** access to any other sensitive collection) · `accountDeletionRequests` — private · `aiUsageLogs`, `pushSendLogs` — private, system-authored · `pushTokens` — private, self-managed · `contentViewCounters` — public counters, best-effort +1-only writes · `counters` — internal sequence generators (e.g. citizenId numbering).

---

## 6. Entity Relationship Diagram

```mermaid
erDiagram
    CONGOLESE_PROFILE ||--o| PUBLIC_CITIZEN_PROFILE : "mirrors (1:0..1)"
    CONGOLESE_PROFILE ||--o{ SERVICE_APPLICATION : "applies (1:N)"
    CONGOLESE_PROFILE ||--o{ IDENTITY_DOCUMENT : "uploads (1:N)"
    CONGOLESE_PROFILE ||--o{ DRIVER_LICENSE : "holds (1:N)"
    CONGOLESE_PROFILE ||--o{ BUSINESS : "owns (1:N)"
    CONGOLESE_PROFILE ||--o{ STARTUP : "founds (1:N)"
    CONGOLESE_PROFILE ||--o{ JOB : "posts (1:N)"
    CONGOLESE_PROFILE ||--o{ JOB_APPLICATION : "submits (1:N)"
    CONGOLESE_PROFILE ||--o{ CRISIS_REPORT : "reports (1:N)"
    CONGOLESE_PROFILE }o--o{ CONVERSATION : "participates (N:M via participants array)"
    CONGOLESE_PROFILE ||--o{ NOTIFICATION : "receives, by email (1:N)"

    SERVICE_APPLICATION ||--o| DRIVER_LICENSE : "issues (1:0..1)"
    SERVICE_APPLICATION |o--o| SERVICE_APPLICATION : "renewal references previous (0..1:0..1)"
    DRIVER_LICENSE |o--o| DRIVER_LICENSE : "superseded by (0..1:0..1)"

    BUSINESS ||--o{ BUSINESS_LICENSE : "holds (1:N)"
    BUSINESS ||--o{ BUSINESS_STAFF : "employs (1:N)"
    BUSINESS ||--o| PUBLIC_BUSINESS_VERIFICATION : "mirrors (1:0..1)"

    JOB ||--o{ JOB_APPLICATION : "receives (1:N)"

    STARTUP ||--o{ STARTUP_FOUNDER_LINK : "links founders (1:N)"
    STARTUP ||--o{ STARTUP_STAFF : "employs (1:N)"
    STARTUP ||--o{ STARTUP_MENTORSHIP_REQUEST : "requests (1:N)"

    CRISIS_REPORT |o--o| PUBLIC_CRISIS_ALERT : "sanitizes to (1:0..1)"
    INFRASTRUCTURE_REPORT |o--o| PUBLIC_INFRASTRUCTURE_ALERT : "sanitizes to (1:0..1)"
    CROP_DISEASE_REPORT |o--o| PUBLIC_AGRICULTURE_ALERT : "sanitizes to (1:0..1)"

    CONVERSATION ||--o{ MESSAGE : "contains (1:N)"

    VEHICLE_REGISTRY ||--o{ TRANSFER : "ownership history (1:N, subcollection)"
    PROPERTY_REGISTRY ||--o{ TRANSFER : "ownership history (1:N, subcollection)"
    EVENT ||--o{ EVENT_ATTENDEE : "RSVPs (1:N)"
    EVENT ||--|| ORGANIZER_INFO : "detail (1:1, subcollection)"

    COOPERATIVE ||--o{ COOPERATIVE_MEMBER : "has members (1:N)"
    FARMER }o--o{ FARM_PROPERTY_LINK : "links to property (N:M)"
```

**Cardinality legend**: `||` = exactly one, `o|` = zero or one, `o{` = zero or many. All relationships are implemented as **ID references** (a string field on the "many" side holding the "one" side's document ID), resolved by the application at query time — Firestore does not enforce referential integrity, so an orphaned reference (e.g. a `jobApplications` document whose `jobId` no longer resolves) is a possible, if rare, real-world state the application code has to tolerate gracefully rather than something the database prevents.

The N:M relationships (`CONGOLESE_PROFILE` ↔ `CONVERSATION` via the `participants` array field, `FARMER` ↔ `FARM_PROPERTY_LINK`) are implemented Firestore-style — an array-of-IDs field queried with `array-contains`, not a join table — since Firestore has no native many-to-many construct.
