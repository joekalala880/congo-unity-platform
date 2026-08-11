import { addDoc, collection, doc, deleteDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "courtDirectory";

export const COURT_TYPES = [
  { value: "supreme_court", label: "Supreme Court" },
  { value: "appeal_court", label: "Court of Appeal" },
  { value: "high_court", label: "High Court (Tribunal de Grande Instance)" },
  { value: "peace_court", label: "Peace Court (Tribunal de Paix)" },
  { value: "commercial_court", label: "Commercial Court" },
  { value: "labor_court", label: "Labor Court" },
  { value: "other", label: "Other" },
];

export function courtTypeLabel(value) {
  return COURT_TYPES.find((t) => t.value === value)?.label || value;
}

function buildFieldPayload(fields) {
  return {
    courtType: fields.courtType || "peace_court",
    name: fields.name || "",
    province: fields.province || "",
    city: fields.city || "",
    address: fields.address || "",
    phone: fields.phone || "",
    email: fields.email || "",
    // Public hearing/calendar information ONLY — never case records. See
    // firestore.rules' comment on this collection and CourtDirectory.jsx's
    // own disclaimer.
    hearingCalendarInfo: fields.hearingCalendarInfo || "",
    hearingCalendarUrl: fields.hearingCalendarUrl || "",
  };
}

export async function createCourt(staff, fields) {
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

export async function updateCourt(courtId, fields) {
  await updateDoc(doc(db, COLLECTION, courtId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setCourtActive(courtId, isActive) {
  await updateDoc(doc(db, COLLECTION, courtId), { isActive, updatedAt: serverTimestamp() });
}

export async function deleteCourt(courtId) {
  await deleteDoc(doc(db, COLLECTION, courtId));
}

export async function listActiveCourts() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllCourts() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
