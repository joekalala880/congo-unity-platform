import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "publicInfrastructureAlerts";

export async function createInfrastructureAlert(staffUser, fields) {
  const payload = {
    category: fields.category || "other",
    title: fields.title || "",
    description: fields.description || "",
    province: fields.province || "",
    territory: fields.territory || "",
    severity: fields.severity || "low",
    startDate: fields.startDate || "",
    endDate: fields.endDate || "",
    safetyGuidance: fields.safetyGuidance || "",
    verifiedBy: staffUser.uid,
    sourceInfrastructureReportId: fields.sourceInfrastructureReportId || null,
    status: "active",
    publishedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function setInfrastructureAlertStatus(alertId, status) {
  await updateDoc(doc(db, COLLECTION, alertId), { status, updatedAt: serverTimestamp() });
}

export async function listActiveInfrastructureAlerts() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllInfrastructureAlerts() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.publishedAt?.toMillis?.() || 0) - (a.publishedAt?.toMillis?.() || 0));
}
