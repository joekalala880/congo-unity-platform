import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { getAppOrigin } from "../mobile/platform";

const LICENSES_COLLECTION = "driverLicenses";
const PUBLIC_VERIFICATIONS_COLLECTION = "publicLicenseVerifications";
const AUDIT_LOGS_COLLECTION = "driverLicenseAuditLogs";

// Licenses are valid for 5 years from issue — a reasonable, documented
// default; there's no external DRC licensing authority integration to defer
// to yet (see the legal notice shown throughout the driver's license flow).
const LICENSE_VALIDITY_YEARS = 5;

function toIsoDate(date) {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD, matching the plain
  // string date fields used everywhere else in this app (dateOfBirth, etc).
}

function randomLicenseSuffix() {
  // 10 uppercase alphanumeric characters (33-char alphabet, no 0/O/1/I) —
  // 33^10 (~1.8 x 10^15) possibilities, combined with the existence-check
  // retry loop below, makes a collision effectively impossible while still
  // being short enough to read off a physical-style card.
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 10; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

// Generates a license number of the form CU-DL-XXXXXXXXXX and confirms (via
// a direct doc read, since the number IS the driverLicenses doc ID) that it
// isn't already in use before returning it — this is the "duplicate license
// prevention" guarantee for the license NUMBER itself. A citizen ending up
// with two simultaneous ACTIVE licenses is a separate check, enforced before
// a citizen can even start a second 'new' application — see
// hasBlockingNewApplication() below — and, for renewal/replacement/upgrade,
// by the ownership/status validation inside issueDriverLicense() itself.
export async function generateUniqueLicenseNumber(maxAttempts = 10) {
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const candidate = `CU-DL-${randomLicenseSuffix()}`;
    const existing = await getDoc(doc(db, LICENSES_COLLECTION, candidate));
    if (!existing.exists()) return candidate;
  }
  throw new Error("Could not generate a unique license number. Please try again.");
}

async function writeAuditLog({ type, licenseNumber, userId, admin, message }) {
  try {
    await addDoc(collection(db, AUDIT_LOGS_COLLECTION), {
      type,
      licenseNumber,
      userId,
      actorId: admin.uid,
      actorRole: "admin",
      message,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    // Never let an audit-log write failure block the underlying license
    // action — the license record itself is the source of truth, and the
    // failure is still visible in the console for follow-up.
    console.error(`Failed to write ${type} driverLicenseAuditLogs entry:`, err);
  }
}

// Called by AdminServiceApplicationDetail.jsx's approve() action, ONLY when
// application.serviceType === 'driver_license'. Creates the immutable
// driverLicenses record plus its public QR-verification mirror. Both writes
// use the license number as the doc ID (see firestore.rules) so callers can
// look either up directly with no query.
//
// Idempotent: if a license already exists for this applicationId (a
// double-click on Approve, a retried request after a flaky network
// response, etc.), the existing record is returned as-is instead of minting
// a second license — no duplicate driverLicenses doc is ever created for
// the same application.
//
// For renewal/replacement/upgrade, the referenced existingLicenseNumber is
// re-validated server-side here (belongs to this applicant, currently
// 'active') as defense-in-depth alongside the equivalent Firestore rules
// check (isValidLicenseReference()) — and, on success, the old license is
// marked 'replaced' with supersededBy pointing at the new one, preserving
// the old/new relationship.
export async function issueDriverLicense({ admin, application }) {
  const existing = await getDocs(
    query(collection(db, LICENSES_COLLECTION), where("applicationId", "==", application.id))
  );
  if (!existing.empty) {
    const existingDoc = existing.docs[0];
    return { licenseNumber: existingDoc.id, ...existingDoc.data(), alreadyIssued: true };
  }

  const requestType = application.licenseRequestType || "new";
  let previousLicense = null;

  if (requestType !== "new") {
    if (!application.existingLicenseNumber) {
      throw new Error(`This ${requestType} application doesn't reference an existing license number.`);
    }
    const prevSnap = await getDoc(doc(db, LICENSES_COLLECTION, application.existingLicenseNumber));
    if (!prevSnap.exists()) {
      throw new Error("The referenced existing license could not be found.");
    }
    previousLicense = { id: prevSnap.id, ...prevSnap.data() };

    if (previousLicense.userId !== application.applicantUserId) {
      throw new Error("The referenced license does not belong to this applicant.");
    }
    if (previousLicense.status !== "active") {
      throw new Error(
        `The referenced license (#${previousLicense.id}) is currently '${previousLicense.status}' and isn't eligible for ${requestType}.`
      );
    }
  }

  const licenseNumber = await generateUniqueLicenseNumber();
  const issueDate = toIsoDate(new Date());
  const expiration = new Date();
  expiration.setFullYear(expiration.getFullYear() + LICENSE_VALIDITY_YEARS);
  const expirationDate = toIsoDate(expiration);

  const licenseClass = application.requestedLicenseClass || previousLicense?.licenseClass || "B";
  const holderFullName = application.applicantFullName || "";

  await setDoc(doc(db, LICENSES_COLLECTION, licenseNumber), {
    licenseNumber,
    userId: application.applicantUserId,
    citizenId: application.citizenId,
    applicationId: application.id,
    holderFullName,
    licenseClass,
    issueDate,
    expirationDate,
    status: "active",
    createdAt: serverTimestamp(),
    createdBy: admin.uid,
    updatedAt: serverTimestamp(),
  });

  await setDoc(doc(db, PUBLIC_VERIFICATIONS_COLLECTION, licenseNumber), {
    licenseNumber,
    holderFullName,
    licenseClass,
    issueDate,
    expirationDate,
    status: "active",
  });

  await writeAuditLog({
    type: "issued",
    licenseNumber,
    userId: application.applicantUserId,
    admin,
    message:
      requestType === "new"
        ? "License issued."
        : `License issued via ${requestType} of #${previousLicense.id}.`,
  });

  if (previousLicense) {
    await updateDoc(doc(db, LICENSES_COLLECTION, previousLicense.id), {
      status: "replaced",
      statusReason: `Superseded by ${requestType} — license #${licenseNumber}.`,
      statusChangedAt: serverTimestamp(),
      statusChangedBy: admin.uid,
      supersededBy: licenseNumber,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, PUBLIC_VERIFICATIONS_COLLECTION, previousLicense.id), {
      status: "replaced",
    });
    await writeAuditLog({
      type: "superseded",
      licenseNumber: previousLicense.id,
      userId: application.applicantUserId,
      admin,
      message: `Superseded by license #${licenseNumber}.`,
    });
  }

  return { licenseNumber, licenseClass, issueDate, expirationDate, alreadyIssued: false };
}

// Same pattern as identityService.js's getVerificationUrl(citizenId) —
// what a license's QR code (rendered via the existing, unmodified
// QRCodeDisplay component) points at, and what /verify/license/:licenseNumber
// (VerifyDriverLicense.jsx) resolves.
export function getLicenseVerificationUrl(licenseNumber) {
  return `${getAppOrigin()}/verify/license/${licenseNumber}`;
}

// Prototype threshold only — not an official DRC renewal window, just how
// far ahead a UI starts flagging an active license as due soon. Shared by
// the Identity Dashboard, the Document Wallet, and the admin licenses list
// so "Expiring Soon" means the same thing everywhere.
export const LICENSE_EXPIRING_SOON_DAYS = 60;

function daysUntil(dateString) {
  if (!dateString) return null;
  const target = new Date(dateString);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

const LICENSE_STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
  revoked: "Revoked",
  replaced: "Replaced",
  expiring_soon: "Expiring Soon",
  expired: "Expired",
};

// Suspended/revoked/replaced are stored statuses; "expiring_soon"/"expired"
// are derived client-side from expirationDate for an otherwise-active
// license and are never written back to the record. Returns a `key` (same
// vocabulary everywhere) plus its display `label` — same
// key-then-let-each-page-prefix-its-own-badge-class pattern as
// statusBadgeSuffix() in serviceApplicationTypes.js, so IdentityDashboard,
// DocumentWallet, and the admin licenses pages can each keep their own
// scoped CSS while sharing one source of truth for the status logic.
export function getLicenseDisplayStatus(license) {
  if (license.status !== "active") {
    return { key: license.status, label: LICENSE_STATUS_LABELS[license.status] || license.status };
  }
  const remaining = daysUntil(license.expirationDate);
  if (remaining !== null && remaining < 0) {
    return { key: "expired", label: LICENSE_STATUS_LABELS.expired };
  }
  if (remaining !== null && remaining <= LICENSE_EXPIRING_SOON_DAYS) {
    return { key: "expiring_soon", label: LICENSE_STATUS_LABELS.expiring_soon };
  }
  return { key: "active", label: LICENSE_STATUS_LABELS.active };
}

// Keeps the "CU-DL-" prefix and last 4 characters visible, masks the rest —
// enough to recognize/distinguish licenses at a glance without displaying
// the full number anywhere a shoulder-surfer could read it off.
export function maskLicenseNumber(licenseNumber) {
  if (!licenseNumber) return "";
  const suffix = licenseNumber.replace(/^CU-DL-/, "");
  if (suffix.length <= 4) return licenseNumber;
  return `CU-DL-${"•".repeat(suffix.length - 4)}${suffix.slice(-4)}`;
}

// Shown on the Identity Dashboard.
export async function listMyLicenses(uid) {
  const snapshot = await getDocs(query(collection(db, LICENSES_COLLECTION), where("userId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Admin Driver License management page — every issued license, newest
// first. Firestore rules restrict driverLicenses reads to admins or the
// license's own owner, so a non-admin caller simply gets an empty/denied
// result; search and status filtering happen client-side on this list
// (same pattern AdminServiceApplications.jsx already uses), since Firestore
// doesn't support free-text search.
export async function listAllLicenses() {
  const snapshot = await getDocs(collection(db, LICENSES_COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function getLicense(licenseNumber) {
  const snap = await getDoc(doc(db, LICENSES_COLLECTION, licenseNumber));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Full lifecycle trail for one license (issued / suspended / revoked /
// reactivated / superseded), oldest first — shown on the admin license
// detail page.
export async function getLicenseAuditTrail(licenseNumber) {
  const snapshot = await getDocs(
    query(collection(db, AUDIT_LOGS_COLLECTION), where("licenseNumber", "==", licenseNumber))
  );
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

// Admin-only status changes (suspend / revoke / reactivate). Matches
// firestore.rules: identity fields are never touched, status must land in
// the modeled lifecycle, and a non-empty reason is required for
// suspend/revoke specifically. Keeps driverLicenses and its public
// publicLicenseVerifications mirror in lockstep, and appends the
// corresponding audit log entry.
export async function setLicenseStatus({ admin, license, status, reason = "" }) {
  if (!["active", "suspended", "revoked"].includes(status)) {
    throw new Error(`Unsupported license status transition: '${status}'.`);
  }
  if (["suspended", "revoked"].includes(status) && !reason.trim()) {
    throw new Error("A reason is required to suspend or revoke a license.");
  }
  if (license.status === "replaced") {
    throw new Error("This license has already been replaced and can no longer be modified.");
  }

  await updateDoc(doc(db, LICENSES_COLLECTION, license.id), {
    status,
    statusReason: reason.trim(),
    statusChangedAt: serverTimestamp(),
    statusChangedBy: admin.uid,
    updatedAt: serverTimestamp(),
  });

  await updateDoc(doc(db, PUBLIC_VERIFICATIONS_COLLECTION, license.id), { status });

  await writeAuditLog({
    type: status === "active" ? "reactivated" : status,
    licenseNumber: license.id,
    userId: license.userId,
    admin,
    message: reason.trim() || (status === "active" ? "License reactivated." : ""),
  });
}

export const suspendLicense = (args) => setLicenseStatus({ ...args, status: "suspended" });
export const revokeLicense = (args) => setLicenseStatus({ ...args, status: "revoked" });
export const reactivateLicense = (args) => setLicenseStatus({ ...args, status: "active", reason: args.reason || "Reactivated by admin." });

// Duplicate-license prevention: a citizen may not start a second brand-new
// (licenseRequestType === 'new') application while one is already in
// flight or already resulted in an active license. Renewals/replacements/
// upgrades are exempt — those are explicitly ABOUT an existing license, and
// each is checked separately (must reference an existingLicenseNumber that
// resolves to one of the citizen's own active driverLicenses records — see
// DriverLicenseApplication.jsx).
const BLOCKING_STATUSES = ["draft", "submitted", "under_review", "more_information_required", "approved"];

export async function hasBlockingNewApplication(uid) {
  const snapshot = await getDocs(
    query(collection(db, "serviceApplications"), where("applicantUserId", "==", uid))
  );

  return snapshot.docs.some((d) => {
    const data = d.data();
    return (
      data.serviceType === "driver_license"
      && data.licenseRequestType === "new"
      && BLOCKING_STATUSES.includes(data.status)
    );
  });
}

// Admin-only correction path (e.g. fixing a typo'd class) — kept separate
// from setLicenseStatus() above, which is specifically the
// suspend/revoke/reactivate lifecycle action. This remains for narrow
// non-status corrections; it still goes through the same firestore.rules
// immutability/keys().hasOnly() checks.
export async function adminUpdateLicense(licenseNumber, fields) {
  await updateDoc(doc(db, LICENSES_COLLECTION, licenseNumber), {
    ...fields,
    updatedAt: serverTimestamp(),
  });
}
