import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "legalAidResourceClaims";

// A citizen requesting ownership of an admin/Justice-created listing that
// has no owner yet. Justice staff/admin review it — approving both marks
// the claim approved and (in a second write) sets the target
// legalAidResources doc's ownerUserId, same two-write pattern used for
// business license issuance elsewhere in this app.
export async function requestLegalAidResourceClaim(user, resourceId, note) {
  const payload = {
    resourceId,
    requestedByUid: user.uid,
    requestedByEmail: user.email,
    note: note || "",
    status: "pending",
    reviewedBy: "",
    reviewNotes: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function listMyLegalAidResourceClaims(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("requestedByUid", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPendingLegalAidResourceClaims() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "pending")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

export async function approveLegalAidResourceClaim(staff, claim) {
  await updateDoc(doc(db, COLLECTION, claim.id), {
    status: "approved",
    reviewedBy: staff.uid,
    reviewNotes: "",
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, "legalAidResources", claim.resourceId), {
    ownerUserId: claim.requestedByUid,
    ownerEmail: claim.requestedByEmail,
    updatedAt: serverTimestamp(),
  });
}

export async function rejectLegalAidResourceClaim(staff, claim, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, claim.id), {
    status: "rejected",
    reviewedBy: staff.uid,
    reviewNotes: reviewNotes || "",
    updatedAt: serverTimestamp(),
  });
}
