import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "transportOperators";

function buildFieldPayload(fields) {
  return {
    operatorType: fields.operatorType || "bus_company",
    name: fields.name || "",
    description: fields.description || "",
    province: fields.province || "",
    city: fields.city || "",
    businessRegistrationNumber: fields.businessRegistrationNumber || "",
    contactPhone: fields.contactPhone || "",
    contactEmail: fields.contactEmail || "",
  };
}

export async function registerTransportOperator(user, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    verificationStatus: "pending",
    reviewNotes: "",
    status: "active",
    createdBy: user.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

// Owner content edit — {merge:true} so a plain content edit never
// silently clears a ministry-set verificationStatus/status field (same
// bug class fixed in saveMyAgricultureProfile during V8.0).
export async function updateMyTransportOperator(operatorId, fields) {
  const snap = await getDoc(doc(db, COLLECTION, operatorId));
  await setDoc(doc(db, COLLECTION, operatorId), {
    ...buildFieldPayload(fields),
    verificationStatus: snap.data()?.verificationStatus || "pending",
    status: snap.data()?.status || "active",
    reviewNotes: snap.data()?.reviewNotes || "",
    createdBy: snap.data()?.createdBy,
    createdAt: snap.data()?.createdAt,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function verifyTransportOperator(operatorId) {
  await updateDoc(doc(db, COLLECTION, operatorId), {
    verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp(),
  });
}

export async function rejectTransportOperator(operatorId, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, operatorId), {
    verificationStatus: "rejected", reviewNotes: reviewNotes || "", updatedAt: serverTimestamp(),
  });
}

export async function setTransportOperatorStatus(operatorId, status) {
  await updateDoc(doc(db, COLLECTION, operatorId), { status, updatedAt: serverTimestamp() });
}

export async function getTransportOperator(operatorId) {
  const snap = await getDoc(doc(db, COLLECTION, operatorId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listMyTransportOperators(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("createdBy", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPublicTransportOperators() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "verified")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o) => o.status === "active");
}

export async function listAllTransportOperators() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPendingTransportOperatorVerifications() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "pending")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}
