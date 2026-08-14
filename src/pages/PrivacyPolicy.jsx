import { Link } from "react-router-dom";
import LegalReviewBanner from "../components/LegalReviewBanner";
import { usePageMeta } from "../seo/pageMeta";

function PrivacyPolicy() {
  usePageMeta({
    title: "Privacy Policy",
    description: "How Congo Unity collects, stores, and protects your information.",
    path: "/privacy",
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Privacy Policy</h1>
        <p>Last drafted: V12.0. This describes what Congo Unity actually does today.</p>
      </div>

      <LegalReviewBanner />

      <h2>What we collect</h2>
      <p>Congo Unity collects only what a feature you use needs:</p>
      <ul>
        <li><strong>Account information</strong> — name, email, phone, date of birth, province/village, and a profile photo if you add one.</li>
        <li><strong>Identity and government documents</strong> — if you use identity verification or apply for a government service, documents you upload (e.g. national ID, birth certificate) are stored using Cloudinary's authenticated (signed-access-only) storage, never as a publicly guessable file.</li>
        <li><strong>Sector records you create</strong> — health appointments, education/course registrations, business/farm listings, justice-related applications, and similar records, scoped to the sector you're using.</li>
        <li><strong>Messages and support tickets</strong> — content you send to other users or to support staff.</li>
        <li><strong>Location</strong> — only if you explicitly opt in on the Nearby Services or similar page; never collected automatically or in the background.</li>
        <li><strong>Mobile push notification token</strong> — only if you enable push notifications in the mobile app.</li>
        <li><strong>AI Assistant usage</strong> — when you use the Congo Unity AI Assistant, we log that a request happened (to detect abuse and errors) but never the content of your message or the assistant's reply.</li>
      </ul>

      <h2>What we don't do</h2>
      <ul>
        <li>We do not use tracking cookies or third-party advertising trackers. Your sign-in session is stored by Firebase Authentication in your browser's local storage, not a tracking cookie.</li>
        <li>We do not sell your information to anyone.</li>
        <li>We do not let the AI Assistant see or answer questions using any other user's private data — see the <Link to="/ai-disclosure">AI Disclosure</Link> page.</li>
      </ul>

      <h2>Who can see your information</h2>
      <p>
        Your account and sector records are visible to you, to platform administrators, and to
        the specific government ministry or registry staff whose domain the record belongs to
        (for example, a health record is visible to Health Ministry staff, not Justice Ministry
        staff). Public directories (businesses, schools, hospitals, legal aid, etc.) only ever
        show information you or an admin explicitly marked as public.
      </p>

      <h2>How long we keep it</h2>
      <p>
        Retention differs by record type — official government application records and audit
        logs are kept for accountability and are never silently deleted; personal preferences,
        drafts, and similar low-stakes data may be cleared after account deletion. See our{" "}
        <Link to="/help">Help Center</Link> for how to request account deletion or a copy of your
        data.
      </p>

      <h2>Security</h2>
      <p>
        Every read and write to your data is checked against server-side authorization rules —
        the app's own screens are never the only thing standing between your data and someone
        else. Identity documents are stored in a way that requires a valid, per-request signature
        to view, not just knowledge of a URL.
      </p>

      <h2>Questions or requests</h2>
      <p>
        Use the <Link to="/support/tickets">Support Tickets</Link> page to ask a privacy question,
        request your data, or request account deletion.
      </p>
    </section>
  );
}

export default PrivacyPolicy;
