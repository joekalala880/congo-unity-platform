import { Link } from "react-router-dom";
import { usePageMeta } from "../seo/pageMeta";

// V12.0 Phase 1 — this app had no catch-all route: any mistyped or stale
// URL (including a few broken relatedRoute/Link targets found in this
// pass) rendered a blank page inside <Routes>. noindex so this never
// shows up in search results for an unmatched URL.
function NotFound() {
  usePageMeta({ title: "Page Not Found", noindex: true });

  return (
    <section className="register-section" style={{ textAlign: "center", paddingTop: "10vh" }}>
      <h1>Page not found</h1>
      <p>The page you're looking for doesn't exist or may have moved.</p>
      <p><Link to="/">Return to the homepage</Link></p>
    </section>
  );
}

export default NotFound;
