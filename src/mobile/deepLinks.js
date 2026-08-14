import { App } from "@capacitor/app";
import { resolveScannedValue } from "./qrScanner";

// V11.0 Phase 27/28 — Android App Links / iOS Universal Links handler.
// Every pattern below matches a route that actually exists in
// src/App.jsx (confirmed during the Phase 0 audit), with strict
// alphanumeric/hyphen param shapes — nothing here forwards an arbitrary
// path straight from an external Intent/NSUserActivity into the router.
// An unrecognized deep link is dropped (falls through to whatever the
// app is already showing) rather than guessed at.
const DEEP_LINK_PATTERNS = [
  /^\/jobs\/[A-Za-z0-9-]+$/,
  /^\/jobs$/,
  /^\/scholarships\/[A-Za-z0-9-]+$/,
  /^\/scholarships$/,
  /^\/government\/services(\/[a-z-]+)?$/,
  /^\/government\/applications\/[A-Za-z0-9-]+$/,
  /^\/government\/wallet$/,
  /^\/announcements$/,
  /^\/crisis(\/[a-z-]+)?$/,
  /^\/agriculture\/alerts$/,
  /^\/businesses\/[A-Za-z0-9-]+$/,
  /^\/businesses$/,
  /^\/infrastructure(\/projects)?$/,
  /^\/health\/facilities\/[A-Za-z0-9-]+$/,
  /^\/verify\/[A-Za-z0-9/-]+$/,
  /^\/profile\/[^/]+$/,
];

function matchesAllowlist(path) {
  return DEEP_LINK_PATTERNS.some((pattern) => pattern.test(path)) ? path : null;
}

// Accepts either a full URL (App Links/Universal Links hand this app a
// real https:// URL) or a bare path (a notification's relatedRoute field
// is already just "/jobs/abc123", not a full URL) — same allowlist
// either way.
export function resolveDeepLinkPath(urlOrPath) {
  if (urlOrPath.startsWith("/")) return matchesAllowlist(urlOrPath);
  try {
    return matchesAllowlist(new URL(urlOrPath).pathname);
  } catch {
    return null;
  }
}

// navigate: react-router's navigate function, passed in by the app shell
// so this module has no direct dependency on a specific router instance.
export function initDeepLinks(navigate) {
  App.addListener("appUrlOpen", (event) => {
    const path = resolveDeepLinkPath(event.url);
    if (path) navigate(path);
  });
}

// Re-exported for callers that already have a resolveScannedValue
// import and want one shared "is this a safe internal path" check
// covering both verification codes and general navigation links.
export { resolveScannedValue };
