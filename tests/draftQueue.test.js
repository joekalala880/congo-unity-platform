import { beforeEach, describe, expect, it } from "vitest";
import { createConflictError, enqueueDraft, getQueue, removeDraft, syncQueue } from "../src/mobile/draftQueue";

/**
 * V11.0 Phase 8/33/36 — plain unit tests (no emulator, no device) for
 * the offline draft/action queue: enqueue -> sync -> retry/conflict
 * semantics. vitest.config.js runs in plain Node (no DOM), so
 * localStorage is stubbed here with an in-memory Map — draftQueue.js's
 * non-native branch uses window.localStorage exactly like a real
 * browser would.
 */
function createMemoryStorage() {
  const store = new Map();
  return {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
}

beforeEach(() => {
  globalThis.localStorage = createMemoryStorage();
});

describe("draftQueue — enqueue/sync/retry", () => {
  it("enqueues a draft and syncs it successfully", async () => {
    const id = await enqueueDraft("testType", { hello: "world" });
    expect(id).toBeTruthy();

    const handler = async (payload) => {
      expect(payload).toEqual({ hello: "world" });
    };

    const result = await syncQueue({ testType: handler });
    expect(result.synced).toEqual([id]);
    expect(await getQueue()).toEqual([]);
  });

  it("keeps a failed draft queued and records the error for retry", async () => {
    const id = await enqueueDraft("testType", { hello: "world" });

    const failingHandler = async () => {
      throw new Error("Network unreachable");
    };
    const result = await syncQueue({ testType: failingHandler });

    expect(result.failed).toEqual([id]);
    const queue = await getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].status).toBe("failed");
    expect(queue[0].attempts).toBe(1);
    expect(queue[0].lastError).toBe("Network unreachable");
  });

  it("does not duplicate a draft that already succeeded — retrying a synced draft is a no-op", async () => {
    const id = await enqueueDraft("testType", { hello: "world" });
    let callCount = 0;
    const handler = async () => { callCount += 1; };

    await syncQueue({ testType: handler });
    // Second call: the draft is already gone from the queue, so a
    // second syncQueue() must not invoke the handler again.
    await syncQueue({ testType: handler });

    expect(callCount).toBe(1);
  });

  it("marks a draft as conflict (not failed/retried) when the handler reports one", async () => {
    const id = await enqueueDraft("testType", { hello: "world" }, "server-version-1");

    const conflictingHandler = async (payload, draft) => {
      if (draft.baseVersion !== "server-version-2") {
        throw createConflictError("Record changed on the server since this draft was created.");
      }
    };

    const result = await syncQueue({ testType: conflictingHandler });
    expect(result.conflicts).toEqual([id]);
    expect(result.failed).toEqual([]);

    const queue = await getQueue();
    expect(queue[0].status).toBe("conflict");
  });

  it("skips unknown draft types without erroring", async () => {
    await enqueueDraft("unregisteredType", {});
    const result = await syncQueue({ testType: async () => {} });
    expect(result.synced).toEqual([]);
    expect(result.failed).toEqual([]);
    // Still queued — no handler was registered for it, so nothing ran.
    expect(await getQueue()).toHaveLength(1);
  });

  it("removeDraft removes exactly the targeted draft, leaving others untouched", async () => {
    const id1 = await enqueueDraft("testType", { n: 1 });
    const id2 = await enqueueDraft("testType", { n: 2 });

    await removeDraft(id1);

    const queue = await getQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].id).toBe(id2);
  });
});
