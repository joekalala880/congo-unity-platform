import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { adjustCooperativeMemberCount } from "./cooperativesService";

const COLLECTION = "cooperativeMembers";

function memberEntryIdFor(cooperativeId, userId) {
  return `${cooperativeId}_${userId}`;
}

export async function requestToJoinCooperative(user, cooperativeId, requestMessage) {
  const id = memberEntryIdFor(cooperativeId, user.uid);
  await setDoc(doc(db, COLLECTION, id), {
    cooperativeId, userId: user.uid, userEmail: user.email, role: "member", status: "pending",
    requestMessage: requestMessage || "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });
}

export async function withdrawMyRequest(cooperativeId, userId) {
  await updateDoc(doc(db, COLLECTION, memberEntryIdFor(cooperativeId, userId)), {
    status: "declined", updatedAt: serverTimestamp(),
  });
}

export async function listMembersForCooperative(cooperativeId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("cooperativeId", "==", cooperativeId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyCooperativeMemberships(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("userId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Accept/decline/remove are two writes each (membership status + the
// cooperative's denormalized memberCount) — mirrors the two-write pattern
// already used for claim approval (legalAidClaimsService.js) and RSVP
// counts (eventAttendeesService.js).
export async function acceptMember(cooperativeId, userId) {
  await updateDoc(doc(db, COLLECTION, memberEntryIdFor(cooperativeId, userId)), {
    status: "active", updatedAt: serverTimestamp(),
  });
  await adjustCooperativeMemberCount(cooperativeId, 1);
}

export async function declineMember(cooperativeId, userId) {
  await updateDoc(doc(db, COLLECTION, memberEntryIdFor(cooperativeId, userId)), {
    status: "declined", updatedAt: serverTimestamp(),
  });
}

export async function removeMember(cooperativeId, userId) {
  await updateDoc(doc(db, COLLECTION, memberEntryIdFor(cooperativeId, userId)), {
    status: "removed", updatedAt: serverTimestamp(),
  });
  await adjustCooperativeMemberCount(cooperativeId, -1);
}

export async function setMemberRole(cooperativeId, userId, role) {
  await updateDoc(doc(db, COLLECTION, memberEntryIdFor(cooperativeId, userId)), {
    role, updatedAt: serverTimestamp(),
  });
}
