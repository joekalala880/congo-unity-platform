# Congo Unity — Workflows

> Part of the [documentation index](README.md). Covers Sections 7, 9–19, and 21 (sequence diagrams) of the engineering documentation package — authentication, digital identity, government services, business, jobs, startups, justice, crisis, document wallet, notifications, messaging, and offline/mobile.

## 7. Authentication Flowchart

```mermaid
flowchart TD
    Start(["Visitor"]) --> Choice{"Register or Login?"}

    Choice -->|Register| RegForm["Register.jsx — fill profile form"]
    RegForm --> CreateAuth["createUserWithEmailAndPassword\n(Firebase Auth)"]
    CreateAuth --> CreateProfile["setDoc congoleseProfiles/{uid}\nrole: citizen, status: pending_verification,\nvisibility: public"]
    CreateProfile --> SyncMirror["Best-effort: create publicCitizenProfiles mirror\n(since visibility defaults to public)"]
    SyncMirror --> Dashboard1(["→ /dashboard"])

    Choice -->|Login| LoginForm["Login.jsx"]
    LoginForm --> SignIn["signInWithEmailAndPassword"]
    SignIn --> AuthOK{"Valid credentials?"}
    AuthOK -->|No| LoginError["Show error, stay on /login"]
    AuthOK -->|Yes| GoDash["navigate('/dashboard')"]
    GoDash --> RouteGuardCheck["ProtectedRoute/ProtectedAdmin/etc.\nuseAccountStatus reads congoleseProfiles/{uid}.status\nand the guards read role"]
    RouteGuardCheck --> CheckSuspended{"status == 'suspended'?"}
    CheckSuspended -->|Yes| Suspended(["→ /account-suspended"])
    CheckSuspended -->|No| Dashboard2(["→ appropriate dashboard\n(citizen dashboard, or admin/ministry\nshell if staff)"])

    Dashboard2 --> Logout["Logout — signOut(auth)"]
    Logout --> Start

    LoginForm --> Forgot["Forgot Password?"]
    Forgot --> ResetEmail["sendPasswordResetEmail"]
    ResetEmail --> CheckEmail(["Check email for reset link"])
```

**Protected-route behavior**: `ProtectedRoute` (and its role-specific variants `ProtectedAdmin`, `ProtectedGovStaff`, `ProtectedMinistryStaff`, `ProtectedSupportStaff`) subscribe to `onAuthStateChanged`, show a brief "checking session" state, then either render the page or `<Navigate>` away — to `/login` if signed out, or to a "not authorized" state if signed in but lacking the required role. This is a UX convenience; the identical check is independently enforced by `firestore.rules` for every read/write the page would attempt, so navigating directly to a protected URL without going through the guard gains no real access (see [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) §8).

---

## 9. Digital Identity Workflow

### Flowchart

```mermaid
flowchart TD
    Register(["Citizen registers"]) --> Profile["congoleseProfiles created\nstatus: pending_verification"]
    Profile --> UploadDocs["Upload identity documents\n(UploadID.jsx → signed Cloudinary upload)"]
    UploadDocs --> AdminReview["Admin reviews each document\n(approved/rejected per document)"]
    AdminReview --> AllApproved{"Primary ID + selfie\nboth approved?"}
    AllApproved -->|No| WaitMore["Remains pending_verification"]
    AllApproved -->|Yes| AutoVerify["maybeFinalizeVerification()\nstatus → verified"]
    AutoVerify --> GenID{"Has citizenId yet?"}
    GenID -->|No| GenerateIdentity["generateCitizenIdentity()\nmints citizenId (CD-YYYY-NNNNNN)\n+ memberNumber (CU-NNNNNN)"]
    GenID -->|Yes| SkipGen["Reuse existing citizenId"]
    GenerateIdentity --> CreatePublicVerification["Create publicVerifications/{citizenId}\n(sanitized mirror)"]
    SkipGen --> QR["QR code encodes\n/verify/:citizenId"]
    CreatePublicVerification --> QR
    QR --> PublicCheck(["Anyone scans QR →\n/verify/:citizenId reads ONLY\npublicVerifications, never congoleseProfiles"])

    Profile --> VisibilityChoice{"Citizen sets\nprofile visibility"}
    VisibilityChoice -->|public| PublishMirror["syncPublicCitizenProfile()\ncreates publicCitizenProfiles/{uid}"]
    VisibilityChoice -->|verified-only or private| NoMirror["No public mirror\n(or mirror deleted if one existed)"]
    PublishMirror --> DirectoryVisible(["Visible in public directory,\nsearch, follow system"])
```

### Sequence diagram

```mermaid
sequenceDiagram
    actor Citizen
    participant App as React App
    participant Auth as Firebase Auth
    participant FS as Firestore
    participant Admin as Admin (staff)

    Citizen->>App: Submit registration form
    App->>Auth: createUserWithEmailAndPassword
    Auth-->>App: uid
    App->>FS: setDoc congoleseProfiles/{uid}\n(status: pending_verification, visibility: public)
    App->>FS: setDoc publicCitizenProfiles/{uid} (best-effort)
    Citizen->>App: Upload ID document + selfie
    App->>App: POST api/cloudinary-sign (action: upload)\nverifies ID token, mints scoped signature
    App->>FS: setDoc identityDocuments/{docId} (status: pending)
    Admin->>FS: Review pending identityDocuments
    Admin->>FS: updateDoc identityDocuments/{docId} (status: approved)
    App->>App: maybeFinalizeVerification() checks\nprimary ID + selfie both approved
    App->>FS: batch: update congoleseProfiles.status = verified\n+ update publicVerifications (if citizenId exists)
    Citizen->>App: Visit /profile (My Digital Identity)
    App->>App: useIdentity() calls generateCitizenIdentity()\nif no citizenId yet
    App->>FS: transaction on counters/citizenId (atomic increment)
    App->>FS: batch: update congoleseProfiles (citizenId, memberNumber)\n+ setDoc publicVerifications/{citizenId}
    App-->>Citizen: QR code linking to /verify/:citizenId
```

### State diagram — profile verification status

```mermaid
stateDiagram-v2
    [*] --> pending_verification: Registration
    pending_verification --> under_review: Admin begins review
    under_review --> verified: All required documents approved\n(auto, via maybeFinalizeVerification)
    pending_verification --> verified: Admin manual approve
    verified --> suspended: Admin suspend
    pending_verification --> rejected: Admin reject
    pending_verification --> suspended: Admin suspend
    suspended --> pending_verification: Admin reactivate (previousStatus restored)
    rejected --> pending_verification: Citizen resubmits (implicit)
```

Public/private separation: the citizen's full profile (`congoleseProfiles`) is never exposed to the public internet. Two distinct sanitized mirrors exist for two distinct purposes — `publicVerifications` (keyed by `citizenId`, proves "this ID number is real and belongs to this name") and `publicCitizenProfiles` (keyed by `uid`, powers the general public directory/search/follow features) — deliberately separate because they serve different consumers and carry slightly different field sets.

---

## 10. Government Service Application Workflow

### Flowchart

```mermaid
flowchart TD
    Choose(["Citizen chooses a service\n(passport, driver's license, police clearance,\nbirth/death/marriage certificate, permit...)"]) --> Draft["Fill form → serviceApplications doc\nstatus: draft"]
    Draft --> Submit["Submit → status: submitted"]
    Submit --> Review["Gov/ministry staff reviews\nstatus: under_review"]
    Review --> Decision{"Decision"}
    Decision -->|Need more info| MoreInfo["status: more_information_required\n+ notification to citizen"]
    MoreInfo --> Resubmit["Citizen updates & resubmits"]
    Resubmit --> Review
    Decision -->|Approve| Approved["status: approved"]
    Decision -->|Reject| Rejected["status: rejected\n+ reason"]
    Decision -->|Citizen cancels| Withdrawn["status: withdrawn"]
    Approved --> ServiceSpecific{"Service-specific issuance"}
    ServiceSpecific -->|driver_license| IssueLicense["issueDriverLicense()\ncreates driverLicenses + publicLicenseVerifications"]
    ServiceSpecific -->|police_clearance| IssueClearance["creates policeClearanceCertificates\n+ publicPoliceClearanceVerifications"]
    ServiceSpecific -->|other| RecordOnly["Application record itself\nis the certificate of approval"]
    IssueLicense --> Notify["Notification sent to citizen"]
    IssueClearance --> Notify
    RecordOnly --> Notify
    Notify --> Wallet(["Citizen's Digital Document Wallet\nshows the issued document"])
```

### Sequence diagram

```mermaid
sequenceDiagram
    actor Citizen
    actor Officer as Gov/Ministry Staff
    participant FS as Firestore

    Citizen->>FS: create serviceApplications (status: draft)
    Citizen->>FS: update status: submitted
    Officer->>FS: read serviceApplications (scoped to their ministry/gov role)
    Officer->>FS: update status: under_review
    alt needs more info
        Officer->>FS: update status: more_information_required + message
        FS-->>Citizen: notification
        Citizen->>FS: update application fields, resubmit
    end
    alt approve
        Officer->>FS: update status: approved (supervisor+ only)
        Officer->>FS: create driverLicenses/{licenseNumber} (if applicable)
        Officer->>FS: create publicLicenseVerifications/{licenseNumber}
        Officer->>FS: create serviceApplicationAuditLogs entry
        FS-->>Citizen: notification "application_approved"
    else reject
        Officer->>FS: update status: rejected + reason (supervisor+ only)
        FS-->>Citizen: notification "application_rejected"
    end
```

### State diagram — service application

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> submitted: Citizen submits
    submitted --> under_review: Staff opens for review
    under_review --> more_information_required: Staff requests more info
    more_information_required --> under_review: Citizen resubmits
    under_review --> approved: Supervisor/admin approves
    under_review --> rejected: Supervisor/admin rejects
    draft --> withdrawn: Citizen withdraws
    submitted --> withdrawn: Citizen withdraws
    approved --> expired: Time-based (permits)
    approved --> renewed: Renewal application approved,\nreferences previousApplicationId
```

**Self-approval prevention**: the rules explicitly block a staff member from approving/rejecting their own application, even if they hold the right role (`request.auth.uid != resource.data.applicantUserId` is part of the decider branch) — verified for both embassy officer/supervisor roles in `tests/embassyPortal.test.js`.

---

## 11. Business Workflow

```mermaid
flowchart TD
    Register(["Owner registers a business"]) --> BizDraft["businesses doc created\nstatus: pending"]
    BizDraft --> CommerceReview["Commerce Ministry reviews"]
    CommerceReview --> BizDecision{"Decision"}
    BizDecision -->|Approve| Approved["status: approved"]
    BizDecision -->|Reject| Rejected["status: rejected"]
    Approved --> Portal["Owner Portal unlocked:\nrequest licenses, manage staff"]
    Portal --> LicenseReq["Request businessLicenses\n(status: pending)"]
    LicenseReq --> LicenseReview["Commerce reviews license"]
    LicenseReview --> LicenseDecision{"Decision"}
    LicenseDecision -->|Approve| LicenseActive["status: active"]
    LicenseDecision -->|Reject| LicenseRejected["status: rejected"]
    Portal --> StaffAdd["Owner adds businessStaff\n(status: active)"]
    Approved --> CanSuspend{"Later: violation found?"}
    CanSuspend -->|Yes| Suspended["Commerce suspends\nstatus: suspended"]
    CanSuspend -->|Closed by owner| Closed["status: closed"]
```

### Sequence diagram

```mermaid
sequenceDiagram
    actor Owner
    actor Commerce as Commerce Ministry Staff
    participant FS as Firestore

    Owner->>FS: create businesses (status: pending, ownerUserId: uid)
    Commerce->>FS: read pending businesses (ministryCode: commerce)
    Commerce->>FS: update status: approved
    Commerce->>FS: create publicBusinessRegistryVerifications mirror
    Owner->>FS: create businessLicenses (businessId, status: pending)
    Commerce->>FS: update businessLicenses status: active
    Owner->>FS: create businessStaff (businessId, userId, status: active)
    Note over Owner,FS: Owner can now grant staff edit rights\nscoped to isActiveStartupStaff()-style checks
```

State machine (business): `pending → approved | rejected`, then `approved → suspended | closed`. Business licenses: `pending → active | rejected`, then `active → suspended | expired`.

---

## 12. Jobs Workflow

```mermaid
flowchart TD
    Employer(["Employer"]) --> PostJob["Create jobs doc\nstatus: published, postedBy: uid"]
    PostJob --> Discovery(["Public discovery — anyone can browse\n/jobs, filtered where status=='published'"])
    Discovery --> Candidate(["Candidate applies"])
    Candidate --> JobApp["jobApplications doc created\ndoc ID = jobId_applicantUserId (deterministic)"]
    JobApp --> DedupCheck{"Doc already exists\nfor this job+applicant?"}
    DedupCheck -->|Yes| Blocked["Create fails — Firestore\nrejects the duplicate doc ID"]
    DedupCheck -->|No| Created["Application recorded"]
    Created --> Notify1["Notification to employer\n(New Applicant Received)"]
    Employer --> Review["JobApplicants.jsx — review list"]
    Review --> Status{"Update applicant status"}
    Status -->|shortlisted/rejected/hired| Notify2["Notification to applicant\n(Job Application Update)"]
```

Duplicate prevention here is structural, not a query-then-check race: `applicationIdFor(jobId, applicantUserId)` builds the deterministic doc ID `{jobId}_{applicantUserId}` (see [`ALGORITHMS.md`](ALGORITHMS.md)), so a second attempt to apply is a Firestore document-ID collision the rules reject outright, immune to concurrent double-submit races that a "query then create" approach would be vulnerable to.

---

## 13. Startup Workflow

```mermaid
flowchart TD
    Founder(["Founder"]) --> Create["Create startups doc\nstatus: draft, stage: idea|mvp|early_revenue|growth|scaling"]
    Create --> SubmitStartup["Submit → status: pending_approval"]
    SubmitStartup --> CommerceReview["Commerce Ministry reviews"]
    CommerceReview --> Decision{"Decision"}
    Decision -->|Approve| Verified["status: approved (displayed as 'Verified')"]
    Decision -->|Reject| StartupRejected["status: rejected"]
    Verified --> PublicListing(["Public Startup Hub listing"])
    Verified --> FounderLink["Invite additional founders\n(startupFounderLinks — consent-based,\ninvitee must accept)"]
    Verified --> StaffLink["Add startupStaff\n(edit rights, not verification rights)"]
    PublicListing --> Mentorship["Investors/mentors browse,\nrequest via startupMentorshipRequests"]
    Verified --> CanSuspend{"Violation found?"}
    CanSuspend -->|Yes| StartupSuspended["status: suspended"]
    CanSuspend -->|Owner closes| StartupClosed["status: closed"]
```

Founder linking is explicitly **consent-based**: an owner invites a founder by profile search, but the link only becomes active once the invited founder accepts it themselves — the owner cannot unilaterally attribute someone else as a founder on a public-facing startup page.

---

## 14. Justice / Public Safety Workflow

```mermaid
flowchart TD
    subgraph Public["Public directories — no login required"]
        LegalAidDir["Legal Aid Directory\n(legalAidResources, isActive filter)"]
        CourtDir["Court Directory\n(courtDirectory, isActive filter)"]
        SafetyDir["Public Safety Resources"]
    end

    subgraph Private["Private applications"]
        PoliceApp["Police Clearance application\n(serviceApplications, serviceType: police_clearance)"]
        CivilApp["Civil status applications\n(marriage/death/residence certificate,\ncivil record correction)"]
    end

    PoliceApp --> JusticeReview["Justice Ministry review\n(isMinistryStaffOf('justice'))"]
    CivilApp --> JusticeReview
    JusticeReview --> Approve{"Approve?"}
    Approve -->|Yes, police_clearance| IssueCert["policeClearanceCertificates created\n+ publicPoliceClearanceVerifications mirror"]
    IssueCert --> QRVerify(["QR verification —\n/verify/police-clearance/:certificateNumber\nreads ONLY the public mirror"])

    LegalAidDir -.->|"self-service listing"| ClaimFlow["legalAidResourceClaims —\nprovider claims ownership of a listing"]
    CourtDir -.->|"staff assignment"| CourtStaffFlow["courtStaff — Justice staff assign\ncourt staff who can publish hearing calendars"]
```

Public directories (`legalAidResources`, `courtDirectory`, `publicSafetyResources`) are separate collections from the private application pipeline (`serviceApplications`) — a citizen applying for a police clearance certificate is never mixed into the same collection a visitor browses for legal aid providers.

---

## 15. Crisis / Emergency Workflow

```mermaid
flowchart TD
    Citizen(["Citizen witnesses/experiences\nan incident"]) --> PrivateReport["crisisReports created\nreporterUserId: uid (private)"]
    PrivateReport --> AdminReview["Admin/crisis staff reviews"]
    AdminReview --> Verify{"Verified as real\n& safe to publish?"}
    Verify -->|Yes| SanitizedAlert["publicCrisisAlerts created\n— reporter identity, contact info,\nand precise location stripped"]
    Verify -->|No / needs more info| StaysPrivate["Remains in crisisReports only"]
    SanitizedAlert --> PublicView(["Anyone can view —\n/crisis-alerts, no login"])

    MissingPerson(["Missing person case"]) --> MPRecord["missingPersonReports"]
    MPRecord --> MPReview["Admin reviews"]
    MPReview --> MPPublish(["Published to /crisis/missing-persons\n— public-facing fields only"])

    EmergencyRes(["Emergency Resources"]) --> AlwaysPublic(["emergencyResources —\nalways public, staff-managed directory"])
```

**Why private report and public alert are separate records**: a crisis report necessarily contains the reporter's identity (for follow-up, and to prevent anonymous abuse of the reporting system) and can contain unverified, sensitive, or precisely-located information unsafe to broadcast before review. The public alert is a distinct document, written only after admin review, containing only what's been deliberately judged safe to publish — the same sanitized-mirror pattern used for `publicAgricultureAlerts` and `publicInfrastructureAlerts`.

---

## 16. Digital Document Wallet

```mermaid
flowchart TD
    Approved(["Application approved"]) --> IssueDoc{"Service type"}
    IssueDoc -->|driver_license| License["driverLicenses record\n+ issueDate + expirationDate\n(5-year validity)"]
    IssueDoc -->|police_clearance| Clearance["policeClearanceCertificates record"]
    IssueDoc -->|passport, certificates| CertRecord["serviceApplications record itself\n(issuedIssueDate/issuedExpirationDate\nfields, admin-set only)"]
    License --> Wallet["Digital Document Wallet\n(/government/wallet) aggregates\nall of the citizen's issued documents"]
    Clearance --> Wallet
    CertRecord --> Wallet
    Wallet --> QRDisplay["Each document shows a QR code\nlinking to its public verification page"]
    License --> ExpiryCheck{"Approaching expirationDate?"}
    ExpiryCheck -->|Yes| RenewalReminder["Client-computed reminder notification\n(self-service notification type)"]
    RenewalReminder --> RenewalApp["Citizen submits a renewal\nserviceApplications, previousApplicationId\nset + cross-checked against the original"]
    RenewalApp --> Approved
    Approved -->|renewal path| Supersede["Old license marked status: replaced,\nsupersededBy: new license number"]
```

Renewal/supersession is validated on **both** ends: `firestore.rules`' `isValidPassportReference()`/`isValidLicenseReference()` checks server-side that a renewal genuinely references the citizen's own, already-approved, not-yet-superseded prior document — and `issueDriverLicense()` re-validates the same thing again in application code as defense-in-depth, rather than trusting the rules check alone.

---

## 17. Notification Architecture

```mermaid
sequenceDiagram
    participant Trigger as System event\n(approval, follow, message, license expiring...)
    participant App as App code
    participant FS as Firestore (notifications)
    participant Client as Recipient's client\n(NotificationsCenter.jsx)
    participant PushAPI as api/push-sender.js
    participant FCM as Firebase Cloud Messaging

    Trigger->>App: e.g. admin approves application
    App->>FS: addDoc notifications\n{to: recipientEmail, type, message, read: false}
    Client->>FS: onSnapshot notifications where to == myEmail
    FS-->>Client: real-time notification list
    Note over PushAPI,FCM: Prepared but only invoked by\nprivileged staff for allowlisted types —\nnot every notification triggers a push
    App->>PushAPI: (staff-only) POST with target + allowlisted type
    PushAPI->>PushAPI: verify caller role + type allowlist
    PushAPI->>FCM: send to registered pushTokens
    FCM-->>Client: native push notification
```

**Implemented vs. prepared-but-not-wired**: the in-app `notifications` collection is fully live — every notification type in the codebase (application status changes, new follower, new message, RSVP confirmation, mentorship requests, etc.) writes there and renders in `NotificationsCenter.jsx` in real time. Push delivery via FCM is implemented end-to-end in `api/push-sender.js` and `pushTokens`/`pushSendLogs`, but is deliberately **narrow-scope**: only privileged staff can trigger a push, and only for a fixed allowlist of official/status-update types — it is not wired to fire automatically for every in-app notification.

---

## 18. Messaging Architecture

```mermaid
sequenceDiagram
    actor A as Citizen A
    actor B as Citizen B
    participant FS as Firestore

    A->>FS: getOrCreateConversation(B.uid)
    FS-->>A: conversations doc (participants: [A.uid, B.uid])
    A->>FS: addDoc messages (conversationId, senderId: A.uid, text)
    Note over FS: rule: sender must be in\nconversation.participants
    FS-->>B: onSnapshot messages where conversationId == X
    B->>FS: markConversationRead
    alt A has blocked B
        B->>FS: attempt to send message
        FS--xB: denied — blockedUsers check in messages create rule
    end
```

Privacy/security boundaries: a `messages` document can only be created by a participant of the referenced `conversations` document, and only if the sender is not blocked by the recipient (`blockedUsers`, deterministic doc ID `blockerUid_blockedUid`). Reading a conversation's messages is restricted to its `participants` array — no broader "staff can read all messages" branch exists anywhere in the rules.

---

## 19. Offline / Mobile Architecture

```mermaid
flowchart TB
    subgraph WebBuild["Shared Web Build"]
        ViteReact["React/Vite SPA (dist/)"]
    end
    subgraph CapacitorShell["Capacitor Native Shell"]
        iOS["iOS"]
        Android["Android"]
    end
    ViteReact --> CapacitorShell

    subgraph NativeFeatures["src/mobile/ — native-only additions"]
        OfflineDetect["Offline detection\n(@capacitor/network)"]
        DraftQueue["Draft queue\n(draftQueue.js — Preferences-backed)"]
        SecureStorage["Secure storage\n(capacitor-secure-storage-plugin)"]
        Biometric["Biometric gate\n(capacitor-native-biometric)"]
        QRScan["QR scanning\n(@capacitor-mlkit/barcode-scanning)"]
        DeepLinks["Deep links\n(@capacitor/app, validated destinations)"]
        PushReg["Push token registration\n(@capacitor/push-notifications)"]
    end

    CapacitorShell --> NativeFeatures
    OfflineDetect -->|"connection lost"| DraftQueue
    DraftQueue -->|"connection restored"| SyncQueue["syncQueue(handlers)\nreplays queued drafts, idempotently"]
    SyncQueue -->|"conflict detected"| ConflictState["draft.status = 'conflict'\n(surfaced to user, not silently overwritten)"]
    SyncQueue -->|"success"| Firestore1[("Firestore")]
```

See [`ALGORITHMS.md`](ALGORITHMS.md) for the exact offline-sync/conflict-detection algorithm. **Native device-testing status**: this codebase's mobile layer was built and unit/logic-tested (`tests/draftQueue.test.js`, `tests/offlineCache.test.js`, `tests/mobileLinkValidation.test.js`) and exercised via the iOS Simulator during development; it has not been verified on a physical iOS or Android device, and the platform owner should treat biometric, secure-storage, and push-token-registration behavior as simulator-verified rather than device-confirmed until that pass happens.
