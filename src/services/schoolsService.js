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

const COLLECTION = "schools";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    schoolType: fields.schoolType || "",
    province: fields.province || "",
    city: fields.city || "",
    address: fields.address || "",
    principalName: fields.principalName || "",
    phone: fields.phone || "",
    email: fields.email || "",
    programs: fields.programs || "",
  };
}

export async function createSchool(staff, fields) {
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

export async function updateSchool(schoolId, fields) {
  await updateDoc(doc(db, COLLECTION, schoolId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setSchoolStatus(schoolId, status) {
  await updateDoc(doc(db, COLLECTION, schoolId), { status, updatedAt: serverTimestamp() });
}

export async function getSchool(schoolId) {
  const snap = await getDoc(doc(db, COLLECTION, schoolId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — active schools are fetched once and
// filtered/sorted client-side, matching the pattern used across this app.
export async function listActiveSchools() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllSchools() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
