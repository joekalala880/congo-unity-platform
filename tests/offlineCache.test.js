import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: () => false, getPlatform: () => "web" } }));

function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
}

beforeEach(() => {
  globalThis.window = { localStorage: createMemoryStorage() };
  globalThis.localStorage = globalThis.window.localStorage;
});

describe("offlineCache — loadDirectoryWithFallback", () => {
  it("fetches fresh data and caches it on success", async () => {
    const { loadDirectoryWithFallback } = await import("../src/mobile/offlineCache");
    const fetchFn = vi.fn().mockResolvedValue([{ id: "a" }]);

    const result = await loadDirectoryWithFallback("testDir", fetchFn);

    expect(result.items).toEqual([{ id: "a" }]);
    expect(result.isCached).toBe(false);
  });

  it("falls back to the last cached data when the fetch fails", async () => {
    const { loadDirectoryWithFallback } = await import("../src/mobile/offlineCache");

    await loadDirectoryWithFallback("testDir2", vi.fn().mockResolvedValue([{ id: "b" }]));
    const result = await loadDirectoryWithFallback("testDir2", vi.fn().mockRejectedValue(new Error("offline")));

    expect(result.items).toEqual([{ id: "b" }]);
    expect(result.isCached).toBe(true);
    expect(typeof result.cachedAt).toBe("number");
  });

  it("rethrows the original error when there is no cache to fall back to", async () => {
    const { loadDirectoryWithFallback } = await import("../src/mobile/offlineCache");

    await expect(
      loadDirectoryWithFallback("testDirNoCache", vi.fn().mockRejectedValue(new Error("network down")))
    ).rejects.toThrow("network down");
  });
});
