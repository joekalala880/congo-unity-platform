import { addDoc, collection, doc, deleteDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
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
