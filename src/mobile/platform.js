import { Capacitor } from "@capacitor/core";

// V11.0 Phase 0/1 — the one place that answers "are we running inside
// the native app shell or a normal browser". Every mobile-only code path
// in src/mobile/* branches on this instead of feature-sniffing, so web
// behavior is provably unchanged when this returns false.
export function isNativePlatform() {
  return Capacitor.isNativePlatform();
}

export function getPlatform() {
  return Capacitor.getPlatform(); // "ios" | "android" | "web"
}

// V11.0 Phase 0 audit finding: window.location.origin resolves to
// Capacitor's internal WebView origin (capacitor://localhost or
// https://localhost) on-device, not the real production domain — every
// call site that builds a citizen-facing URL (QR verification codes,
// share links) must use this instead. Falls back to window.location.origin
// on web, where it's already correct.
//
// This deliberately reads a build-time env var rather than a hardcoded
// domain: this repo's README still shows a placeholder Vercel URL
// ("your-app.vercel.app"), meaning the real production origin was never
// confirmed anywhere in the codebase. Guessing one would silently bake a
// broken URL into every QR code generated on a native device — worse
// than the bug this fixes. VITE_APP_ORIGIN must be set (e.g. in
// .env.production) before a native build ships; getAppOrigin() logs
// loudly and falls back to window.location.origin (still wrong, but at
// least visibly so in testing) if it isn't.
export function getAppOrigin() {
  if (!isNativePlatform()) return window.location.origin;

  const configured = import.meta.env.VITE_APP_ORIGIN;
  if (!configured) {
    console.error(
      "VITE_APP_ORIGIN is not set — QR/verification links generated on-device will be broken. " +
      "Set it to the real production domain before shipping a native build."
    );
    return window.location.origin;
  }
  return configured;
}
