import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "businessStaff";

// Deterministic doc ID ({registrationNumber}_{staffUserId}) dedupes the
// same way courseRegistrations/teacherAssignments do. Data/visibility only
// in V1 — this is a team roster, not a delegated-permissions system yet
// (jobs.rules still checks employerId alone, unaffected by this).
function staffEntryIdFor(registrationNumber, staffUserId) {
  return `${registrationNumber}_${staffUserId}`;
}

export async function addStaffMember(owner, registration, { staffUserId, staffName, role }) {
  const id = staffEntryIdFor(registration.registrationNumber, staffUserId);
  await setDoc(doc(db, COLLECTION, id), {
    registrationNumber: registration.registrationNumber,
    ownerUserId: owner.uid,
    staffUserId,
    staffName,
    role: role || "recruiter",
    status: "active",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function setStaffStatus(registrationNumber, staffUserId, status) {
  const id = staffEntryIdFor(registrationNumber, staffUserId);
  await updateDoc(doc(db, COLLECTION, id), { status, updatedAt: serverTimestamp() });
}

export async function listStaffForRegistration(registrationNumber) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("registrationNumber", "==", registrationNumber)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
