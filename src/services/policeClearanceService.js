import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const CERTIFICATES_COLLECTION = "policeClearanceCertificates";
const PUBLIC_VERIFICATIONS_COLLECTION = "publicPoliceClearanceVerifications";

// A clearance certificate is valid for 1 year from issue — a documented
// prototype default (same disclaimer pattern as driver's-license validity),
// not an official DRC Justice Ministry validity period.
const CERTIFICATE_VALIDITY_YEARS = 1;

function toIsoDate(date) {
  return date.toISOString().slice(0, 10);
}

function randomCertificateSuffix() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export async function generateUniqueCertificateNumber(maxAttempts = 10) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = `CU-PC-${randomCertificateSuffix()}`;
    const existing = await getDoc(doc(db, CERTIFICATES_COLLECTION, candidate));
    if (!existing.exists()) return candidate;
  }
  throw new Error("Could not generate a unique certificate number. Please try again.");
}

// Called by AdminServiceApplicationDetail.jsx's approve() action, ONLY when
// application.serviceType === 'police_clearance'. Creates the immutable
// policeClearanceCertificates record plus its public QR-verification
// mirror — same "certificate number is the doc ID, idempotent re-approve"
// shape as issueDriverLicense() in driverLicensesService.js.
export async function issuePoliceClearanceCertificate({ admin, application }) {
  const existing = await getDocs(
    query(collection(db, CERTIFICATES_COLLECTION), where("applicationId", "==", application.id))
  );
  if (!existing.empty) {
    const existingDoc = existing.docs[0];
    return { certificateNumber: existingDoc.id, ...existingDoc.data(), alreadyIssued: true };
  }

  const certificateNumber = await generateUniqueCertificateNumber();
  const issueDate = toIsoDate(new Date());
  const expiration = new Date();
  expiration.setFullYear(expiration.getFullYear() + CERTIFICATE_VALIDITY_YEARS);
  const expirationDate = toIsoDate(expiration);
  const holderFullName = application.applicantFullName || "";

  await setDoc(doc(db, CERTIFICATES_COLLECTION, certificateNumber), {
    certificateNumber,
    userId: application.applicantUserId,
    citizenId: application.citizenId,
    applicationId: application.id,
    holderFullName,
    issueDate,
    expirationDate,
    status: "active",
    createdAt: serverTimestamp(),
    createdBy: admin.uid,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, PUBLIC_VERIFICATIONS_COLLECTION, certificateNumber), {
    certificateNumber,
    holderFullName,
    issueDate,
    expirationDate,
    status: "active",
  });

  return { certificateNumber, userId: application.applicantUserId, citizenId: application.citizenId, holderFullName, issueDate, expirationDate, status: "active" };
}

export async function setCertificateStatus(certificateNumber, status, statusReason, admin) {
  await updateDoc(doc(db, CERTIFICATES_COLLECTION, certificateNumber), {
    status,
    statusReason: statusReason || "",
    statusChangedAt: serverTimestamp(),
    statusChangedBy: admin.uid,
    updatedAt: serverTimestamp(),
  });
  await updateDoc(doc(db, PUBLIC_VERIFICATIONS_COLLECTION, certificateNumber), { status });
}

export async function getCertificateForApplication(applicationId) {
  const snapshot = await getDocs(query(collection(db, CERTIFICATES_COLLECTION), where("applicationId", "==", applicationId)));
  return snapshot.empty ? null : { id: snapshot.docs[0].id, ...snapshot.docs[0].data() };
}

export async function listMyCertificates(uid) {
  const snapshot = await getDocs(query(collection(db, CERTIFICATES_COLLECTION), where("userId", "==", uid)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
