import { addDoc, collection, doc, deleteDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "environmentResources";

export const ENVIRONMENT_RESOURCE_TYPES = [
  { value: "conservation_project", label: "Conservation Project" },
  { value: "forestry_program", label: "Forestry Program" },
  { value: "reforestation_program", label: "Reforestation Program" },
  { value: "community_forestry", label: "Community Forestry" },
  { value: "protected_area", label: "Protected Area" },
  { value: "waste_management", label: "Waste Management" },
  { value: "environmental_announcement", label: "Environmental Announcement" },
  { value: "environmental_organization", label: "Environmental Organization" },
  { value: "forestry_organization", label: "Forestry Organization" },
];

export function environmentResourceTypeLabel(value) {
  return ENVIRONMENT_RESOURCE_TYPES.find((t) => t.value === value)?.label || value;
}

function buildFieldPayload(fields) {
  return {
    resourceType: fields.resourceType || "conservation_project",
    name: fields.name || "",
    description: fields.description || "",
    province: fields.province || "",
    city: fields.city || "",
    address: fields.address || "",
    phone: fields.phone || "",
    email: fields.email || "",
    website: fields.website || "",
  };
}

export async function createEnvironmentResource(staff, fields) {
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

export async function updateEnvironmentResource(resourceId, fields) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setEnvironmentResourceActive(resourceId, isActive) {
  await updateDoc(doc(db, COLLECTION, resourceId), { isActive, updatedAt: serverTimestamp() });
}

export async function deleteEnvironmentResource(resourceId) {
  await deleteDoc(doc(db, COLLECTION, resourceId));
}

export async function listActiveEnvironmentResources() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllEnvironmentResources() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
