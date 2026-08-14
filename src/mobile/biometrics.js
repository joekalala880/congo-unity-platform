import { NativeBiometric } from "capacitor-native-biometric";
import { isNativePlatform } from "./platform";
import { secureGet, secureSet } from "./secureStorage";

const LOCK_ENABLED_KEY = "biometricLockEnabled";

// V11.0 Phase 24 — Face ID / Touch ID / Android biometric prompt used
// ONLY to gate re-entry into an already-authenticated app session on this
// device. This is explicitly NOT a replacement for Firebase Auth: it
// never issues, verifies, or stores a session token itself — it just
// asks "is this the same person who unlocked their phone", then lets the
// existing Firebase Auth session (already valid or not) continue as
// normal. A failed or skipped biometric check never grants access to
// anything a valid Firebase session wouldn't already allow, and a
// passed biometric check never grants access to anything an EXPIRED
// Firebase session wouldn't otherwise be denied for — backend
// authorization (Firestore rules) is completely unaware this exists.
export async function isBiometricAvailable() {
  if (!isNativePlatform()) return false;
  try {
    const result = await NativeBiometric.isAvailable();
    return Boolean(result.isAvailable);
  } catch {
    return false;
  }
}

export async function isBiometricLockEnabled() {
  return (await secureGet(LOCK_ENABLED_KEY)) === "true";
}

export async function setBiometricLockEnabled(enabled) {
  await secureSet(LOCK_ENABLED_KEY, enabled ? "true" : "false");
}

export async function verifyBiometric(reason = "Unlock Congo Unity") {
  if (!isNativePlatform()) return true;
  try {
    await NativeBiometric.verifyIdentity({
      reason,
      title: "Congo Unity",
      subtitle: "Verify it's you",
    });
    return true;
  } catch {
    return false;
  }
}
