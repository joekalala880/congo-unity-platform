import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "cropDiseaseReports";

// Ministry/admin-only in practice — congoleseProfiles read access for a
// profile that isn't your own requires isMinistryStaff()/isAdmin(). Used
// only to address a review-outcome notification to the reporter, mirroring
// getCooperativeCreatorEmail() in cooperativesService.js.
export async function getCropDiseaseReporterEmail(reporterId) {
  const snap = await getDoc(doc(db, "congoleseProfiles", reporterId));
  return snap.exists() ? snap.data().email || null : null;
}

export const SEVERITY_LEVELS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export function severityLabel(value) {
  return SEVERITY_LEVELS.find((s) => s.value === value)?.label || value;
}

export const CROP_DISEASE_STATUS_LABELS = {
  submitted: "Submitted",
  under_review: "Under Review",
  more_info_requested: "More Info Requested",
  verified: "Verified",
  rejected: "Rejected",
};

// Private, reporter-filed — never public. See firestore.rules' comment on
// this collection (mirrors crisisReports exactly).
export async function submitCropDiseaseReport(user, fields) {
  const payload = {
    reporterId: user.uid,
    farmerId: fields.farmerId || null,
    crop: fields.crop || "",
    suspectedDisease: fields.suspectedDisease || "",
    description: fields.description || "",
    province: fields.province || "",
    territory: fields.territory || "",
    approximateLocation: fields.approximateLocation || "",
    severity: fields.severity || "low",
    dateObserved: fields.dateObserved || "",
    photoUrl: fields.photoUrl || "",
    status: "submitted",
    adminMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateMyCropDiseaseReport(reportId, fields) {
  await updateDoc(doc(db, COLLECTION, reportId), {
    crop: fields.crop || "",
    suspectedDisease: fields.suspectedDisease || "",
    description: fields.description || "",
    province: fields.province || "",
    territory: fields.territory || "",
    approximateLocation: fields.approximateLocation || "",
    severity: fields.severity || "low",
    dateObserved: fields.dateObserved || "",
    photoUrl: fields.photoUrl || "",
    status: "submitted",
    updatedAt: serverTimestamp(),
  });
}

export async function listMyCropDiseaseReports(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("reporterId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Agriculture-ministry/admin-only in practice (firestore.rules).
export async function listAllCropDiseaseReports() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function setCropDiseaseReportStatus(reportId, status, adminMessage) {
  await updateDoc(doc(db, COLLECTION, reportId), {
    status, adminMessage: adminMessage || "", updatedAt: serverTimestamp(),
  });
}
