import { SecureStoragePlugin } from "capacitor-secure-storage-plugin";
import { isNativePlatform } from "./platform";

// V11.0 Phase 25 — the ONE place anything sensitive gets persisted
// on-device. Backed by iOS Keychain / Android Keystore-encrypted
// SharedPreferences on native. On web there is no equivalent browser
// API, so this falls back to sessionStorage (cleared when the tab
// closes, unlike localStorage) — still not encrypted-at-rest, which is
// why every caller of this module is expected to only ever store
// short-lived, low-sensitivity values (a biometric-lock flag, a cached
// device push token) and NEVER raw credentials or document contents.
// Passwords are never stored here or anywhere else in this app — Firebase
// Auth already owns credential storage and this module never touches it.
const webFallbackPrefix = "congoUnity.secure.";

export async function secureSet(key, value) {
  if (isNativePlatform()) {
    await SecureStoragePlugin.set({ key, value });
    return;
  }
  try {
    sessionStorage.setItem(webFallbackPrefix + key, value);
  } catch {
    // Storage unavailable — caller treats a failed read as "not set".
  }
}

export async function secureGet(key) {
  if (isNativePlatform()) {
    try {
      const result = await SecureStoragePlugin.get({ key });
      return result.value;
    } catch {
      return null;
    }
  }
  try {
    return sessionStorage.getItem(webFallbackPrefix + key);
  } catch {
    return null;
  }
}

export async function secureRemove(key) {
  if (isNativePlatform()) {
    try {
      await SecureStoragePlugin.remove({ key });
    } catch {
      // Nothing to remove — fine.
    }
    return;
  }
  try {
    sessionStorage.removeItem(webFallbackPrefix + key);
  } catch {
    // Nothing to remove — fine.
  }
}
