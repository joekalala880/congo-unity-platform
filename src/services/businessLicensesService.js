import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { getUserEmail, notifyRegistryOwner } from "./registryAuditService";

const COLLECTION = "businessLicenses";

function generateLicenseNumber() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `BL-${year}-${random}`;
}

// Same "generate then verify" collision-retry pattern as
// businessRegistryService.js's generateRegistrationNumber().
export async function requestLicense(user, registration, { licenseType, issuingAuthority, renewalOf } = {}) {
  let licenseNumber = generateLicenseNumber();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDocs(query(collection(db, COLLECTION), where("licenseNumber", "==", licenseNumber)));
    if (existing.empty) break;
    licenseNumber = generateLicenseNumber();
  }

  await setDoc(doc(db, COLLECTION, licenseNumber), {
    licenseNumber,
    registrationNumber: registration.registrationNumber,
    businessName: registration.businessName,
    ownerUserId: user.uid,
    licenseType: licenseType || "",
    issuingAuthority: issuingAuthority || "",
    renewalOf: renewalOf || "",
    status: "pending",
    statusReason: "",
    issueDate: "",
    expirationDate: "",
    createdAt: serverTimestamp(),
    createdBy: user.uid,
    updatedAt: serverTimestamp(),
  });
  return licenseNumber;
}

const LICENSE_VALIDITY_YEARS = 1;

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

// Dates are computed here (service layer), not in the calling page
// component — same reasoning as driverLicensesService.js's
// generateDriverLicense(): a `new Date()` call inside a component body
// trips the react-hooks/purity lint rule.
export async function issueLicense(staffUser, license) {
  const issueDate = toIsoDate(new Date());
  const expiration = new Date();
  expiration.setFullYear(expiration.getFullYear() + LICENSE_VALIDITY_YEARS);
  const expirationDate = toIsoDate(expiration);

  await updateDoc(doc(db, COLLECTION, license.licenseNumber), {
    status: "active",
    statusReason: "",
    issueDate,
    expirationDate,
    updatedAt: serverTimestamp(),
  });

  const email = await getUserEmail(license.ownerUserId);
  await notifyRegistryOwner(email, staffUser, {
    type: "Business License Update",
    message: `${license.businessName}'s ${license.licenseType || "business"} license (${license.licenseNumber}) was issued and is now active.`,
    relatedRoute: "/business-portal",
  });
}

export async function setLicenseStatus(staffUser, license, status, statusReason = "") {
  await updateDoc(doc(db, COLLECTION, license.licenseNumber), {
    status,
    statusReason,
    updatedAt: serverTimestamp(),
  });

  const email = await getUserEmail(license.ownerUserId);
  await notifyRegistryOwner(email, staffUser, {
    type: "Business License Update",
    message: `${license.businessName}'s ${license.licenseType || "business"} license (${license.licenseNumber}) is now ${status}${statusReason ? `: ${statusReason}` : "."}`,
    relatedRoute: "/business-portal",
  });
}

export async function listMyLicenses(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs.map((d) => d.data());
}

export async function listLicensesForRegistration(registrationNumber) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("registrationNumber", "==", registrationNumber)));
  return snapshot.docs.map((d) => d.data());
}

// Staff-facing (canStaffBusinessRegistry() or Commerce ministry, per
// firestore.rules) — used by admin queues.
export async function listAllLicenses() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => d.data())
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
