import { addDoc, collection, doc, deleteDoc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "legalAidResources";

export const LEGAL_AID_TYPES = [
  { value: "lawyer", label: "Lawyer" },
  { value: "legal_clinic", label: "Legal Clinic" },
  { value: "ngo", label: "NGO" },
  { value: "other", label: "Other" },
];

export function legalAidTypeLabel(value) {
  return LEGAL_AID_TYPES.find((t) => t.value === value)?.label || value;
}

function buildFieldPayload(fields) {
  return {
    resourceType: fields.resourceType || "lawyer",
    name: fields.name || "",
    description: fields.description || "",
    province: fields.province || "",
    city: fields.city || "",
    address: fields.address || "",
    phone: fields.phone || "",
    email: fields.email || "",
    website: fields.website || "",
    servicesOffered: fields.servicesOffered || "",
    feesInfo: fields.feesInfo || "",
  };
}

export async function createLegalAidResource(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    isActive: true,
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateLegalAidResource(resourceId, fields) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setLegalAidResourceActive(resourceId, isActive) {
  await updateDoc(doc(db, COLLECTION, resourceId), { isActive, updatedAt: serverTimestamp() });
}

export async function deleteLegalAidResource(resourceId) {
  await deleteDoc(doc(db, COLLECTION, resourceId));
}

export async function listActiveLegalAidResources() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllLegalAidResources() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// ---------- Self-service (lawyer/clinic/NGO owns their own listing) ----------

export async function getLegalAidResource(resourceId) {
  const snap = await getDoc(doc(db, COLLECTION, resourceId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function createMyLegalAidResource(user, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    isActive: false,
    ownerUserId: user.uid,
    ownerEmail: user.email,
    submissionStatus: "pending_review",
    reviewNotes: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

// Resubmitting after a rejection goes back through review — an owner can
// never write submissionStatus straight to 'approved' (firestore.rules
// pins self-updates to 'pending_review').
export async function updateMyLegalAidResource(resourceId, fields) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    ...buildFieldPayload(fields),
    submissionStatus: "pending_review",
    updatedAt: serverTimestamp(),
  });
}

export async function listMyLegalAidResources(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Active listings a citizen could claim ownership of — filtered client-side
// to unowned ones after an isActive-constrained query (mirrors the
// query-safety pattern used by listActiveLegalAidResources: the rule
// dependency the query must satisfy is isActive, not ownerUserId).
export async function listUnclaimedLegalAidResources() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => !r.ownerUserId);
}

export async function listPendingLegalAidResourceSubmissions() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("submissionStatus", "==", "pending_review")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

export async function approveLegalAidResourceSubmission(resourceId) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    submissionStatus: "approved",
    isActive: true,
    reviewNotes: "",
    updatedAt: serverTimestamp(),
  });
}

export async function rejectLegalAidResourceSubmission(resourceId, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    submissionStatus: "rejected",
    isActive: false,
    reviewNotes: reviewNotes || "",
    updatedAt: serverTimestamp(),
  });
}
