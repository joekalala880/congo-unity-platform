import { Link } from "react-router-dom";
import { usePageMeta } from "../seo/pageMeta";

// V12.0 Phase 31 — real content per the spec's category list, replacing
// the previous four-static-card placeholder. Each topic links to the
// actual page that already handles it (this app has ~150+ working
// pages — the Help Center's job is pointing to them, not duplicating
// them) rather than re-explaining features in prose that would drift out
// of sync with the real UI.
const TOPICS = [
  {
    title: "Accounts",
    items: [
      { label: "Register / Login", to: "/register" },
      { label: "Forgot password", to: "/forgot-password" },
      { label: "Edit your profile", to: "/edit-profile" },
      { label: "Account security & sign-out", to: "/settings" },
    ],
  },
  {
    title: "Government Services",
    items: [
      { label: "Request a government service", to: "/government/services" },
      { label: "Track your applications", to: "/government/applications" },
    ],
  },
  {
    title: "Digital Wallet / Documents",
    items: [
      { label: "Your documents & wallet", to: "/identity" },
      { label: "Upload an identity document", to: "/uploadid" },
    ],
  },
  {
    title: "Health",
    items: [
      { label: "Health Platform", to: "/health" },
      { label: "Find a hospital", to: "/health/facilities" },
    ],
  },
  {
    title: "Education",
    items: [
      { label: "Education Platform", to: "/education" },
      { label: "Find a school", to: "/education/schools" },
    ],
  },
  {
    title: "Jobs & Business",
    items: [
      { label: "Browse jobs", to: "/jobs" },
      { label: "Business Directory", to: "/businesses" },
    ],
  },
  {
    title: "Mobile & Offline",
    items: [
      { label: "Scan a QR code", to: "/scan" },
      { label: "Nearby services (works with limited data)", to: "/nearby" },
      { label: "Emergency Mode (low-data)", to: "/emergency" },
    ],
  },
  {
    title: "Privacy & Security",
    items: [
      { label: "Account security", to: "/settings" },
      { label: "Privacy Policy", to: "/privacy" },
      { label: "Terms of Use", to: "/terms" },
      { label: "AI Disclosure", to: "/ai-disclosure" },
      { label: "Report a security concern", to: "/support/tickets" },
    ],
  },
];

function HelpSupport() {
  usePageMeta({
    title: "Help & Support",
    description: "Find answers, contact support, and report problems on Congo Unity.",
    path: "/help",
  });

  return (
    <div className="help-page">
      <section className="help-hero">
        <div className="help-overlay">
          <h1>Help & Support</h1>
          <h3>We are here to help the community.</h3>

          <p>
            Find answers, contact support, report problems, and learn how to use
            Congo Unity Platform.
          </p>
        </div>
      </section>

      <section className="help-section">
        <h2>Browse by Topic</h2>

        <div className="cards">
          {TOPICS.map((topic) => (
            <div className="card" key={topic.title}>
              <h3>{topic.title}</h3>
              <ul>
                {topic.items.map((item) => (
                  <li key={item.to}><Link to={item.to}>{item.label}</Link></li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section className="help-section">
        <h2>Still need help?</h2>
        <div className="cards">
          <div className="card">
            <h3>Contact Support</h3>
            <p>
              Report a problem, ask for help with your account, or share feedback —
              a support team member will respond.
            </p>
            <Link to="/support/tickets"><button type="button">Open a Support Ticket</button></Link>
          </div>
        </div>
      </section>
    </div>
  );
}

export default HelpSupport;
