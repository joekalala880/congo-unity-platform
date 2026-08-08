import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "hospitals";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    facilityType: fields.facilityType || "",
    province: fields.province || "",
    city: fields.city || "",
    services: fields.services || "",
    phone: fields.phone || "",
    email: fields.email || "",
    address: fields.address || "",
    operatingHours: fields.operatingHours || "",
    emergencyAvailable: !!fields.emergencyAvailable,
  };
}

export async function createHospital(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    status: "active",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateHospital(facilityId, fields) {
  await updateDoc(doc(db, COLLECTION, facilityId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setHospitalStatus(facilityId, status) {
  await updateDoc(doc(db, COLLECTION, facilityId), { status, updatedAt: serverTimestamp() });
}

export async function getHospital(facilityId) {
  const snap = await getDoc(doc(db, COLLECTION, facilityId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — active facilities are fetched once and
// filtered/sorted client-side, matching the pattern used across this app.
export async function listActiveHospitals() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllHospitals() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
