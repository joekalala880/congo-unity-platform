import { Link } from "react-router-dom";
import LegalReviewBanner from "../components/LegalReviewBanner";
import { usePageMeta } from "../seo/pageMeta";

function TermsOfUse() {
  usePageMeta({
    title: "Terms of Use",
    description: "The rules for using Congo Unity.",
    path: "/terms",
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Terms of Use</h1>
        <p>Last drafted: V12.0.</p>
      </div>

      <LegalReviewBanner />

      <h2>What Congo Unity is</h2>
      <p>
        Congo Unity is a platform connecting citizens of the Democratic Republic of the Congo to
        government services, jobs, health, education, business, justice, agriculture, and
        infrastructure information. Some information (a police clearance certificate's public
        verification, for example) is provided by government ministries and registries through
        this platform; Congo Unity itself does not decide the outcome of a government
        application — the relevant ministry does.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You must provide accurate information when you register.</li>
        <li>You're responsible for keeping your password secure and for activity on your account.</li>
        <li>Accounts may be suspended for abuse, fraud, or submitting false information on an official application.</li>
      </ul>

      <h2>Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Submit false information on a government service application.</li>
        <li>Impersonate another person or organization.</li>
        <li>Attempt to access another user's private data or bypass the platform's security controls.</li>
        <li>Use the messaging, marketplace, or job-posting features to spam, harass, or defraud other users.</li>
        <li>Attempt to manipulate the Congo Unity AI Assistant into revealing another user's data or performing an action it isn't allowed to perform (see <Link to="/ai-disclosure">AI Disclosure</Link>).</li>
      </ul>

      <h2>Content you submit</h2>
      <p>
        You keep ownership of content you submit (business listings, marketplace posts, reviews,
        crisis reports, etc.). By submitting it, you allow Congo Unity to display it to the
        audience the relevant feature intends (e.g. a public business listing is shown publicly;
        a private government application is shown only to you and the reviewing ministry).
      </p>

      <h2>No guarantee of government outcomes</h2>
      <p>
        Submitting an application through Congo Unity does not guarantee approval. Processing
        times, fees, and requirements are set by the relevant government ministry, not by this
        platform.
      </p>

      <h2>Changes</h2>
      <p>These terms may be updated as the platform changes. Continuing to use Congo Unity after an update means you accept the current terms.</p>
    </section>
  );
}

export default TermsOfUse;
