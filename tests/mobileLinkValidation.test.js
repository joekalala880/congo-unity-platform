import { beforeAll, describe, expect, it } from "vitest";
import { resolveScannedValue } from "../src/mobile/qrScanner";
import { resolveDeepLinkPath } from "../src/mobile/deepLinks";

/**
 * V11.0 Phase 5/27/28/36 — plain unit tests (no emulator needed) for the
 * two "never blindly open an arbitrary URL" gates: QR scan results and
 * deep/universal links. Both must reject anything outside their fixed
 * allowlist, no matter how the malicious value is shaped.
 *
 * These modules call getAppOrigin(), which reads window.location.origin
 * on the (non-native, i.e. this Node test environment's) code path —
 * vitest.config.js runs tests in a plain Node environment with no DOM,
 * so `window` is stubbed here to the same origin every test asserts
 * against below.
 */
beforeAll(() => {
  globalThis.window = { location: { origin: "https://congo-unity-platform.example" } };
});

describe("resolveScannedValue — QR verification codes", () => {
  it("accepts a real citizen ID verification URL on our own origin", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/verify/CD-2026-000123"))
      .toBe("/verify/CD-2026-000123");
  });

  it("accepts a real police clearance verification URL", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/verify/police-clearance/CU-PC-ABC1234567"))
      .toBe("/verify/police-clearance/CU-PC-ABC1234567");
  });

  it("accepts a real driver's license verification URL", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/verify/license/DL-2026-000456"))
      .toBe("/verify/license/DL-2026-000456");
  });

  it("accepts a real business verification URL", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/verify/business/REG-2026-000789"))
      .toBe("/verify/business/REG-2026-000789");
  });

  it("accepts a real vehicle verification URL", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/verify/vehicle/AB1234CD"))
      .toBe("/verify/vehicle/AB1234CD");
  });

  it("accepts a bare verification path with no scheme", () => {
    expect(resolveScannedValue("/verify/CD-2026-000123")).toBe("/verify/CD-2026-000123");
  });

  it("rejects a URL on a different (attacker-controlled) origin", () => {
    expect(resolveScannedValue("https://evil.example.com/verify/CD-2026-000123")).toBeNull();
  });

  it("rejects a URL that isn't a verification path at all", () => {
    expect(resolveScannedValue("https://congo-unity-platform.example/admin")).toBeNull();
  });

  it("rejects a raw external URL with no verify path", () => {
    expect(resolveScannedValue("https://evil.example.com/free-money")).toBeNull();
  });

  it("rejects a javascript: pseudo-URL", () => {
    expect(resolveScannedValue("javascript:alert(1)")).toBeNull();
  });

  it("rejects an empty or non-string scan result", () => {
    expect(resolveScannedValue("")).toBeNull();
    expect(resolveScannedValue(null)).toBeNull();
    expect(resolveScannedValue(undefined)).toBeNull();
  });
});

describe("resolveDeepLinkPath — App Links / Universal Links", () => {
  it("accepts a known job detail link", () => {
    expect(resolveDeepLinkPath("https://congo-unity-platform.example/jobs/abc123")).toBe("/jobs/abc123");
  });

  it("accepts a known government application link", () => {
    expect(resolveDeepLinkPath("https://congo-unity-platform.example/government/applications/xyz789"))
      .toBe("/government/applications/xyz789");
  });

  it("accepts a bare allowlisted path (used by push notification relatedRoute)", () => {
    expect(resolveDeepLinkPath("/government/wallet")).toBe("/government/wallet");
  });

  it("rejects a path outside the allowlist", () => {
    expect(resolveDeepLinkPath("https://congo-unity-platform.example/admin/registry")).toBeNull();
  });

  it("rejects a path with an unexpected param shape (path traversal attempt)", () => {
    expect(resolveDeepLinkPath("https://congo-unity-platform.example/jobs/../../etc/passwd")).toBeNull();
  });

  it("rejects a malformed URL", () => {
    expect(resolveDeepLinkPath("not a url")).toBeNull();
  });
});
