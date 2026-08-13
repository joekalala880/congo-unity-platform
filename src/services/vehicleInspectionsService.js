import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "vehicleInspections";

// Transport-ministry-staff-only in practice (firestore.rules) — records
// an inspection against an EXISTING vehicleRegistry VIN, never re-stores
// vehicle identity fields.
export async function createVehicleInspection(staff, fields) {
  const payload = {
    vin: fields.vin || "",
    inspectionCenterName: fields.inspectionCenterName || "",
    inspectionDate: fields.inspectionDate || "",
    expirationDate: fields.expirationDate || "",
    inspectorName: fields.inspectorName || "",
    status: fields.status || "pending",
    notes: fields.notes || "",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function setVehicleInspectionStatus(inspectionId, status) {
  await updateDoc(doc(db, COLLECTION, inspectionId), { status, updatedAt: serverTimestamp() });
}

// Owner-only in practice (firestore.rules verifies vehicleRegistry
// ownership via VIN) — used by the Document Wallet's vehicle card.
export async function listInspectionsForVin(vin) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("vin", "==", vin)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Transport-ministry-staff-only in practice.
export async function listAllVehicleInspections() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
