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

const COLLECTION = "healthProfessionals";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    professionType: fields.professionType || "",
    licenseNumber: fields.licenseNumber || "",
    specialty: fields.specialty || "",
    hospitalId: fields.hospitalId || "",
    hospitalName: fields.hospitalName || "",
  };
}

export async function createHealthProfessional(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    status: "active",
    verificationStatus: "pending",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateHealthProfessional(professionalId, fields) {
  await updateDoc(doc(db, COLLECTION, professionalId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setVerificationStatus(professionalId, verificationStatus) {
  await updateDoc(doc(db, COLLECTION, professionalId), { verificationStatus, updatedAt: serverTimestamp() });
}

export async function setProfessionalStatus(professionalId, status) {
  await updateDoc(doc(db, COLLECTION, professionalId), { status, updatedAt: serverTimestamp() });
}

export async function getHealthProfessional(professionalId) {
  const snap = await getDoc(doc(db, COLLECTION, professionalId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — verified+active professionals are fetched
// once and filtered/sorted client-side, matching the pattern used across
// this app.
export async function listVerifiedProfessionals() {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("status", "==", "active"), where("verificationStatus", "==", "verified"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllProfessionals() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
