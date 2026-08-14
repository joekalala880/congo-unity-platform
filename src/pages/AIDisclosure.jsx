import { Link } from "react-router-dom";
import LegalReviewBanner from "../components/LegalReviewBanner";
import { usePageMeta } from "../seo/pageMeta";

function AIDisclosure() {
  usePageMeta({
    title: "AI Disclosure",
    description: "How the Congo Unity AI Assistant works, and its limits.",
    path: "/ai-disclosure",
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>AI Disclosure</h1>
        <p>How the Congo Unity AI Assistant works, and what it can't do.</p>
      </div>

      <LegalReviewBanner />

      <h2>You're talking to an AI</h2>
      <p>
        The Congo Unity Assistant is an AI language model, not a government official or a human
        support agent. Its replies are generated text, not an authoritative statement from any
        ministry.
      </p>

      <h2>What it can see</h2>
      <p>
        When you ask it something, it can see a short summary of your OWN account only — your
        profile status, how many applications you have and their status, unread notification
        count, and similar. It cannot see any other user's data, and there is no way to make it
        do so by asking — that boundary is enforced by the server, not by the AI choosing to
        follow an instruction.
      </p>

      <h2>What it cannot do</h2>
      <ul>
        <li>It cannot submit, approve, reject, or cancel anything on your behalf. It can only suggest a page to visit — a fixed, pre-approved list of pages, never a made-up one.</li>
        <li>It does not have access to official government fee schedules, processing times, or legal requirements, and is explicitly instructed not to state them as verified fact. If it mentions a fee or deadline, treat that as general information to double-check on the relevant service page, not an official answer.</li>
        <li>It cannot change your account, your role, or anyone's permissions.</li>
      </ul>

      <h2>What we log</h2>
      <p>
        We record that a request happened (so we can detect abuse and fix errors) but never the
        text of what you asked or what it replied.
      </p>

      <h2>Mistakes happen</h2>
      <p>
        Like any AI system, it can be wrong or misunderstand a question. For anything that
        matters — a government application, a legal question, a health decision — always verify
        with the relevant official page or office, and use{" "}
        <Link to="/support/tickets">Support Tickets</Link> if something it told you seems incorrect.
      </p>
    </section>
  );
}

export default AIDisclosure;
