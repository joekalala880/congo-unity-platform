import { Link } from "react-router-dom";
import { usePageMeta } from "../seo/pageMeta";

function About() {
  usePageMeta({
    title: "About",
    description: "What Congo Unity is, who it serves, and the services it connects citizens to.",
    path: "/about",
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>About Congo Unity</h1>
        <p>A single platform connecting citizens of the Democratic Republic of the Congo — at home and in the diaspora — to the services that matter.</p>
      </div>

      <h2>What Congo Unity is</h2>
      <p>
        Congo Unity brings government services, jobs, health, education, business, justice,
        agriculture, and infrastructure information into one platform. Instead of navigating a
        different office, website, or process for each need, citizens can find, request, and track
        services from a single account — and anyone, with or without an account, can browse public
        information: businesses, job openings, schools, hospitals, legal aid, court information,
        infrastructure projects, and public safety resources.
      </p>

      <h2>Who it serves</h2>
      <p>
        Congolese citizens living in the DRC, Congolese in the diaspora who still need to interact
        with government services and stay connected to home, government ministries and registries
        that use the platform to deliver services, and businesses, farmers, schools, and
        organizations who list public information for citizens to find.
      </p>

      <h2>What's available without an account</h2>
      <ul>
        <li><Link to="/government/services">Government Services</Link> — what's available and how to apply.</li>
        <li><Link to="/jobs">Jobs</Link> and <Link to="/businesses">Business Directory</Link>.</li>
        <li><Link to="/education">Education</Link> and <Link to="/health">Health</Link> resources.</li>
        <li><Link to="/agriculture">Agriculture</Link> and <Link to="/infrastructure">Infrastructure</Link> information.</li>
        <li><Link to="/legal-aid">Legal Aid</Link> and <Link to="/court-directory">Court Directory</Link>.</li>
        <li><Link to="/crisis/resources">Emergency Resources</Link> and <Link to="/crisis">Crisis Center</Link>.</li>
      </ul>

      <h2>What requires an account</h2>
      <p>
        Applying for a government service, tracking an application, holding a digital document
        wallet, messaging, and anything tied to your own identity or a private record requires
        signing in — your account and your data are only ever visible to you and the specific
        government staff whose job it is to review your request. See our{" "}
        <Link to="/privacy">Privacy Policy</Link> for details.
      </p>

      <p>
        <Link to="/register">Create an account</Link> or <Link to="/login">sign in</Link> to get started.
      </p>
    </section>
  );
}

export default About;
