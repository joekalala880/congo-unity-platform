import { BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";
import { getAppOrigin, isNativePlatform } from "./platform";

// V11.0 Phase 5 — every verification URL pattern this app actually
// issues QR codes for (confirmed against src/App.jsx's real routes, not
// guessed): citizen ID, driver's license, police clearance, business
// registration, vehicle registration. A scanned code is matched against
// this fixed allowlist and converted to an internal route string — the
// scanner NEVER opens a scanned value as a raw URL/webview navigation,
// which is exactly the "do not blindly open arbitrary URLs" requirement.
// Anything that doesn't match one of these patterns is reported to the
// caller as unrecognized, full stop.
const VERIFY_PATTERNS = [
  { test: /^\/verify\/police-clearance\/([A-Za-z0-9-]+)$/, build: (m) => `/verify/police-clearance/${m[1]}` },
  { test: /^\/verify\/license\/([A-Za-z0-9-]+)$/, build: (m) => `/verify/license/${m[1]}` },
  { test: /^\/verify\/business\/([A-Za-z0-9-]+)$/, build: (m) => `/verify/business/${m[1]}` },
  { test: /^\/verify\/vehicle\/([A-Za-z0-9-]+)$/, build: (m) => `/verify/vehicle/${m[1]}` },
  // Must come after the more specific /verify/xxx/ patterns above, since
  // this one would otherwise also match their first path segment.
  { test: /^\/verify\/([A-Za-z0-9-]+)$/, build: (m) => `/verify/${m[1]}` },
];

// Exported separately from scan() so the same validation logic also
// covers Phase 27/28 deep links (a scanned code and a tapped universal
// link both end up validated by this one function).
export function resolveScannedValue(rawValue) {
  if (typeof rawValue !== "string" || !rawValue.trim()) return null;

  let path;
  try {
    // A full URL (what the QR actually encodes, e.g.
    // "https://congo-unity-platform.example/verify/CD-2026-000123") —
    // parse it and require it be OUR origin, not just any https URL.
    const url = new URL(rawValue);
    if (url.origin !== getAppOrigin() && !isLocalDevOrigin(url.origin)) return null;
    path = url.pathname;
  } catch {
    // Not a full URL — treat the raw value as a path (some verification
    // flows may encode just "/verify/xxx" rather than a full URL).
    if (!rawValue.startsWith("/")) return null;
    path = rawValue;
  }

  for (const pattern of VERIFY_PATTERNS) {
    const match = path.match(pattern.test);
    if (match) return pattern.build(match);
  }
  return null;
}

// V12.0 Phase 1 — only relevant to a local dev build (`npm run dev`
// serves from localhost/127.0.0.1); a production build must never accept
// these as "our origin". import.meta.env.DEV is Vite's own dev/prod
// distinction, not a manually-tracked flag.
function isLocalDevOrigin(origin) {
  if (!import.meta.env.DEV) return false;
  return /^https?:\/\/localhost(:\d+)?$/.test(origin) || /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin);
}

export async function isScannerAvailable() {
  if (!isNativePlatform()) return false;
  try {
    const { available } = await BarcodeScanner.isSupported();
    return available;
  } catch {
    return false;
  }
}

export async function requestScannerPermission() {
  const { camera } = await BarcodeScanner.requestPermissions();
  return camera === "granted" || camera === "limited";
}

// Single-shot scan (opens the native camera scan UI, resolves with one
// result or null if the user cancels) — simplest, safest integration for
// a "scan a document/QR" button rather than an embedded live-preview
// view, which needs more native lifecycle wiring than is verifiable
// without a real device build.
export async function scanOnce() {
  const granted = await requestScannerPermission();
  if (!granted) throw new Error("Camera permission was not granted.");

  const { barcodes } = await BarcodeScanner.scan();
  if (!barcodes || barcodes.length === 0) return null;

  return resolveScannedValue(barcodes[0].rawValue);
}
