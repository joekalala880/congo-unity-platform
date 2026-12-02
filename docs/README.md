# Congo Unity — Engineering Documentation

This is the complete software-engineering documentation package for the Congo Unity Platform: what it does, how it's architected, how data flows, how authorization works, how it's secured, what algorithms it uses, how it's tested, how it's deployed, and the engineering decisions behind it.

Every diagram and claim in this package is audited against the real repository (commit `1aa91cf`) — no invented features, collections, roles, algorithms, or APIs. Where something is planned but not yet implemented or verified, it's labeled as such rather than presented as done. See [`ACCURACY_AUDIT.md`](ACCURACY_AUDIT.md) for the verification pass this package went through.

## Start here

New to this codebase? Read in this order:
1. [`ARCHITECTURE.md`](ARCHITECTURE.md) — the 30-second and 2-minute overviews, system architecture
2. [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) — who the actors are and what they can do
3. [`DATABASE.md`](DATABASE.md) — the data model
4. [`ALGORITHMS.md`](ALGORITHMS.md) — the actual business logic

Preparing for a technical interview or company review? Start with [`COMPANY_TECHNICAL_OVERVIEW.md`](COMPANY_TECHNICAL_OVERVIEW.md) instead.

## Architecture

| Document | Contents |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | Executive overview, system architecture diagram, security architecture diagram, deployment diagram |
| [`REPOSITORY_STRUCTURE.md`](REPOSITORY_STRUCTURE.md) | Directory-by-directory responsibilities (`src/pages`, `src/services`, `api/`, `tests/`, etc.) |
| [`TECH_STACK.md`](TECH_STACK.md) | Full technology matrix with rationale — what's used, what's deliberately not used, and why |

## UML & Data Modeling

| Document | Contents |
|---|---|
| [`UML_DIAGRAMS.md`](UML_DIAGRAMS.md) | Use case diagram (actors → capabilities), class/domain model, RBAC/authorization diagram |
| [`DATABASE.md`](DATABASE.md) | Firestore data model (every collection family: purpose, fields, ownership, read/write/delete rules), Entity Relationship Diagram |
| [`DATA_FLOW_DIAGRAMS.md`](DATA_FLOW_DIAGRAMS.md) | DFD Level 0 (context), Level 1 (subsystems), Level 2 (10 detailed subsystem flows) |
| [`STATE_MACHINES.md`](STATE_MACHINES.md) | Every status-enum state machine (service applications, licenses, businesses, startups, crisis reports, etc.), enforced server-side |
| [`WORKFLOWS.md`](WORKFLOWS.md) | Flowcharts and sequence diagrams for every major feature — authentication, identity, government services, business, jobs, startups, justice, crisis, wallet, notifications, messaging, offline/mobile |

## Algorithms

| Document | Contents |
|---|---|
| [`ALGORITHMS.md`](ALGORITHMS.md) | 20 real algorithms — public profile sanitization, RBAC, province scoping, state transitions, duplicate prevention, license generation, QR verification, document verification, search, notification routing, crisis sanitization, missing-person visibility, offline queue/sync/conflict/retry, deep-link validation, public/private separation. Each entry: purpose, inputs/outputs, exact source location, pseudocode, edge cases, security considerations, complexity |

## Security

| Document | Contents |
|---|---|
| [`ARCHITECTURE.md`](ARCHITECTURE.md#24-security-architecture-diagram) | Security architecture diagram, public/private data boundary, RBAC, sanitized mirrors, audit logs, secret management, deep-link validation |
| [`PERMISSIONS.md`](PERMISSIONS.md) | Full role/permission matrix |
| [`DATA_RETENTION.md`](DATA_RETENTION.md) | Data retention policy |
| [`BACKUP_AND_RECOVERY.md`](BACKUP_AND_RECOVERY.md) | Point-in-Time Recovery, delete protection, recovery procedures |

## Testing

| Document | Contents |
|---|---|
| [`screenshots/`](screenshots) | Screenshots of the running app, captured against the local Firebase Emulator with made-up data |
| [`FEATURE_STATUS.md`](FEATURE_STATUS.md) | Per-feature table: implemented, which test files cover it, and what is still open |
| [`TESTING.md`](TESTING.md) | Test strategy, current results (694/694, re-verified live), suite breakdown, known gaps |
| [`SDLC.md`](SDLC.md) | Development process — requirements through maintenance, what's automated vs. manual |

## Deployment

| Document | Contents |
|---|---|
| [`PRODUCTION_DEPLOYMENT.md`](PRODUCTION_DEPLOYMENT.md) | Production deployment runbook |
| [`STAGING.md`](STAGING.md) | Staging environment plan |

## Mobile

| Document | Contents |
|---|---|
| [`WORKFLOWS.md`](WORKFLOWS.md#19-offline--mobile-architecture) | Offline/mobile architecture, draft queue, sync algorithm, native-feature test status |
| [`ARCHITECTURE.md`](ARCHITECTURE.md#mobile-architecture) | Capacitor shell architecture summary |
| Root [`README.md`](../README.md#mobile-app-capacitor) | Mobile local setup, build instructions, environment configuration |

## Company / Interview material

| Document | Contents |
|---|---|
| [`COMPANY_TECHNICAL_OVERVIEW.md`](COMPANY_TECHNICAL_OVERVIEW.md) | 30-second and 2-minute explanations, architecture summary, hardest engineering challenges, the public/private profile security incident, testing/scalability strategy, design tradeoffs, what's next, likely interview questions with honest answers |

## Verification

| Document | Contents |
|---|---|
| [`ACCURACY_AUDIT.md`](ACCURACY_AUDIT.md) | The final cross-check of every collection name, role name, route, status enum, and claim in this package against the live repository |

## Consolidated PDF

[`Congo_Unity_Engineering_Documentation.pdf`](Congo_Unity_Engineering_Documentation.pdf) — a single 23-page document combining the executive summary, system architecture, technology stack, UML, ERD, DFD, key flowcharts/sequence/state diagrams, algorithm summary, database architecture, security architecture, mobile/offline architecture, testing strategy, deployment architecture, SDLC, engineering challenges, and scalability — suitable to send directly to a recruiter, engineering manager, professor, or technical partner. It is a summary companion to the full markdown package above, not a replacement for it.

---

**Baseline at time of writing**: commit `1aa91cf`, build clean, lint clean, 694/694 tests passing (re-verified live against the Firebase Emulator during this documentation pass — see [`TESTING.md`](TESTING.md)). The platform has not yet been deployed to production.
