import { doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "pushTokens";

// V11.0 Phase 6 — records a device's push token so a future send-side
// (not built this pass; no Cloud Functions exist yet to dispatch a real
// push) knows where to deliver notifications for a signed-in user.
// Doc ID is the token itself, matching the rules' "self-service,
// dedup-by-token" design.
export async function registerPushToken(uid, token, platform) {
  await setDoc(doc(db, COLLECTION, token), {
    userId: uid,
    token,
    platform,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function refreshPushToken(token, platform) {
  await updateDoc(doc(db, COLLECTION, token), { platform, updatedAt: serverTimestamp() });
}
