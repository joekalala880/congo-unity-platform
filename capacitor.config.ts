import type { CapacitorConfig } from "@capacitor/cli";

// V11.0 Phase 1 — wraps the existing Vite/React web app (dist/) as the
// mobile app's UI, rather than rewriting screens in a native framework.
// appId is a placeholder reverse-domain identifier; it must be changed to
// whatever is actually registered in App Store Connect / Google Play
// Console before any real store submission (Phase 45/46, not done here).
const config: CapacitorConfig = {
  appId: "org.congounity.platform",
  appName: "Congo Unity",
  webDir: "dist",
  server: {
    // androidScheme "https" (Capacitor's default) matches the origin
    // Firebase Auth/Firestore already expect for cookies/CORS-adjacent
    // behavior, so it's kept explicit here rather than left implicit.
    androidScheme: "https",
  },
};

export default config;
