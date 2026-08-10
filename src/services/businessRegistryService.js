import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { getUserEmail, logRegistryAuditEvent, notifyRegistryOwner } from "./registryAuditService";

const COLLECTION = "businessRegistry";
const PUBLIC_COLLECTION = "publicBusinessRegistryVerifications";

// Generates a readable, unique-enough registration number — collision is
// still checked against Firestore before use (see createRegistration()),
// same "generate then verify" pattern driverLicensesService.js already
// uses for license numbers.
function generateRegistrationNumber() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `BRN-${year}-${random}`;
}

export async function getRegistration(registrationNumber) {
  const snap = await getDoc(doc(db, COLLECTION, registrationNumber));
  return snap.exists() ? { registrationNumber: snap.id, ...snap.data() } : null;
}

export async function listRegistrations() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ registrationNumber: d.id, ...d.data() }));
}

// Used by the Business Owner Portal (Business/Economy Platform V6.0) — the
// existing owner-self read branch on businessRegistry already covers this,
// no rules change needed.
export async function listMyRegistrations(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs.map((d) => ({ registrationNumber: d.id, ...d.data() }));
}

// `directoryListing` is an existing `businesses` doc ({ id, ownerUserId,
// businessName, ... }) — reused, never copied beyond the display-only
// businessName field (see the firestore.rules comment on this collection).
export async function createRegistration(staffUser, directoryListing) {
  if (!directoryListing?.ownerUserId) throw new Error("This business listing has no owner.");

  let registrationNumber = generateRegistrationNumber();
  // Collision retry loop — doc-ID-as-uniqueness-key means a collision
  // would simply fail the write, so check first (best-effort, same
  // non-atomic tradeoff as the plate-number/VIN checks elsewhere in this
  // pass) rather than surfacing a raw permission error to the user.
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, COLLECTION, registrationNumber));
    if (!existing.exists()) break;
    registrationNumber = generateRegistrationNumber();
  }

  const payload = {
    registrationNumber,
    directoryListingId: directoryListing.id,
    ownerUserId: directoryListing.ownerUserId,
    businessName: directoryListing.businessName,
    status: "active",
    statusReason: "",
    licenses: [],
    createdAt: serverTimestamp(),
    createdBy: staffUser.uid,
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, COLLECTION, registrationNumber), payload);
  await setDoc(doc(db, PUBLIC_COLLECTION, registrationNumber), {
    registrationNumber,
    businessName: directoryListing.businessName,
    status: "active",
  });

  await logRegistryAuditEvent({
    type: "created",
    registryType: "business",
    recordId: registrationNumber,
    actor: staffUser,
    message: `${directoryListing.businessName} registered as ${registrationNumber}.`,
  });

  await notifyRegistryOwner(directoryListing.ownerEmail, staffUser, {
    type: "Business Registration Approved",
    message: `${directoryListing.businessName} was issued registration number ${registrationNumber}.`,
    relatedRoute: "/registry/mine",
  });

  return registrationNumber;
}

export async function setRegistrationStatus(staffUser, registration, status, reason) {
  await updateDoc(doc(db, COLLECTION, registration.registrationNumber), {
    status,
    statusReason: reason || "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });
  await updateDoc(doc(db, PUBLIC_COLLECTION, registration.registrationNumber), { status });

  await logRegistryAuditEvent({
    type: status === "active" ? "updated" : status === "closed" ? "revoked" : "suspended",
    registryType: "business",
    recordId: registration.registrationNumber,
    actor: staffUser,
    message: `Status changed to ${status}${reason ? `: ${reason}` : ""}.`,
  });

  if (status === "suspended" || status === "closed") {
    const email = await getUserEmail(registration.ownerUserId);
    await notifyRegistryOwner(email, staffUser, {
      type: status === "closed" ? "Business Registration Closed" : "Business Registration Suspended",
      message: `${registration.businessName}'s registration is now ${status}${reason ? `: ${reason}` : "."}`,
      relatedRoute: "/registry/mine",
    });
  }
}

export async function getPublicVerification(registrationNumber) {
  const snap = await getDoc(doc(db, PUBLIC_COLLECTION, registrationNumber));
  return snap.exists() ? snap.data() : null;
}
