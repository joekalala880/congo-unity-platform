# Congo Unity — Company / Technical Interview Overview

> Part of the [documentation index](README.md). Covers Section 18 of the engineering documentation package — written specifically for software companies, recruiters, engineering managers, and technical interviews. Every claim here is checked against the actual codebase (commit `1aa91cf`); nothing is aspirational. See [`ALGORITHMS.md`](ALGORITHMS.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`DATABASE.md`](DATABASE.md), and [`TESTING.md`](TESTING.md) for the underlying detail behind every claim below.

---

## 30-second explanation

> "Congo Unity is a government-services platform for the DRC — one app covering digital identity, license/passport applications, business registration, health/education directories, and crisis reporting, for both citizens and government staff. It's a React/Firebase SPA where Firestore Security Rules — not just frontend guards — are the actual authorization boundary, with about 115 collections across a dozen government verticals, a Capacitor mobile wrapper with offline support, and 694 tests running against a real Firebase Emulator, not mocks."

## 2-minute explanation

> "Congo Unity solves a specific access problem: government services in a country the size of the DRC are hard to reach if you're rural, mobile-only, low-bandwidth, or in the diaspora. The platform is a single Firebase-backed app that stands in for a stack of disconnected paper and in-person processes — passport and driver's license applications, business registration, police clearance certificates, hospital/school directories, crisis and missing-person reporting.
>
> Architecturally, it's a React 19 SPA that talks directly to Firestore from the browser — there's no traditional backend server. The actual authorization boundary is `firestore.rules`, evaluated by Firestore itself on every request: every collection denies by default, and each one explicitly opts back in with an ownership or role check. React route guards exist too, but they're UX-only — a determined caller bypassing the frontend entirely would hit the exact same rules, because the rules don't trust the frontend for anything.
>
> There are only three small pieces of actual server-side code, all Vercel serverless functions: one signs Cloudinary upload URLs for identity documents, one proxies AI assistant requests so the API key never reaches the browser, and one sends push notifications, gated to privileged staff and a fixed type allowlist.
>
> The role model has four independent axes — a primary role, a ministry-scoped role, a registry-scoped role, and an optional province scope — checked separately in the rules so a Commerce ministry staffer, say, structurally cannot touch Justice ministry data even if a bug elsewhere granted general ministry-staff status.
>
> The hardest problem I actually had to solve, and fix after shipping, was public/private data separation: Firestore Security Rules can allow or deny a whole document read, but can't redact individual fields. So every domain that needs a public-facing view of otherwise-private data — citizen profiles, crisis alerts, license verification — gets a separate, purpose-built public mirror collection with an explicit field allowlist, not a filtered read of the private document. I found and fixed a real leak where a public page was reading the private profile collection directly, and rebuilt the pattern with a full anonymous-access denial test sweep to make sure it couldn't happen again silently.
>
> It also ships as a native iOS/Android app via Capacitor, with an offline draft queue, conflict detection, and QR/deep-link verification that's allowlist-only — never opens an arbitrary scanned URL."

## Architecture explanation

See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full diagram set. In summary: **Client** (React/Vite SPA + Capacitor mobile shell) → **Firebase Authentication** (identity) → **Cloud Firestore** (data + the actual authorization boundary, via `firestore.rules`) → **three Vercel serverless functions** (the only server-side code, each independently token-verified) → **external services** (Cloudinary for files, Anthropic for AI, FCM for push). No Cloud Functions, no traditional backend, no ORM — the database's own rules engine is the security layer.

## The most difficult engineering challenges

1. **Public/private data separation without field-level redaction.** Firestore's all-or-nothing document read model means "let anyone read this profile except the email field" isn't expressible. The solution — a deliberately maintained, allowlist-built public mirror collection per sensitive domain (`publicCitizenProfiles`, `publicVerifications`, `publicCrisisAlerts`, and five more) — is documented in full as Algorithm 20 in [`ALGORITHMS.md`](ALGORITHMS.md). Getting this pattern *consistent* across nine independent domains, rather than each domain inventing its own variant, was the actual engineering work.

2. **A four-axis role model without a single role field.** Role (citizen/admin/embassy staff), ministry membership (8 ministries × staff/admin tiers), registry role (4 independent registries), and province scope all had to compose correctly — e.g. a ministry admin can assign staff to *their own* ministry only, and can never grant themselves elevated access through that same door (see the `isSelfLockout()` / self-escalation-blocking comments throughout `firestore.rules`, cataloged in [`ALGORITHMS.md`](ALGORITHMS.md) §3-4).

3. **A duplicate-prevention guarantee that holds under real concurrency.** For job applications, this meant computing a deterministic Firestore document ID (`{jobId}_{applicantUserId}`) rather than a query-then-create check — the latter has a real race window under a double-click or flaky retry; the former makes a duplicate a document-ID collision Firestore itself rejects, with no race window at all (Algorithm 6).

4. **An offline sync model that never silently overwrites newer server data.** The mobile draft queue's conflict-detection contract (Algorithms 15-18) required deciding, explicitly, what a queued write does when the server record moved on since the draft was queued — the answer is: stop and flag it for the user, never guess.

## Security challenges — the public/private citizen-profile problem specifically

Early in the public-launch pass, `congoleseProfiles` (the private, canonical profile — including email, phone, date of birth, citizen ID) was briefly readable, unfiltered, by any signed-in user from several public-facing pages (Directory, Global Search, follow system). The root cause was architectural, not a typo: those pages were built to read the private collection directly, filtered only by client-side logic — which Firestore rules cannot enforce per-field, so the "filtering" was cosmetic, not a security boundary.

**The fix** (documented in detail in [`DATABASE.md`](DATABASE.md) and as Algorithm 1/20 in [`ALGORITHMS.md`](ALGORITHMS.md)): a new `publicCitizenProfiles` collection, built exclusively through one allowlist function (`buildPublicCitizenProfileDoc`) that only ever reads eight specific display fields — never email, phone, DOB, or citizen ID. Every public-facing page was migrated to read this mirror instead of the private collection. A one-time idempotent backfill script populated the mirror for existing users. A dedicated anonymous-access denial test sweep (`tests/anonymousAccessSweep.test.js`, `tests/publicCitizenProfiles.test.js`, `tests/homePagePublicReads.test.js`) was added specifically to make this class of regression structurally hard to reintroduce — asserting both that private collections deny anonymous reads *and* that the intended-public collections allow them, so a future rules change can't silently break either direction.

This is the single most instructive incident in the codebase's history for an engineering interview: it demonstrates recognizing that a security control implemented in application code (client-side filtering) is not a security control at all when the actual enforcement point (Firestore Security Rules) can't see or enforce it, and it demonstrates the fix as a genuine architecture change (a new data model pattern, applied consistently across nine domains), not a patch.

## Testing strategy

See [`TESTING.md`](TESTING.md) for full detail. In summary: 694 tests, two layers — pure-function unit tests (offline queue, deep-link validation) and Firestore Security Rules tests run against a **real Firebase Emulator** via `@firebase/rules-unit-testing`, not mocked. The rules tests dominate the suite (668 of 694) because the platform's actual authorization logic lives entirely in `firestore.rules` — there's no separate backend layer where a conventional unit test would even apply. Build, lint, and the full test suite were re-verified live during this documentation pass: clean build, clean lint, 694/694 passing.

## Scalability strategy

**What scales well as-is**: Firestore's own horizontal scaling for reads/writes on indexed queries; the sanitized-mirror pattern keeps public-page reads cheap and independent of private-collection size; the serverless API surface (3 small functions) scales automatically with Vercel.

**What has a known ceiling, stated honestly**: [`ALGORITHMS.md`](ALGORITHMS.md) §11 (Search/Filtering) documents that both the public `GlobalSearch` and the staff `universalRegistrySearchService` fetch an **entire collection** and filter client-side, because Firestore has no native full-text/substring search. This is O(n) per search and the single most consequential scalability constraint currently in the codebase — acceptable at current data volumes, not acceptable at, say, a million-citizen registry. The documented path forward is a dedicated search index (Algolia, Typesense, or Firestore's own extension-based search) rather than a bigger client-side fetch.

## Design tradeoffs (stated plainly, not just praised)

| Choice | What it cost | Why it was still right for this project |
|---|---|---|
| No backend server, rules-only authorization | Every authorization rule has to be expressed in Firestore's rules language (no arbitrary server logic at the enforcement point) | Zero backend to operate/scale/secure separately; the boundary is provably consistent because there's only one place it's defined |
| Client-side search/filter over a dedicated search index | O(n) search cost, a real scaling ceiling (see above) | No extra infrastructure/cost for a platform still validating product-market fit; a documented, deliberate deferral, not an oversight |
| No global state library | Every page re-derives its own Firestore subscriptions | Firestore already is the source of truth for nearly all state; avoids a second, potentially-stale copy of server state in a client store |
| Plain CSS, no design-system framework | More CSS to write and maintain per page | Full control across a dozen visually distinct government verticals; no fighting a framework's opinions |
| Unencrypted offline draft queue (vs. secure storage) | Drafts aren't protected at rest on-device | Drafts are ordinary form data, not secrets — using the heavier encrypted store for non-sensitive data would be the wrong tradeoff in the other direction |

## What I would improve next

1. **Replace client-side collection-scan search** (Algorithm 11) with a real search index before the citizen/business/vehicle registries grow large — the single highest-priority scalability item.
2. **Add end-to-end browser test automation** (Playwright) for golden-path flows — the current suite proves the authorization boundary is correct but can't catch a UI regression that doesn't also break a rules assertion.
3. **Wire CI** (GitHub Actions or equivalent) to run lint/build/test automatically on every push — currently a locally-run gate, not an automated one (see [`SDLC.md`](SDLC.md)).
4. **Physical-device mobile QA** — the Capacitor layer is simulator-verified, not yet confirmed on real iOS/Android hardware for biometrics, secure storage, and push registration.
5. **Code-split the largest JS bundle** — the production build currently warns about one >500kB chunk; dynamic `import()` for admin/ministry-only routes (never loaded by the majority of anonymous/citizen users) is the natural fix.
6. **Complete the production deployment** — rules/indexes have not been pushed to a live production Firestore project, and there is no Vercel deployment or custom domain yet (see [`ARCHITECTURE.md`](ARCHITECTURE.md)).

---

## Likely interview questions and honest example answers

**Q: Why Firestore instead of a relational database?**
> "Congo Unity's data is naturally document-shaped — a citizen profile, a service application, a business registration — with relationships expressed as ID references rather than needing complex joins or transactions across many tables. Firestore's Security Rules also let me put the authorization boundary directly at the database layer, evaluated identically regardless of which client calls it, without building and maintaining a separate authorization service. The tradeoff is no native full-text search and no server-enforced referential integrity — both documented, known limitations I'd flag to a team before scaling this further."

**Q: How do you know your authorization rules are actually correct?**
> "By testing them against the real enforcement engine, not a description of it. 668 of the 694 tests run against a live Firebase Emulator via `@firebase/rules-unit-testing` — each one authenticates as a specific role configuration and asserts a specific read/write is allowed or denied. That's how the V12.0 anonymous-access sweep works: it doesn't just check the intended-private collections deny anonymous reads, it also checks the intended-public ones *allow* them, so a rules regression in either direction gets caught."

**Q: Tell me about a bug you found and how you fixed it.**
> "The public/private profile leak described above. I found it by auditing every public-facing page against what collection it actually read, rather than trusting a page's UI-level filtering. Once I understood the root cause — Firestore can't redact fields from an allowed read — I didn't patch the specific pages; I built one reusable pattern (a single allowlist-building function per domain, a separate mirror collection, migrate every consumer) and applied it to every other domain with the same shape (crisis reports, license verification, agriculture/infrastructure alerts), then added tests specifically designed to catch a regression of that exact class."

**Q: How would this scale to 10x the users?**
> "Firestore itself scales horizontally without much intervention. The place that wouldn't hold up is search — right now it fetches whole collections and filters client-side, which is fine at today's data volume and wrong at 10x. I'd introduce a dedicated search index before that became a problem, which is exactly the kind of thing I've flagged in the documentation rather than waiting to discover in production."

**Q: What would you have done differently in hindsight?**
> "I'd have designed the sanitized-mirror pattern for public data *before* building the first public-facing page that read a private collection, rather than discovering the leak and retrofitting it across nine domains afterward. The fix itself is now the standard for every new public-facing feature, but it cost a dedicated security pass to get there instead of being the default from day one."
