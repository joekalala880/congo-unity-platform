import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "courtStaff";

// Deterministic doc ID ({courtId}_{staffUserId}) — same dedupe trick as
// businessStaff/courseRegistrations. Justice ministry staff/admin assign
// the staff member; courts have no citizen "owner" to do this themselves.
function staffEntryIdFor(courtId, staffUserId) {
  return `${courtId}_${staffUserId}`;
}

export async function addCourtStaff(justiceStaff, courtId, { staffUserId, staffName, staffEmail }) {
  const id = staffEntryIdFor(courtId, staffUserId);
  await setDoc(doc(db, COLLECTION, id), {
    courtId,
    staffUserId,
    staffName,
    staffEmail: staffEmail || "",
    status: "active",
    addedBy: justiceStaff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function setCourtStaffStatus(courtId, staffUserId, status) {
  const id = staffEntryIdFor(courtId, staffUserId);
  await updateDoc(doc(db, COLLECTION, id), { status, updatedAt: serverTimestamp() });
}

export async function listCourtStaffForCourt(courtId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("courtId", "==", courtId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// A citizen's own court staff assignments — powers "which courts can I
// publish a hearing calendar for" on their side.
export async function listMyCourtStaffAssignments(uid) {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("staffUserId", "==", uid), where("status", "==", "active"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
