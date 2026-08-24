# Congo Unity — Data Flow Diagrams

> Part of the [documentation index](README.md). Covers Section 14 (Data Flow Diagrams) of the engineering documentation package. Notation: rectangles are external entities, rounded/stadium shapes are processes, cylinders are Firestore collections (data stores). Every process and store name below corresponds to a real page/service/collection in the repository — see [`DATABASE.md`](DATABASE.md) for the full collection reference and [`ARCHITECTURE.md`](ARCHITECTURE.md) for the system architecture these flows sit inside.

---

## DFD Level 0 — Context Diagram

The whole platform as one process, showing every external actor and external service it talks to.

```mermaid
flowchart LR
    Visitor(["Anonymous Visitor"])
    Citizen(["Citizen"])
    BizOwner(["Business Owner /\nEmployer / Founder"])
    GovStaff(["Gov / Ministry / Registry Staff"])
    Admin(["Platform Administrator"])

    CU(("Congo Unity Platform"))

    FBAuth[["Firebase Authentication"]]
    Firestore[["Cloud Firestore"]]
    Cloudinary[["Cloudinary\n(image/document hosting)"]]
    Anthropic[["Anthropic API\n(AI assistant)"]]
    FCM[["Firebase Cloud Messaging\n(push notifications)"]]
    Vercel[["Vercel\n(hosting + serverless API)"]]

    Visitor -- "browse public data,\nverify QR codes" --> CU
    Citizen -- "register, apply for services,\nmanage identity, message, report" --> CU
    BizOwner -- "register business/startup,\npost jobs, manage staff" --> CU
    GovStaff -- "review applications,\nissue documents, moderate" --> CU
    Admin -- "manage users, ministries,\nanalytics, moderation" --> CU

    CU <-- "identity, ID tokens" --> FBAuth
    CU <-- "reads/writes,\nsecured by rules" --> Firestore
    CU <-- "signed uploads,\ndelivery URLs" --> Cloudinary
    CU <-- "AI assistant prompts/replies" --> Anthropic
    CU -- "push notifications\n(staff-triggered, allowlisted)" --> FCM
    CU -- "static build + api/*.js" --> Vercel
    FCM -- "delivers to device" --> Citizen
```

---

## DFD Level 1 — Major Subsystems

The platform decomposed into its functional verticals, each reading/writing its own Firestore collections but sharing the identity, notification, and audit-log infrastructure.

```mermaid
flowchart TB
    subgraph Actors["Actors"]
        direction LR
        V(["Visitor"]) 
        C(["Citizen"])
        S(["Staff / Ministry / Registry"])
    end

    P1(["1. Identity &\nProfile"])
    P2(["2. Government\nServices"])
    P3(["3. Business /\nEconomy"])
    P4(["4. Jobs"])
    P5(["5. Education"])
    P6(["6. Health"])
    P7(["7. Agriculture"])
    P8(["8. Infrastructure"])
    P9(["9. Justice &\nPublic Safety"])
    P10(["10. Crisis /\nEmergency"])
    P11(["11. Messaging &\nCommunity"])
    P12(["12. Notifications"])
    P13(["13. Administration &\nModeration"])
    P14(["14. Ministries\n(cross-cutting)"])

    DS1[("congoleseProfiles /\npublicCitizenProfiles")]
    DS2[("serviceApplications /\ndriverLicenses / etc.")]
    DS3[("businesses / startups /\ninvestment / procurement")]
    DS4[("jobs / jobApplications")]
    DS5[("schools / studentProfiles /\ncourses")]
    DS6[("hospitals / patientProfiles /\nmedicalAppointments")]
    DS7[("farmers / cooperatives /\ncropDiseaseReports")]
    DS8[("infrastructureProjects /\ntransportOperators")]
    DS9[("policeClearanceCertificates /\nlegalAidResources / courtDirectory")]
    DS10[("crisisReports /\nmissingPersonReports")]
    DS11[("conversations / messages /\ncommunityPosts")]
    DS12[("notifications /\npushTokens")]
    DS13[("*AuditLogs (per domain) /\nuserReports / supportTickets")]
    DS14[("ministries")]

    V --> P1
    C --> P1 & P2 & P3 & P4 & P5 & P6 & P7 & P8 & P9 & P10 & P11
    S --> P2 & P3 & P5 & P6 & P7 & P8 & P9 & P10 & P13 & P14

    P1 <--> DS1
    P2 <--> DS2
    P3 <--> DS3
    P4 <--> DS4
    P5 <--> DS5
    P6 <--> DS6
    P7 <--> DS7
    P8 <--> DS8
    P9 <--> DS9
    P10 <--> DS10
    P11 <--> DS11

    P2 --> P12
    P3 --> P12
    P4 --> P12
    P10 --> P12
    P11 --> P12
    P12 <--> DS12

    P2 --> P13
    P3 --> P13
    P9 --> P13
    P10 --> P13
    P13 <--> DS13

    P14 <--> DS14
    P14 -.->|"scopes staff access to"| P2
    P14 -.->|"scopes staff access to"| P3
    P14 -.->|"scopes staff access to"| P9
```

Every subsystem above sits behind the identical `firestore.rules` authorization boundary described in [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) §8 — this diagram shows data flow, not the security boundary itself (see the Security Architecture Diagram in [`ARCHITECTURE.md`](ARCHITECTURE.md) for that).

---

## DFD Level 2 — Detailed Subsystem Diagrams

### 2.1 Digital Identity

```mermaid
flowchart TB
    Citizen(["Citizen"])
    Admin(["Admin"])

    P1(["1.1 Register /\nCreate Profile"])
    P2(["1.2 Upload ID\nDocuments"])
    P3(["1.3 Review\nDocuments"])
    P4(["1.4 Finalize\nVerification\n(auto)"])
    P5(["1.5 Generate\nCitizen ID"])
    P6(["1.6 Sync Public\nMirrors"])

    DS1[("congoleseProfiles")]
    DS2[("identityDocuments")]
    DS3[("publicVerifications")]
    DS4[("publicCitizenProfiles")]
    DS5[("counters/citizenId")]
    DS6[("verificationAuditLogs")]

    Citizen --> P1 --> DS1
    Citizen --> P2 --> DS2
    Admin --> P3 --> DS2
    P3 --> P4
    P4 <--> DS1
    P4 --> DS6
    Citizen -- "first profile visit" --> P5
    P5 <--> DS5
    P5 --> DS1
    P5 --> DS3
    P4 --> P6
    P1 --> P6
    P6 --> DS4
```

### 2.2 Government Service Application

```mermaid
flowchart TB
    Citizen(["Citizen"])
    Staff(["Gov / Ministry Staff"])

    P1(["2.1 Draft\nApplication"])
    P2(["2.2 Submit"])
    P3(["2.3 Triage /\nReview"])
    P4(["2.4 Decide\n(Approve/Reject)"])
    P5(["2.5 Issue Document\n(service-specific)"])

    DS1[("serviceApplications")]
    DS2[("driverLicenses /\npoliceClearanceCertificates")]
    DS3[("public*Verifications")]
    DS4[("serviceApplicationAuditLogs")]
    DS5[("notifications")]

    Citizen --> P1 --> DS1
    Citizen --> P2 --> DS1
    Staff --> P3 --> DS1
    P3 --> DS5
    Staff --> P4 --> DS1
    P4 --> DS4
    P4 --> DS5
    P4 --> P5
    P5 --> DS2
    P5 --> DS3
```

### 2.3 Digital Document Wallet

```mermaid
flowchart TB
    Citizen(["Citizen"])

    P1(["3.1 Aggregate\nIssued Documents"])
    P2(["3.2 Render QR\nCode"])
    P3(["3.3 Check\nExpiry"])
    P4(["3.4 Submit\nRenewal"])

    DS1[("driverLicenses")]
    DS2[("policeClearanceCertificates")]
    DS3[("serviceApplications\n(issued certificates)")]
    DS4[("serviceApplications\n(renewal, previousApplicationId)")]

    Citizen --> P1
    DS1 --> P1
    DS2 --> P1
    DS3 --> P1
    P1 --> P2
    P1 --> P3
    P3 -- "approaching expirationDate" --> Citizen
    Citizen --> P4 --> DS4
```

### 2.4 Business Registration

```mermaid
flowchart TB
    Owner(["Business Owner"])
    Commerce(["Commerce Ministry Staff"])

    P1(["4.1 Register\nBusiness"])
    P2(["4.2 Review"])
    P3(["4.3 Request\nLicense"])
    P4(["4.4 Review\nLicense"])
    P5(["4.5 Manage\nStaff"])

    DS1[("businesses")]
    DS2[("businessLicenses")]
    DS3[("businessStaff")]
    DS4[("publicBusinessRegistryVerifications")]

    Owner --> P1 --> DS1
    Commerce --> P2 --> DS1
    P2 --> DS4
    Owner --> P3 --> DS2
    Commerce --> P4 --> DS2
    Owner --> P5 --> DS3
```

### 2.5 Jobs

```mermaid
flowchart TB
    Employer(["Employer"])
    Candidate(["Candidate"])

    P1(["5.1 Post Job"])
    P2(["5.2 Discover /\nBrowse (public)"])
    P3(["5.3 Apply\n(deterministic ID dedup)"])
    P4(["5.4 Review\nApplicants"])
    P5(["5.5 Update\nStatus"])

    DS1[("jobs")]
    DS2[("jobApplications")]
    DS3[("notifications")]

    Employer --> P1 --> DS1
    DS1 --> P2 --> Candidate
    Candidate --> P3 --> DS2
    P3 --> DS3
    Employer --> P4 --> DS2
    Employer --> P5 --> DS2
    P5 --> DS3
```

### 2.6 Startup Hub

```mermaid
flowchart TB
    Founder(["Founder"])
    Commerce(["Commerce Ministry Staff"])
    Investor(["Investor / Mentor"])

    P1(["6.1 Create\nStartup"])
    P2(["6.2 Review /\nVerify"])
    P3(["6.3 Invite\nFounders\n(consent-based)"])
    P4(["6.4 Public\nListing"])
    P5(["6.5 Request\nMentorship"])

    DS1[("startups")]
    DS2[("startupFounderLinks")]
    DS3[("startupStaff")]
    DS4[("startupMentorshipRequests")]

    Founder --> P1 --> DS1
    Commerce --> P2 --> DS1
    P2 --> P4
    DS1 --> P4 --> Investor
    Founder --> P3 --> DS2
    Founder --> DS3
    Investor --> P5 --> DS4
```

### 2.7 Crisis Reporting

```mermaid
flowchart TB
    Reporter(["Citizen / Reporter"])
    Admin(["Admin / Crisis Staff"])
    Public(["Anonymous Visitor"])

    P1(["7.1 Submit\nPrivate Report"])
    P2(["7.2 Review"])
    P3(["7.3 Sanitize &\nPublish Alert"])
    P4(["7.4 View Public\nAlerts"])

    DS1[("crisisReports")]
    DS2[("publicCrisisAlerts")]
    DS3[("crisisAuditLogs")]

    Reporter --> P1 --> DS1
    Admin --> P2 --> DS1
    P2 --> DS3
    P2 --> P3
    P3 --> DS2
    DS2 --> P4 --> Public
```

### 2.8 Messaging

```mermaid
flowchart TB
    UserA(["Citizen A"])
    UserB(["Citizen B"])

    P1(["8.1 Get or Create\nConversation"])
    P2(["8.2 Send\nMessage"])
    P3(["8.3 Block\nCheck"])
    P4(["8.4 Real-time\nDelivery"])

    DS1[("conversations")]
    DS2[("messages")]
    DS3[("blockedUsers")]

    UserA --> P1 --> DS1
    UserA --> P2 --> P3
    P3 <--> DS3
    P3 -- "not blocked" --> DS2
    DS2 --> P4 --> UserB
```

### 2.9 Public Profile Publication

```mermaid
flowchart TB
    Citizen(["Citizen"])
    Visitor(["Anonymous Visitor"])

    P1(["9.1 Set\nVisibility"])
    P2(["9.2 Sanitize\n(allowlist fields)"])
    P3(["9.3 Publish /\nRemove Mirror"])
    P4(["9.4 Browse Public\nDirectory / Search"])

    DS1[("congoleseProfiles")]
    DS2[("publicCitizenProfiles")]

    Citizen --> P1 --> DS1
    P1 --> P2 --> P3
    P3 -- "visibility == public" --> DS2
    P3 -- "visibility != public" --> P3b(["delete mirror"])
    DS2 --> P4 --> Visitor
```

This is the flow that directly implements Algorithm 1 (Public Profile Sanitization) and Algorithm 20 (Public/Private Data Separation) from [`ALGORITHMS.md`](ALGORITHMS.md) — the sanitize step (9.2) is a pure, in-memory allowlist transform, never a database read of the private document beyond what the caller already has in hand.

### 2.10 Offline Synchronization

```mermaid
flowchart TB
    Citizen(["Citizen\n(mobile, offline)"])
    Network(["Network status\nmonitor"])

    P1(["10.1 Enqueue\nDraft"])
    P2(["10.2 Detect\nReconnection"])
    P3(["10.3 Sync Queue\n(replay handlers)"])
    P4(["10.4 Conflict\nCheck"])
    P5(["10.5 Commit to\nFirestore"])

    DS1[("Local draft queue\n(Preferences / localStorage)")]
    DS2[("Firestore\n(target collection)")]

    Citizen --> P1 --> DS1
    Network -- "online event" --> P2 --> P3
    DS1 --> P3
    P3 --> P4
    P4 -- "baseVersion stale" --> P3b(["mark 'conflict'\n(no write)"])
    P4 -- "baseVersion current" --> P5 --> DS2
    P5 -- "success" --> P3c(["remove from queue"])
    P5 -- "failure (non-conflict)" --> P3d(["mark 'failed',\nincrement attempts"])
```

Corresponds directly to Algorithms 15–18 in [`ALGORITHMS.md`](ALGORITHMS.md) (Offline Draft Queue, Offline Synchronization, Conflict Detection, Retry Handling).

---

## Notes on scope and accuracy

- Every data store cylinder above names a real Firestore collection confirmed in [`DATABASE.md`](DATABASE.md).
- Ministry/registry-scoped read narrowing (Algorithm 3/4 in [`ALGORITHMS.md`](ALGORITHMS.md)) is omitted from these diagrams for readability — it narrows *who* can trigger a process, not the data flow shape itself.
- Push notification delivery (FCM) is omitted from the Level 2 diagrams above except where directly relevant, since it is deliberately narrow-scope and staff-triggered only (see [`ALGORITHMS.md`](ALGORITHMS.md) Algorithm 12) rather than a step every flow passes through.
