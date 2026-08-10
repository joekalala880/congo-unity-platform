import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";

const BLOCKS = "blockedUsers";
const REPORTS = "userReports";

function blockDocId(blockerUid, blockedUid) {
  return `${blockerUid}_${blockedUid}`;
}

export async function blockUser(currentUser, otherUid) {
  await setDoc(doc(db, BLOCKS, blockDocId(currentUser.uid, otherUid)), {
    blockerUserId: currentUser.uid,
    blockedUserId: otherUid,
    createdAt: serverTimestamp(),
  });
}

export async function unblockUser(currentUser, otherUid) {
  await deleteDoc(doc(db, BLOCKS, blockDocId(currentUser.uid, otherUid)));
}

export async function isBlockedByMe(currentUser, otherUid) {
  const snap = await getDoc(doc(db, BLOCKS, blockDocId(currentUser.uid, otherUid)));
  return snap.exists();
}

export async function reportUser(currentUser, reportedUserId, reason, conversationId = "") {
  await addDoc(collection(db, REPORTS), {
    reporterUserId: currentUser.uid,
    reportedUserId,
    conversationId,
    reason,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export async function listAllUserReports() {
  const snapshot = await getDocs(collection(db, REPORTS));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function setUserReportStatus(reportId, status) {
  await updateDoc(doc(db, REPORTS, reportId), {
    status,
    updatedAt: serverTimestamp(),
  });
}
