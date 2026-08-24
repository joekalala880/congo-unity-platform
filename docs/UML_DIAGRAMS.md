# Congo Unity — UML Diagrams

> Part of the [documentation index](README.md). Covers Sections 3 (Use Case), 4 (Class/Domain Model), and 8 (Authorization/RBAC) of the engineering documentation package.

## 3. UML Use Case Diagram

Actors below are derived from the actual role checks in `firestore.rules` (`isAdmin`, `isGovStaff`, `isMinistryStaff`, `isAnyRegistryStaff`, plus the implicit "any signed-in citizen" and "anonymous visitor" cases) and the route guards in `src/App.jsx`.

```mermaid
flowchart LR
    Visitor(["Visitor\n(anonymous)"])
    Citizen(["Citizen"])
    BusinessOwner(["Business Owner"])
    Employer(["Employer"])
    StartupFounder(["Startup Founder"])
    GovStaff(["Gov Staff\n(embassy officer/supervisor)"])
    MinistryStaff(["Ministry Staff\n(per-ministry, staff/admin)"])
    RegistryStaff(["Registry Staff\n(citizen/business/vehicle/property)"])
    SupportStaff(["Support Staff"])
    Admin(["Administrator"])

    Visitor --> UC1["Browse public directories\n(Jobs, Businesses, Legal Aid,\nCourt Directory, News, Events)"]
    Visitor --> UC2["View a public citizen profile"]
    Visitor --> UC3["Verify a document/license/business\nvia QR / public verification page"]
    Visitor --> UC4["Register an account"]

    Citizen --> UC5["Manage own profile & visibility"]
    Citizen --> UC6["Apply for a government service\n(passport, license, certificate, permit)"]
    Citizen --> UC7["Track application status"]
    Citizen --> UC8["Use Digital Document Wallet"]
    Citizen --> UC9["Follow other citizens / community feed"]
    Citizen --> UC10["Send/receive messages"]
    Citizen --> UC11["Report a crisis / missing person"]
    Citizen --> UC12["Apply for jobs"]

    BusinessOwner --> UC13["Register & manage a business"]
    BusinessOwner --> UC14["Request business licenses"]
    BusinessOwner --> UC15["Manage business staff"]

    Employer --> UC16["Post jobs"]
    Employer --> UC17["Review applicants"]

    StartupFounder --> UC18["Create/manage a startup profile"]
    StartupFounder --> UC19["Link founders & staff"]
    StartupFounder --> UC20["Request mentorship"]

    GovStaff --> UC21["Review service applications\n(officer: triage, supervisor: approve/reject)"]
    GovStaff --> UC22["Issue licenses/certificates"]
    GovStaff --> UC23["Look up citizen identity"]

    MinistryStaff --> UC24["Review ministry-scoped applications\n(Commerce, Justice, Health, Education,\nAgriculture, Infrastructure, Transport, Environment)"]
    MinistryStaff --> UC25["Manage ministry staff assignment\n(ministry_admin only)"]
    MinistryStaff --> UC26["Publish government announcements"]

    RegistryStaff --> UC27["Manage national/business/vehicle/\nproperty registry records"]

    SupportStaff --> UC28["Triage & respond to support tickets"]

    Admin --> UC29["Full user management\n(verify/suspend/reject/promote)"]
    Admin --> UC30["Moderate content (reports, flags)"]
    Admin --> UC31["National analytics dashboard"]
    Admin --> UC32["Manage ministries & staff assignment"]
```

### Actor → capability notes

| Actor | Firestore rule check | Representative routes |
|---|---|---|
| Visitor | none (anonymous) | `/`, `/jobs`, `/businesses`, `/legal-aid`, `/court-directory`, `/verify/*`, `/profile/:id` |
| Citizen | `isSignedIn()` + ownership | `/dashboard`, `/government/services`, `/government/applications`, `/government/wallet`, `/messages` |
| Business Owner | citizen + `businesses.ownerUserId == uid` | `/businesses/create`, business owner portal (within `/dashboard`) |
| Employer | citizen + `jobs.postedBy == uid` | job posting flow |
| Startup Founder | citizen + `startups.ownerUserId`/`startupFounderLinks` | `/startups/create`, `/my-startups` |
| Gov Staff | `isGovStaff()` = admin OR embassy officer/supervisor | `/admin/service-applications`, `/admin/driver-licenses`, `/registry/*` |
| Ministry Staff | `isMinistryStaff()` / `isMinistryAdmin()`, scoped by `ministryCode` | `/admin/commerce/dashboard`, `/admin/justice/dashboard`, `/admin/education/dashboard`, etc. |
| Registry Staff | `isAnyRegistryStaff()` (5 sub-roles) | `/registry/citizens`, `/registry/businesses`, `/registry/vehicles`, `/registry/properties` |
| Support Staff | `isSupportStaff()` — narrowly scoped to `supportTickets` only | `/admin/support-tickets` |
| Administrator | `isAdmin()` (`role == "admin"`) | `/admin/users`, `/admin/verifications`, `/user-management`, `/admin-cms` |

---

## 4. UML Class / Domain Model

Firestore is document-oriented: there are no SQL foreign keys or joins. The diagram below represents **logical/domain relationships** — most links are a plain ID field on one document pointing at another document's ID, resolved client-side with a second read (or denormalized at write time), not enforced by the database itself. Cardinalities are inferred from how the code actually queries these fields.

```mermaid
classDiagram
    class CongoleseProfile {
        +string userId
        +string email
        +string role
        +string status
        +string visibility
        +string citizenId
        +string ministryCode
        +string ministryRole
        +string registryRole
    }
    class PublicCitizenProfile {
        +string userId
        +string firstName
        +string status
        +array followerIds
    }
    class ServiceApplication {
        +string applicantUserId
        +string serviceType
        +string status
        +string previousApplicationId
    }
    class DriverLicense {
        +string licenseNumber
        +string holderUserId
        +string applicationId
        +string status
        +string supersededBy
    }
    class IdentityDocument {
        +string userId
        +string documentType
        +string status
    }
    class Business {
        +string ownerUserId
        +string businessName
        +string status
    }
    class BusinessLicense {
        +string businessId
        +string status
    }
    class BusinessStaff {
        +string businessId
        +string userId
        +string status
    }
    class Job {
        +string postedBy
        +string companyId
        +string status
    }
    class JobApplication {
        +string jobId
        +string applicantUserId
        +string status
    }
    class Startup {
        +string ownerUserId
        +string stage
        +string status
    }
    class StartupFounderLink {
        +string startupId
        +string founderUserId
        +string status
    }
    class CrisisReport {
        +string reporterUserId
        +string status
    }
    class PublicCrisisAlert {
        +string sourceReportId
    }
    class Conversation {
        +array participants
    }
    class Message {
        +string conversationId
        +string senderId
    }
    class Notification {
        +string to
        +string type
        +bool read
    }
    class AuditLogEntry {
        +string actorId
        +string type
        +timestamp createdAt
    }

    CongoleseProfile "1" --> "0..1" PublicCitizenProfile : mirrors when public
    CongoleseProfile "1" --> "*" ServiceApplication : applicantUserId
    CongoleseProfile "1" --> "*" IdentityDocument : userId
    CongoleseProfile "1" --> "*" DriverLicense : holderUserId
    CongoleseProfile "1" --> "*" Business : ownerUserId
    CongoleseProfile "1" --> "*" Startup : ownerUserId
    CongoleseProfile "1" --> "*" CrisisReport : reporterUserId
    CongoleseProfile "*" --> "*" Conversation : participants
    ServiceApplication "1" --> "0..1" DriverLicense : applicationId
    ServiceApplication "0..1" --> "0..1" ServiceApplication : previousApplicationId (renewal)
    DriverLicense "0..1" --> "0..1" DriverLicense : supersededBy
    Business "1" --> "*" BusinessLicense : businessId
    Business "1" --> "*" BusinessStaff : businessId
    Job "1" --> "*" JobApplication : jobId
    CongoleseProfile "1" --> "*" JobApplication : applicantUserId
    Startup "1" --> "*" StartupFounderLink : startupId
    CrisisReport "1" --> "0..1" PublicCrisisAlert : sanitized mirror
    Conversation "1" --> "*" Message : conversationId
    CongoleseProfile "1" --> "*" Notification : to (by email)
    AuditLogEntry "*" --> "1" CongoleseProfile : actorId
```

See [`DATABASE.md`](DATABASE.md) for the complete, field-level breakdown of every collection this diagram summarizes.

---

## 8. Authorization / RBAC Diagram

```mermaid
flowchart TB
    subgraph AuthN["Authentication — 'who is this'"]
        FBAuth["Firebase Authentication\nemail/password\nissues ID token"]
    end

    subgraph AuthZ["Authorization — 'what can they do'"]
        RoleData["Role data on congoleseProfiles/{uid}:\nrole, ministryCode, ministryRole,\nregistryRole, provinceScope"]
    end

    subgraph RulesLayer["Firestore Security Rules — the enforcement point"]
        Helpers["Helper functions:\nisAdmin() isGovStaff() isMinistryStaff()\nisMinistryStaffOf(code) isAnyRegistryStaff()\nisProvincialStaffOf(code, province)"]
    end

    subgraph FrontendLayer["Frontend Route Guards — UX only, NOT security"]
        Guards["ProtectedRoute / ProtectedAdmin /\nProtectedGovStaff / ProtectedMinistryStaff /\nProtectedSupportStaff"]
    end

    FBAuth --> RoleData
    RoleData --> Helpers
    Helpers -- "evaluated on every\nread/write request" --> Decision{"Allow / Deny"}
    Guards -.->|"reads the same role data\nclient-side, purely cosmetic"| RoleData
    Guards -.->|"a bypassed guard still hits"| RulesLayer

    style RulesLayer fill:#ffebee,stroke:#c62828
    style FrontendLayer fill:#fff3e0,stroke:#e65100
```

### Authentication vs. Authorization vs. Firestore Security Rules vs. frontend route guards

| Layer | Answers | Enforced by | Bypassable? |
|---|---|---|---|
| **Authentication** | Is this a real, signed-in user? | Firebase Auth | No — cryptographically verified ID token |
| **Authorization (role model)** | What role(s) does this user have? | Data on their own `congoleseProfiles` document | The data itself is rules-protected (a citizen cannot write their own `role`/`ministryCode`/etc. — see `firestore.rules`' `congoleseProfiles` update rule) |
| **Firestore Security Rules** | Can this exact request (read/write, this document, this field diff) proceed? | `firestore.rules`, evaluated server-side by Firestore for every request | This is the actual boundary — cannot be bypassed by any client |
| **Frontend route guards** | Should this page even render for this user? | React components (`ProtectedRoute` etc.) | Yes, trivially (disable JS, hit the URL directly) — by design, this is a UX nicety, not a security control; the codebase's own convention is that every route guard is backed by an equivalent Firestore rule so bypassing the guard gains nothing |

### Role separation

Four independent axes, checked separately in `firestore.rules`:
1. **`role`** — the primary axis: `citizen` (default) / `admin` / `embassy_officer` / `embassy_supervisor` / `support_staff`.
2. **`ministryCode` + `ministryRole`** — a citizen can additionally be `ministry_staff` or `ministry_admin` of exactly one ministry (Commerce, Justice, Health, Education, Agriculture, Infrastructure, Transport, Environment); `isMinistryStaffOf(code)` scopes checks to one specific ministry so Commerce staff cannot touch Justice data.
3. **`registryRole`** — five independent registry sub-roles (citizen/business/vehicle/property registry officer, plus a registry admin tier), unrelated to ministry staff.
4. **`provinceScope`** — optionally narrows a ministry or registry staffer from national to one province's jurisdiction.

Self-escalation is explicitly blocked in the rules (e.g. a `ministry_admin` can assign staff to *their own* ministry only, can never touch their own `role`/`ministryCode` via that path, and `isSelfLockout()` prevents an admin from demoting themselves into a state with no admins left).
