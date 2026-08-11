import { addDoc, collection, doc, deleteDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "publicSafetyResources";

export const PUBLIC_SAFETY_TYPES = [
  { value: "police_station", label: "Police Station" },
  { value: "fire_department", label: "Fire Department" },
  { value: "civil_protection", label: "Civil Protection Office" },
  { value: "other", label: "Other" },
];

export function publicSafetyTypeLabel(value) {
  return PUBLIC_SAFETY_TYPES.find((t) => t.value === value)?.label || value;
}

function buildFieldPayload(fields) {
  return {
    facilityType: fields.facilityType || "police_station",
    name: fields.name || "",
    province: fields.province || "",
    city: fields.city || "",
    address: fields.address || "",
    phone: fields.phone || "",
    emergencyPhone: fields.emergencyPhone || "",
  };
}

export async function createPublicSafetyResource(staff, fields) {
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

export async function updatePublicSafetyResource(resourceId, fields) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setPublicSafetyResourceActive(resourceId, isActive) {
  await updateDoc(doc(db, COLLECTION, resourceId), { isActive, updatedAt: serverTimestamp() });
}

export async function deletePublicSafetyResource(resourceId) {
  await deleteDoc(doc(db, COLLECTION, resourceId));
}

export async function listActivePublicSafetyResources() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllPublicSafetyResources() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
