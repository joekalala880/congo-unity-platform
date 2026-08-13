import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "infrastructureReports";

// Private, reporter-filed — never public. Mirrors crisisReports/
// cropDiseaseReportsService.js exactly (see firestore.rules' comment on
// this collection).
export async function submitInfrastructureReport(user, fields) {
  const payload = {
    reporterId: user.uid,
    category: fields.category || "other",
    province: fields.province || "",
    territoryOrCity: fields.territoryOrCity || "",
    approximateLocation: fields.approximateLocation || "",
    description: fields.description || "",
    photos: Array.isArray(fields.photos) ? fields.photos : [],
    dateObserved: fields.dateObserved || "",
    severity: fields.severity || "low",
    status: "submitted",
    assignedTo: null,
    adminMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateMyInfrastructureReport(reportId, fields) {
  await updateDoc(doc(db, COLLECTION, reportId), {
    category: fields.category || "other",
    province: fields.province || "",
    territoryOrCity: fields.territoryOrCity || "",
    approximateLocation: fields.approximateLocation || "",
    description: fields.description || "",
    photos: Array.isArray(fields.photos) ? fields.photos : [],
    dateObserved: fields.dateObserved || "",
    severity: fields.severity || "low",
    updatedAt: serverTimestamp(),
  });
}

export async function listMyInfrastructureReports(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("reporterId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Infrastructure-ministry/admin-only in practice (firestore.rules).
export async function listAllInfrastructureReports() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function setInfrastructureReportStatus(reportId, status, adminMessage, assignedTo) {
  await updateDoc(doc(db, COLLECTION, reportId), {
    status, adminMessage: adminMessage || "", assignedTo: assignedTo || null, updatedAt: serverTimestamp(),
  });
}

// Ministry/admin-only in practice — used only to address a review-outcome
// notification to the reporter. Mirrors getCropDiseaseReporterEmail().
export async function getInfrastructureReporterEmail(reporterId) {
  const snap = await getDoc(doc(db, "congoleseProfiles", reporterId));
  return snap.exists() ? snap.data().email || null : null;
}
