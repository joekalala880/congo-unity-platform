import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "startupStaff";

// Deterministic doc ID ({startupId}_{staffUserId}) — same dedupe pattern
// as businessStaff. Unlike businessStaff (roster only, no delegated
// permissions), an active startupStaff entry DOES grant edit rights on
// the startup's content (see isActiveStartupStaff() in firestore.rules) —
// never verification rights, which stay Commerce/admin-only.
function staffEntryIdFor(startupId, staffUserId) {
  return `${startupId}_${staffUserId}`;
}

export async function addStartupStaff(owner, startupId, { staffUserId, staffName }) {
  const id = staffEntryIdFor(startupId, staffUserId);
  await setDoc(doc(db, COLLECTION, id), {
    startupId,
    ownerUserId: owner.uid,
    staffUserId,
    staffName,
    role: "editor",
    status: "active",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function setStartupStaffStatus(startupId, staffUserId, status) {
  await updateDoc(doc(db, COLLECTION, staffEntryIdFor(startupId, staffUserId)), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function listStartupStaff(startupId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("startupId", "==", startupId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
