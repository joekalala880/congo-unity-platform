import { useEffect } from "react";

const SITE_NAME = "Congo Unity";
const DEFAULT_DESCRIPTION =
  "Congo Unity is a digital platform connecting citizens of the Democratic Republic of the Congo to government services, jobs, health, education, business, justice, agriculture, and infrastructure information.";

// V12.0 Phase 17 — same "don't guess a real-world domain" rule already
// applied to VITE_APP_ORIGIN in src/mobile/platform.js. Canonical/OG URLs
// need an absolute origin; without a confirmed production domain, falling
// back to whatever origin actually served the page is the only honest
// option (it happens to be correct for a normal production deploy behind
// its real domain — this fallback only "loses" for the specific Capacitor
// WebView case, which src/mobile/platform.js already handles separately).
function getCanonicalOrigin() {
  const configured = import.meta.env.VITE_APP_ORIGIN;
  if (configured) return configured;
  if (typeof window !== "undefined") return window.location.origin;
  return "";
}

function setMetaByName(name, content) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setMetaByProperty(property, content) {
  let el = document.querySelector(`meta[property="${property}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("property", property);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function setCanonicalLink(href) {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

// Sets document.title, meta description, canonical URL, and Open Graph
// tags for the current page. Only meant for genuinely PUBLIC pages —
// nothing here should ever be called from an authenticated dashboard,
// admin, or ministry route (those are kept out of robots.txt/sitemap.xml
// instead; see public/robots.txt).
export function usePageMeta({ title, description, path, noindex }) {
  useEffect(() => {
    const fullTitle = title ? `${title} — ${SITE_NAME}` : SITE_NAME;
    const desc = description || DEFAULT_DESCRIPTION;
    const origin = getCanonicalOrigin();
    const url = origin ? `${origin}${path || ""}` : undefined;

    document.title = fullTitle;
    setMetaByName("description", desc);
    setMetaByName("robots", noindex ? "noindex, nofollow" : "index, follow");
    if (url) setCanonicalLink(url);

    setMetaByProperty("og:site_name", SITE_NAME);
    setMetaByProperty("og:title", fullTitle);
    setMetaByProperty("og:description", desc);
    setMetaByProperty("og:type", "website");
    if (url) setMetaByProperty("og:url", url);

    setMetaByName("twitter:card", "summary");
    setMetaByName("twitter:title", fullTitle);
    setMetaByName("twitter:description", desc);
  }, [title, description, path, noindex]);
}
