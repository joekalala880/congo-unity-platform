# Congo Unity — Software Development Life Cycle

> Part of the [documentation index](README.md). Covers Section 22 (SDLC Diagram) of the engineering documentation package. This describes the process actually followed to build this codebase (visible in its commit history and CI-equivalent local gates), not an idealized process the project aspires to.

## Process diagram

```mermaid
flowchart TD
    Req["Requirements\n(feature scope defined per version:\nV6.0 Economy, V7.0 Justice,\nV8.0 Agriculture, V9.0 Infrastructure,\nV10.0 Unification, V11.0 Mobile,\nV12.0 Public Launch)"]
    Arch["Architecture\n(data model + firestore.rules design\nBEFORE any UI code — see below)"]
    Impl["Implementation\n(service layer → UI → wiring,\nreusing existing patterns over\nnew abstractions)"]
    Lint["Lint\n(npm run lint — ESLint, zero warnings)"]
    Build["Build\n(npm run build — Vite production build)"]
    Test["Automated Tests\n(npm test — vitest)"]
    Emulator["Firebase Emulator\n(Firestore + Auth — the tests'\nactual dependency, not a mock)"]
    QA["Browser QA\n(manual — desktop/tablet/mobile\nresponsive verification)"]
    Sec["Security Review\n(firestore.rules audit —\nallowlist fields, ownership,\nstatus-machine transitions)"]
    Commit["Git Commit\n(logical, scoped commits —\nnot one giant diff per version)"]
    Staging["Staging\n(planned — docs/STAGING.md;\nno separate Firebase project\nprovisioned yet)"]
    Prod["Production\n(planned — docs/PRODUCTION_DEPLOYMENT.md;\nnot yet deployed)"]
    Monitor["Monitoring\n(planned — see Production\nDeployment runbook)"]
    Maint["Maintenance\n(next version's Requirements phase)"]

    Req --> Arch --> Impl --> Lint --> Build --> Test
    Test <--> Emulator
    Test --> QA --> Sec --> Commit
    Commit --> Staging --> Prod --> Monitor --> Maint
    Maint -.-> Req
```

## What each stage actually means in this codebase

### Requirements
Each major version (V6.0 through V12.0, visible in the git log and this session's task history) scoped a specific vertical or cross-cutting concern — e.g. V7.0 added Justice/Police Clearance, V12.0 was specifically a public-launch security/privacy hardening pass, not new features. Requirements were defined per-version, not once upfront for the whole platform — an intentionally incremental approach given the platform's breadth (a dozen government-service verticals).

### Architecture (data model + rules first)
For every new domain, the Firestore collection shape and `firestore.rules` authorization rules were designed **before** UI code — visible in the codebase's own commit-message conventions ("Design X data model + Firestore rules" consistently precedes "Build X service layer" and "Build X pages" in this project's own task history). This ordering matters: it means the authorization boundary was a design decision, not a retrofit onto already-built UI.

### Implementation
Consistent internal ordering: service layer (`src/services/*.js`, pure Firestore-calling functions) → UI pages (`src/pages/*.jsx`) → routing/navigation wiring (`src/App.jsx`, nav components) → Dashboard/cross-feature integration. New features deliberately reuse existing patterns (the sanitized-mirror pattern, the status-machine-with-officer/supervisor-tiers pattern, the deterministic-ID dedup pattern — all cataloged in [`ALGORITHMS.md`](ALGORITHMS.md)) rather than inventing a new approach per domain, which is why the same handful of algorithms recur across a dozen otherwise-unrelated verticals.

### Lint → Build → Test (the automated gate)
```bash
npm run lint     # ESLint — zero warnings required
npm run build    # Vite production build — must succeed
npm test          # vitest against the Firebase Emulator — 694/694 required
```
This three-command sequence is the actual, enforced quality gate for this codebase — re-verified live during this documentation pass (see [`TESTING.md`](TESTING.md)). There is no separate CI service configured in the repository (no `.github/workflows/`) — these commands are run locally/on-demand rather than automatically on every push, a known gap noted under "What I would improve next" in [`COMPANY_TECHNICAL_OVERVIEW.md`](COMPANY_TECHNICAL_OVERVIEW.md).

### Firebase Emulator
Not a separate stage so much as automated tests' hard dependency — `@firebase/rules-unit-testing` requires a live Firestore+Auth emulator instance (`npm run emulators`) to execute the majority of the suite (see [`TESTING.md`](TESTING.md) for why rules tests dominate). Tests run without it complete but silently skip every emulator-dependent assertion — verified directly during this pass (26 pure-function tests pass standalone; the other 668 correctly report `ECONNREFUSED` and skip rather than falsely passing).

### Browser QA
Manual verification across desktop/tablet/mobile breakpoints and the actual user-facing flows a rules test can't assert (visual layout, form usability, navigation). Documented in `tests/MANUAL_TESTING.md`.

### Security Review
A recurring, explicit audit pass — not a one-time gate — checking `firestore.rules` for the specific defect classes this codebase has repeatedly guarded against: missing `keys().hasOnly()` field allowlists, missing ownership checks, missing status-transition validation, and (most significantly, in V12.0) any collection unintentionally readable without authentication. The `securityAuditV10.test.js` file and the anonymous-access denial sweep (`anonymousAccessSweep.test.js`) are this review pass's codified, regression-proof form.

### Git Commit
Logical, scoped commits per feature/fix rather than one large diff per version — visible in the git log (e.g. the five separate V12.0 "Public Launch" commits, each addressing one distinct concern: profile privacy split, anonymous-access test sweep, home page polish, PII-leak fixes, curated navigation).

### Staging / Production / Monitoring / Maintenance
**Planned, not yet executed** — `docs/STAGING.md` and `docs/PRODUCTION_DEPLOYMENT.md` are complete runbooks for these stages, but as of this document the platform has not been deployed (no Firestore rules push to a production project's live rules, no Vercel hosting deploy, no custom domain — see [`ARCHITECTURE.md`](ARCHITECTURE.md) "Current production-readiness status"). This is stated plainly rather than implied otherwise: the SDLC diagram above shows the full intended cycle, but only the Requirements-through-Commit portion has actually executed to date. Maintenance loops back to Requirements — the platform's own version history (V6.0 → V12.0) is direct evidence this loop already ran several times.

## Branching and release model

A single `main` branch (confirmed via `git status`/`git log` — no long-lived feature branches visible in history), with each version's work landing as a sequence of commits directly against it. This matches a small-team/solo-maintainer development model rather than a multi-team trunk-based-with-PRs model — appropriate to the project's actual current team size, not a gap to be immediately fixed.
