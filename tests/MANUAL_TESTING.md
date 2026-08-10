# Driver's License Services — manual test checklist

`tests/driverLicense.test.js` covers everything that's actually a
Firestore-rules or query-logic question (create draft, submit, stranger
denied, non-admin review denied, admin approve/reject, request-more-info,
renewal, replacement, duplicate license prevention, audit logs,
notifications) against the Firebase Emulator.

Two items from the original test list aren't things a rules/query test can
meaningfully check — they need an actual browser. Do these by hand:

## Direct reload

1. Start a Driver's License application, save it as a draft, and note the
   URL of the application detail page (`/government/applications/:id`).
2. Hard-reload that URL directly (not by clicking through from another
   page) — confirm the application loads correctly and isn't blank/broken.
3. Do the same for the form itself (`/government/services/driver-license`)
   while a draft or `more_information_required` application exists — reload
   and confirm it resumes the existing draft rather than starting fresh or
   erroring.
4. Do the same for `/admin/service-applications/:id` as an admin, and for
   `/verify/license/:licenseNumber` as a signed-out visitor.

## Mobile layout

1. Open the same four pages (citizen form, citizen detail, admin detail,
   public verify) in a narrow viewport (device toolbar in your browser's
   dev tools, ~375px wide is a good baseline).
2. Confirm the step wizard, document upload rows, admin action buttons, and
   the verify-page card all remain usable — no horizontal scrolling, no
   overlapping text, buttons stay tappable.
3. `DriverLicenseApplication.jsx` reuses `BirthCertificateApplication.css`'s
   `.bcapp-form-grid` (already a responsive `auto-fit` grid) and the new
   `.bcapp-checkbox-label` rule added alongside it — worth a specific look
   at the two declaration checkboxes on a narrow screen, since that's the
   only genuinely new layout in this module.

## Phase 1 hardening — additional manual checks

These are behaviors the emulator rules-test suite either can't exercise
(actual UI timing/race conditions) or only partially covers (the service-
layer idempotency guard's query logic is tested, but not a real double-
click through the browser):

1. **Approval idempotency.** On an admin's application detail page for a
   submitted driver's license application, click **Approve** and — as fast
   as possible before the page updates — try clicking it again (or simulate
   a retry by re-submitting the same request via dev tools). Confirm only
   ONE `driverLicenses` document exists for that application afterward
   (check the Admin Driver's Licenses list, or the Firestore console).
2. **Renewal/replacement/upgrade supersession.** Approve a renewal against
   an existing active license. Confirm: the OLD license's status flips to
   `replaced` with a `supersededBy` pointing at the new license number, the
   old license no longer shows Renew/Replace/Upgrade actions on the
   Identity Dashboard, and its public `/verify/license/:oldNumber` page now
   shows `replaced` rather than `active`.
3. **Suspend/revoke flow.** From Admin → Driver's Licenses → a license
   detail page, click Suspend (then separately, on another license, Revoke)
   — confirm a reason is required (cancelling the prompt or leaving it
   blank should show an error, not silently proceed), the audit trail
   updates, the public verification page reflects the new status, and the
   citizen receives a notification.
4. **Expiring-soon reminder.** Temporarily set a test license's
   `expirationDate` to within 60 days (via the Firestore console, since
   there's no UI for backdating) and reload the Identity Dashboard as that
   citizen — confirm the "Expiring Soon" badge appears and a "License
   Expiration Reminder" notification is created (and not duplicated on a
   second reload within the same session).

## Phase 2 — Government Services Dashboard 2.0 (manual checks)

Card-status selection, the wallet's per-document display, and multi-
application dashboard behavior are pure client logic (no security-rules
surface — see governmentServicesDashboard.test.js's header comment), so
they're covered here instead of in the emulator suite:

1. **Card states.** For each service (Birth Certificate, Passport, Driver's
   License) on `/government/dashboard`, walk through: no application yet
   ("Not Started" → Apply), a saved draft ("Draft" → Continue Draft), a
   submitted/under-review application ("Submitted"/"Under Review" → Track
   Status), a more-info request ("More Information Required" → Respond),
   an approved application ("Approved" → View Approved, or "View in
   Identity Dashboard" for driver's license), and a rejected application
   ("Rejected" → View Details). Confirm the badge and button always match.
2. **Multiple applications per service.** Submit a driver's license
   application, then start a renewal (or let one be rejected and start a
   new one) so the citizen has two `driver_license` applications. Confirm
   the dashboard card reflects the MOST RECENTLY UPDATED one, not an older
   one — `getPrimaryApplicationByService()` in serviceApplicationsService.js
   relies on `listMyApplications()`'s newest-first sort for this.
3. **My Applications filters.** On `/government/applications` with several
   applications across services/statuses, confirm the type and status
   filters (and their "all" defaults) narrow the list correctly and the
   "No applications match your filters" empty state appears when
   appropriate.
4. **Wallet visibility.** With no approved documents at all, confirm each
   wallet card shows its "Apply" empty state. Approve one of each service
   type (including a driver's license) and confirm each card switches to
   its populated state with the correct badge, masked number where
   applicable, and QR code only where one is actually shown elsewhere
   (Citizen ID, active driver's license) — never for birth certificate/
   passport, which have no public verification page.
5. **Passport expiration awareness.** Approve a passport, then (via the
   Firestore console, since there's no UI for backdating) set its
   `issuedExpirationDate` to within 60 days — confirm the wallet's Passport
   card badge flips to "Expiring Soon".
6. **Admin overview.** On `/admin/government-services`, confirm the totals
   match what's on `/admin/service-applications` and `/admin/driver-
   licenses`, the pending review queue only shows submitted/under_review/
   more_information_required applications (oldest-waiting first), and every
   row links to the correct existing detail page.

## Phase 3 — Wallet supersession, history, admin lookup (manual checks)

1. **Passport renewal end-to-end.** Approve a passport application, then
   from the Document Wallet click Renew — confirm the new application form
   opens with Application Mode already set to "Renewal" and the issue/
   expiration dates prefilled from the platform's own records. Submit and
   approve it. Confirm: the OLD application's status stays "Approved" but
   the Wallet no longer shows it as current (the NEW one takes over), the
   old application's audit history shows a "Superseded by a renewal" entry,
   and `/government/applications` still lists both (old one marked
   superseded in its meta line).
2. **Cross-citizen renewal attempt.** Confirm there's no way to reach a
   renewal flow referencing another citizen's passport — the only path to
   set `previousApplicationId` is the Wallet's own Renew link, which is
   scoped to the signed-in citizen's own approved passport.
3. **Document History.** After a few lifecycle events exist (submit,
   approve, renew, and — for a driver's license — suspend/reactivate),
   confirm the Wallet's Document History section shows all of them in one
   newest-first timeline with the right label per event.
4. **Admin document lookup.** From `/admin/document-lookup`, search by
   partial name, by email, and by Citizen ID — confirm each finds the right
   citizen, and that selecting one shows the same approved-documents
   picture the citizen sees in their own Wallet, with working links into
   the existing admin application/license detail pages. Confirm no
   suspend/revoke/approve controls exist on this page itself.
5. **Notification hardening regression.** Confirm existing features that
   legitimately notify someone else — new message, new follower, RSVP
   confirmation, event update/cancellation — still work after this phase's
   `to`-pinning fix (that fix only applies to the reminder/receipt types
   added in Phases 1–3).
6. **Desktop/tablet/mobile.** Check the Document Wallet, Government
   Services Dashboard, and Admin Document Lookup at ~375px, ~768px, and
   desktop widths — card grids should reflow to one column on narrow
   screens, the history timeline shouldn't overflow horizontally, and the
   admin lookup's search-result rows should stay tappable.

## National Citizen Portal — Dashboard.jsx additions (manual checks)

1. **New stat cards.** On `/dashboard`, confirm the Document Wallet card's
   count matches what's actually in `/government/wallet` (active driver's
   license + approved, non-superseded birth certificate/passport — not
   double-counted), and the Appointments card matches `/appointments`.
2. **Your Activity.** With a mix of identity-document, government-
   application, and driver's-license events on one test account, confirm
   the merged timeline is newest-first and each event has a sensible label
   (check a `superseded`/`issued`/`suspended` event specifically, since
   those are newer types this session added).
3. **Empty states.** On a brand-new account with no documents, applications,
   or appointments, confirm every new card/section shows its empty state
   cleanly rather than an error or blank space.
4. **Responsive.** `/dashboard`, `/appointments` at ~375px/~768px/desktop —
   confirm the stat grid reflows (2 columns at 700px, 1 at 420px, matching
   the existing breakpoints) and the appointments list stays readable.

## Embassy & Government Portal (manual checks)

Role-boundary logic (officer vs supervisor vs admin on serviceApplications/
driverLicenses/appointments/governmentAnnouncements, self-approval
prevention, notifications' widened create rule) is covered by
`tests/embassyPortal.test.js` against the emulator. The items below are
UI-only behaviors a rules test can't exercise.

1. **Role assignment.** As an admin, open `/admin/users`, click a non-admin,
   non-self citizen's "View", and confirm the new "Government Role" select
   appears in the modal. Set it to Embassy Officer, save, confirm the
   success message, close and reopen the modal — confirm it now shows
   "Embassy Officer" selected (not reset to Citizen). Repeat for Embassy
   Supervisor, then set it back to Citizen. Confirm your OWN row shows "You
   can't change your own government role" instead of a select, and that an
   existing full Admin's row shows "role changes here don't apply" instead
   of a select.
2. **Embassy Portal navigation.** Sign in as an account with `role:
   "embassy_officer"` (set via the step above) — confirm the navbar shows
   an "Embassy Portal" link (not "Admin"), and it goes to `/embassy`.
   Confirm `/admin` itself still redirects a non-admin embassy officer to
   `/login` (AdminDashboard stays isAdmin()-only; `/embassy` is the
   officer/supervisor landing page instead).
3. **Officer vs supervisor UI gating.** As an embassy officer, open
   `/admin/service-applications/:id` for a submitted application — confirm
   "Mark Under Review" and "Request More Info" are visible but "Approve"
   and "Reject" are NOT. As an embassy supervisor or admin, confirm all
   four are visible. Same check on `/admin/driver-licenses/:licenseNumber`:
   officer sees a "requires a supervisor" message instead of
   Suspend/Revoke/Reactivate buttons; supervisor/admin see the buttons.
4. **Appointment Management.** From `/admin/appointments` (or the Embassy
   Portal hub), search for a citizen, schedule an appointment with a
   date/time, location, and optional related service — confirm it appears
   in "All Appointments" and the citizen sees it on their own
   `/appointments` page along with an "Appointment Scheduled" notification.
   Reschedule it (confirm the citizen gets an "Appointment Rescheduled"
   notification), then mark it Completed and separately (on a second
   appointment) Cancelled — confirm the citizen is notified on cancellation
   but not on every status change. Confirm only an admin sees a Delete
   button on any appointment row (officer/supervisor do not).
5. **Government Announcements.** As a supervisor or admin, publish an
   announcement from `/admin/announcements` with "Pin to top" checked —
   confirm it appears first on the public `/announcements` page (reachable
   signed out) ahead of older, unpinned announcements. As an officer,
   confirm the publish form is replaced by a "requires a supervisor"
   message but the published list is still visible with no Edit/Delete
   buttons.
6. **Embassy Dashboard stats.** On `/embassy`, confirm "Pending Review
   Queue" matches the count on `/admin/service-applications` (submitted +
   under_review + more_information_required) and "Upcoming Appointments"
   matches scheduled appointments with a future date on
   `/admin/appointments`.
7. **Responsive.** `/admin/appointments`, `/admin/announcements`, and
   `/embassy` at ~375px/~768px/desktop — confirm the schedule/publish forms
   stack cleanly and the row action buttons wrap instead of overflowing.

## National Digital Government Platform — Ministry Portal (manual checks)

Role-boundary logic (ministry_admin vs ministry_staff, self-escalation
prevention, ministry-scoped serviceApplications read, the congoleseProfiles
read-widening regression test) is covered by `tests/ministryPortal.test.js`
against the emulator. The items below are UI-only behaviors.

1. **Seed the 7 ministries.** As a Super Admin, open `/admin/ministries`
   and use the 7 quick-fill buttons to create Interior, Justice, Foreign
   Affairs, Health, Education, Transport, and Commerce. Confirm each
   appears in the Ministries list with the right "Services" line (Justice:
   Birth Certificate; Foreign Affairs: Passport; Transport: Driver's
   License; the other four: "none configured").
2. **Assign a Ministry Administrator.** Still as Super Admin, choose
   "Justice" in the Assign a Ministry Administrator panel, search for a
   citizen, and assign them as Administrator. Confirm they show up in
   "Ministry Activity" as a `staff_assigned` event.
3. **Ministry Portal navigation.** Sign in as that citizen — confirm the
   navbar shows a "Ministry Portal" link to `/ministry`, and it lands on
   the Ministry of Justice's own dashboard (not a picker). Confirm "Pending
   Requests" shows any submitted/under_review/more_information_required
   birth certificate applications, with no clickable link into the
   application detail page (deliberately read-only — see the rules
   comment on serviceApplications' ministry-scoped read branch).
4. **Ministry Staff Management.** As that same ministry_admin, search for
   a second citizen and "Add as Staff" — confirm they appear under
   "Staff" with the "Ministry Staff" badge, and that a NON-admin
   ministry_staff account (sign in as them) sees the Staff/Search sections
   but no Add/Remove buttons (isMinistryAdmin()-gated client-side, matching
   the rules). Remove the staff member and confirm they disappear from the
   list and the navbar's "Ministry Portal" link stops appearing for them.
5. **Cross-ministry isolation.** As the Justice ministry_admin, confirm
   Foreign Affairs' and Transport's pending requests never appear on
   `/ministry` (only Justice's birth_certificate queue does), and that
   there's no way to search into or manage another ministry's staff from
   this page.
6. **Citizen Search reuses the same widened read.** From `/ministry`,
   search for a citizen whose profile visibility is "private" (set via
   Settings on a test account) — confirm they still appear in results
   (ministry staff can see any citizen, same as the Embassy Portal's
   Citizen Lookup).
7. **Responsive.** `/ministry` and `/admin/ministries` at
   ~375px/~768px/desktop — confirm the create-ministry checkboxes and
   staff/search rows stay usable without horizontal scrolling.

## Running the automated suite

```bash
npm install
npm run emulators        # separate terminal, leave running
npm test                 # runs tests/driverLicense.test.js against it
```
