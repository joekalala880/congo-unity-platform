import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "infrastructureRecords";

function buildFieldPayload(fields) {
  const sensitiveLocation = !!fields.sensitiveLocation;
  return {
    infrastructureType: fields.infrastructureType || "road",
    name: fields.name || "",
    province: fields.province || "",
    territory: fields.territory || "",
    city: fields.city || "",
    coordinates: sensitiveLocation ? "" : fields.coordinates || "",
    sensitiveLocation,
    description: fields.description || "",
    operationalStatus: fields.operationalStatus || "operational",
    constructionDate: fields.constructionDate || "",
    responsibleAuthority: fields.responsibleAuthority || "",
    photos: Array.isArray(fields.photos) ? fields.photos : [],
  };
}

export async function createInfrastructureRecord(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    verificationStatus: "pending",
    reviewNotes: "",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateInfrastructureRecord(recordId, fields) {
  const current = await getDoc(doc(db, COLLECTION, recordId));
  await updateDoc(doc(db, COLLECTION, recordId), {
    ...buildFieldPayload(fields),
    verificationStatus: current.data()?.verificationStatus || "pending",
    reviewNotes: current.data()?.reviewNotes || "",
    updatedAt: serverTimestamp(),
  });
}

export async function verifyInfrastructureRecord(recordId) {
  await updateDoc(doc(db, COLLECTION, recordId), {
    verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp(),
  });
}

export async function rejectInfrastructureRecord(recordId, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, recordId), {
    verificationStatus: "rejected", reviewNotes: reviewNotes || "", updatedAt: serverTimestamp(),
  });
}

export async function getInfrastructureRecord(recordId) {
  const snap = await getDoc(doc(db, COLLECTION, recordId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listPublicInfrastructureRecords() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "verified")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllInfrastructureRecords() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPendingInfrastructureVerifications() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "pending")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}
