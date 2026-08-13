import {
  collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, increment,
} from "firebase/firestore";
import { db } from "../firebase";

// Ministry/admin-only in practice — congoleseProfiles read access for a
// profile that isn't your own requires isMinistryStaff()/isAdmin(). Used
// only to address a review-outcome notification to the cooperative's
// founding admin.
export async function getCooperativeCreatorEmail(userId) {
  const snap = await getDoc(doc(db, "congoleseProfiles", userId));
  return snap.exists() ? snap.data().email || null : null;
}

const COLLECTION = "cooperatives";

function generateCooperativeId() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `COOP-${year}-${random}`;
}

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    registrationNumber: fields.registrationNumber || "",
    province: fields.province || "",
    territory: fields.territory || "",
    city: fields.city || "",
    description: fields.description || "",
    mainProducts: Array.isArray(fields.mainProducts) ? fields.mainProducts : [],
    leadership: fields.leadership || "",
    contactPhone: fields.contactPhone || "",
    contactEmail: fields.contactEmail || "",
  };
}

// Two writes: the cooperative doc, then the founding admin's own
// cooperativeMembers doc (firestore.rules ties that second write to
// exactly this cooperative's createdBy, so no one else can self-appoint
// as admin of it).
export async function createCooperative(user, fields) {
  let cooperativeId = generateCooperativeId();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, COLLECTION, cooperativeId));
    if (!existing.exists()) break;
    cooperativeId = generateCooperativeId();
  }

  const payload = {
    cooperativeId,
    ...buildFieldPayload(fields),
    memberCount: 1,
    verificationStatus: "pending",
    status: "active",
    reviewNotes: "",
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, COLLECTION, cooperativeId), payload);

  await setDoc(doc(db, "cooperativeMembers", `${cooperativeId}_${user.uid}`), {
    cooperativeId, userId: user.uid, userEmail: user.email, role: "admin", status: "active", requestMessage: "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  });

  return cooperativeId;
}

export async function updateMyCooperative(cooperativeId, fields) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function closeCooperative(cooperativeId) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), { status: "closed", updatedAt: serverTimestamp() });
}

export async function getCooperative(cooperativeId) {
  const snap = await getDoc(doc(db, COLLECTION, cooperativeId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listMyCooperatives(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("createdBy", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPublicCooperatives() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "verified")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((c) => c.status === "active" || c.status === "closed");
}

export async function listAllCooperatives() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPendingCooperativeVerifications() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "pending")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

export async function verifyCooperative(cooperativeId) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), {
    verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp(),
  });
}

export async function rejectCooperative(cooperativeId, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), {
    verificationStatus: "rejected", reviewNotes: reviewNotes || "", updatedAt: serverTimestamp(),
  });
}

export async function setCooperativeStatus(cooperativeId, status) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), { status, updatedAt: serverTimestamp() });
}

// Narrow ±1 counter bump — see firestore.rules' dedicated memberCount
// branch. Called by the accept/remove handlers in
// cooperativeMembersService.js, never directly by generic content edits.
export async function adjustCooperativeMemberCount(cooperativeId, delta) {
  await updateDoc(doc(db, COLLECTION, cooperativeId), {
    memberCount: increment(delta), updatedAt: serverTimestamp(),
  });
}
