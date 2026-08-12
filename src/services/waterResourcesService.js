import { addDoc, collection, doc, deleteDoc, getDocs, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "waterResources";

export const WATER_FACILITY_TYPES = [
  { value: "well", label: "Well" },
  { value: "water_point", label: "Water Point" },
  { value: "irrigation_facility", label: "Irrigation Facility" },
  { value: "water_treatment_facility", label: "Water Treatment Facility" },
  { value: "reservoir", label: "Reservoir" },
];

export function waterFacilityTypeLabel(value) {
  return WATER_FACILITY_TYPES.find((t) => t.value === value)?.label || value;
}

export const WATER_OPERATIONAL_STATUS_LABELS = {
  operational: "Operational",
  limited: "Limited",
  unavailable: "Unavailable",
  under_maintenance: "Under Maintenance",
};

function buildFieldPayload(fields) {
  return {
    facilityType: fields.facilityType || "well",
    name: fields.name || "",
    province: fields.province || "",
    territory: fields.territory || "",
    coordinates: fields.coordinates || "",
    organization: fields.organization || "",
    phone: fields.phone || "",
    email: fields.email || "",
  };
}

export async function createWaterResource(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    operationalStatus: fields.operationalStatus || "operational",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateWaterResource(resourceId, fields) {
  await updateDoc(doc(db, COLLECTION, resourceId), {
    ...buildFieldPayload(fields),
    operationalStatus: fields.operationalStatus || "operational",
    updatedAt: serverTimestamp(),
  });
}

export async function deleteWaterResource(resourceId) {
  await deleteDoc(doc(db, COLLECTION, resourceId));
}

export async function listAllWaterResources() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
