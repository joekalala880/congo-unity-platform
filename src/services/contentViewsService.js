import { doc, getDoc, increment, runTransaction } from "firebase/firestore";
import { db } from "../firebase";

function counterId(targetType, targetId) {
  return `${targetType}_${targetId}`;
}

// Best-effort view counter — same atomic-first-write-then-increment
// transaction shape as identityService.js's counters/citizenId, so two
// concurrent viewers can never race into a lost increment.
export async function recordView(targetType, targetId) {
  const ref = doc(db, "contentViewCounters", counterId(targetType, targetId));
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, { value: 1 });
      } else {
        tx.update(ref, { value: increment(1) });
      }
    });
  } catch (err) {
    console.error("Failed to record view:", err);
  }
}

export async function getViewCount(targetType, targetId) {
  const snap = await getDoc(doc(db, "contentViewCounters", counterId(targetType, targetId)));
  return snap.exists() ? snap.data().value || 0 : 0;
}
