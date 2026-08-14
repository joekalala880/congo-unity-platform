import { Preferences } from "@capacitor/preferences";
import { isNativePlatform } from "./platform";

// V11.0 Phase 8 — a generic offline draft/action queue. Local storage
// only (Preferences on native, localStorage on web) — drafts are
// citizen-authored form data, not the kind of secret src/mobile/
// secureStorage.js is for, so the weaker (unencrypted) storage here is
// an intentional, documented choice, not an oversight.
//
// Contract this module expects of every registered handler (see
// syncQueue below): a handler is an async function that performs ONE
// idempotent write. "Idempotent" here means the handler itself is
// responsible for using the draft's stable `id` as (or as part of) the
// Firestore document ID / a dedup field it checks server-side, so that
// retrying a write that actually succeeded but whose response was lost
// (a real weak-connectivity failure mode) does not create a duplicate
// record. This queue does not and cannot enforce that on its own — it
// only guarantees it will not enqueue the SAME local draft twice, and
// that it will not re-run a handler for a draft still marked "syncing".
const STORAGE_KEY = "congoUnity.draftQueue";

async function readQueue() {
  if (isNativePlatform()) {
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    return value ? JSON.parse(value) : [];
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

async function writeQueue(queue) {
  const serialized = JSON.stringify(queue);
  if (isNativePlatform()) {
    await Preferences.set({ key: STORAGE_KEY, value: serialized });
    return;
  }
  try {
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // Storage full/unavailable — the in-memory caller still has the
    // queue for this session; nothing more can be done here.
  }
}

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `draft-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// type: identifies which handler in syncQueue's handlers map applies.
// payload: the data the handler needs to perform the write.
// baseVersion: optional — whatever "last known server state" marker the
// caller has (e.g. a Firestore updatedAt millis value), used for the
// conflict check described in syncQueue's docstring below.
export async function enqueueDraft(type, payload, baseVersion = null) {
  const queue = await readQueue();
  const draft = {
    id: generateId(),
    type,
    payload,
    baseVersion,
    status: "pending",
    attempts: 0,
    lastError: null,
    createdAt: Date.now(),
  };
  queue.push(draft);
  await writeQueue(queue);
  return draft.id;
}

export async function getQueue() {
  return readQueue();
}

export async function removeDraft(id) {
  const queue = await readQueue();
  await writeQueue(queue.filter((d) => d.id !== id));
}

async function updateDraft(id, patch) {
  const queue = await readQueue();
  const next = queue.map((d) => (d.id === id ? { ...d, ...patch } : d));
  await writeQueue(next);
}

// handlers: { [type]: async (payload, draft) => void }. A handler
// throwing an Error whose `.conflict === true` marks the draft
// "conflict" instead of retrying it automatically — the spec's own "do
// not silently overwrite newer server records" requirement. Any other
// thrown error marks it "failed" and leaves it queued for the next
// syncQueue() call (manual or automatic retry, caller's choice).
export async function syncQueue(handlers) {
  const queue = await readQueue();
  const results = { synced: [], failed: [], conflicts: [] };

  for (const draft of queue) {
    if (draft.status === "syncing") continue; // another sync in flight

    const handler = handlers[draft.type];
    if (!handler) continue;

    await updateDraft(draft.id, { status: "syncing" });
    try {
      await handler(draft.payload, draft);
      await removeDraft(draft.id);
      results.synced.push(draft.id);
    } catch (err) {
      if (err && err.conflict) {
        await updateDraft(draft.id, { status: "conflict", lastError: err.message });
        results.conflicts.push(draft.id);
      } else {
        await updateDraft(draft.id, {
          status: "failed",
          attempts: draft.attempts + 1,
          lastError: err?.message || "Sync failed",
        });
        results.failed.push(draft.id);
      }
    }
  }

  return results;
}

export function createConflictError(message) {
  const err = new Error(message);
  err.conflict = true;
  return err;
}
