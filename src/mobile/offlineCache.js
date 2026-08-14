import { Preferences } from "@capacitor/preferences";
import { isNativePlatform } from "./platform";

// V11.0 Phase 29 — a small read-through cache for PUBLIC directory data
// only (hospitals, emergency resources, legal aid, courts, schools —
// nothing tied to a signed-in user's private records). Native builds use
// Preferences (plain, unencrypted storage — fine here since none of this
// is sensitive); web falls back to localStorage. Every cache read reports
// how old the data is so callers can label it, per the spec's "do not
// claim cached information is current."
const PREFIX = "cu_offline_cache::";

async function rawGet(key) {
  if (isNativePlatform()) {
    const { value } = await Preferences.get({ key: PREFIX + key });
    return value;
  }
  return window.localStorage.getItem(PREFIX + key);
}

async function rawSet(key, value) {
  if (isNativePlatform()) {
    await Preferences.set({ key: PREFIX + key, value });
  } else {
    window.localStorage.setItem(PREFIX + key, value);
  }
}

export async function getCachedDirectory(key) {
  const raw = await rawGet(key);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.items) || typeof parsed.cachedAt !== "number") return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function setCachedDirectory(key, items) {
  await rawSet(key, JSON.stringify({ items, cachedAt: Date.now() }));
}

// Fetches fresh data and refreshes the cache on success. On failure (most
// commonly: offline), falls back to whatever was last cached and marks it
// as such rather than surfacing an error the user can't act on.
export async function loadDirectoryWithFallback(key, fetchFn) {
  try {
    const items = await fetchFn();
    await setCachedDirectory(key, items);
    return { items, isCached: false, cachedAt: null };
  } catch (err) {
    const cached = await getCachedDirectory(key);
    if (cached) {
      return { items: cached.items, isCached: true, cachedAt: cached.cachedAt };
    }
    throw err;
  }
}
