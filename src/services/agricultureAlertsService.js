import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "publicAgricultureAlerts";

// Architected so a real weather/agriculture data provider can be wired in
// later (e.g. a scheduled import creating alerts via the same
// createAgricultureAlert() shape) — no weather data is fabricated here;
// every alert today is entered explicitly by Agriculture ministry staff/admin.
export const AGRICULTURE_ALERT_CATEGORIES = [
  { value: "drought", label: "Drought" },
  { value: "flood", label: "Flood" },
  { value: "storm", label: "Storm" },
  { value: "crop_disease", label: "Crop Disease" },
  { value: "pest_outbreak", label: "Pest Outbreak" },
  { value: "market_disruption", label: "Market Disruption" },
  { value: "water_shortage", label: "Water Shortage" },
];

export function agricultureAlertCategoryLabel(value) {
  return AGRICULTURE_ALERT_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export async function createAgricultureAlert(staffUser, fields) {
  const payload = {
    alertCategory: fields.alertCategory || "crop_disease",
    title: fields.title || "",
    description: fields.description || "",
    province: fields.province || "",
    territory: fields.territory || "",
    severity: fields.severity || "low",
    startDate: fields.startDate || "",
    endDate: fields.endDate || "",
    safetyGuidance: fields.safetyGuidance || "",
    verifiedBy: staffUser.uid,
    sourceCropDiseaseReportId: fields.sourceCropDiseaseReportId || null,
    status: "active",
    publishedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function setAgricultureAlertStatus(alertId, status) {
  await updateDoc(doc(db, COLLECTION, alertId), { status, updatedAt: serverTimestamp() });
}

export async function listActiveAgricultureAlerts() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.publishedAt?.toMillis?.() || 0) - (a.publishedAt?.toMillis?.() || 0));
}

export async function listAllAgricultureAlerts() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.publishedAt?.toMillis?.() || 0) - (a.publishedAt?.toMillis?.() || 0));
}
