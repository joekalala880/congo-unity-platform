import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { logApplicationAuditEvent } from "./serviceApplicationAuditService";

const COLLECTION = "serviceApplications";

// Self-addressed receipt confirming a submission went through — same
// self-service notifications pattern the expiration reminders use (own
// uid/email, an allowlisted type in firestore.rules). Best-effort: a
// failure here never blocks the actual submission.
async function notifySubmissionReceived(user) {
  try {
    await addDoc(collection(db, "notifications"), {
      to: user.email,
      from: "Congo Unity",
      fromUserId: user.uid,
      type: "Application Submitted",
      message: "Your application was submitted and is now in the review queue.",
      relatedRoute: "/government/applications",
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to create submission-received notification:", err);
  }
}

// Owner-settable application fields — a union across all service types
// (each service's form only ever populates its own subset; the rest stay
// "" on that document). See the create/update rules in firestore.rules for
// the matching allowlists.
function buildFieldPayload(fields) {
  return {
    applicantFullName: fields.applicantFullName || "",
    dateOfBirth: fields.dateOfBirth || "",
    placeOfBirth: fields.placeOfBirth || "",
    provinceOfBirth: fields.provinceOfBirth || "",
    territoryOfBirth: fields.territoryOfBirth || "",
    fatherFullName: fields.fatherFullName || "",
    motherFullName: fields.motherFullName || "",
    reasonForRequest: fields.reasonForRequest || "",
    deliveryPreference: fields.deliveryPreference || "",
    passportType: fields.passportType || "",
    applicationMode: fields.applicationMode || "",
    currentPassportNumber: fields.currentPassportNumber || "",
    currentPassportIssueDate: fields.currentPassportIssueDate || "",
    currentPassportExpirationDate: fields.currentPassportExpirationDate || "",
    // Optional, additional linkage set only when a renewal is started from
    // the Document Wallet's "Renew" action — see isValidPassportReference()
    // in firestore.rules. The free-text currentPassport* fields above keep
    // working unchanged for a renewal typed in manually.
    previousApplicationId: fields.previousApplicationId || "",
    emergencyContactName: fields.emergencyContactName || "",
    emergencyContactPhone: fields.emergencyContactPhone || "",
    // Driver's-license-specific fields (see serviceApplicationTypes.js for
    // the option lists these correspond to, and firestore.rules for the
    // matching allowlist entries).
    address: fields.address || "",
    currentCountry: fields.currentCountry || "",
    licenseRequestType: fields.licenseRequestType || "",
    requestedLicenseClass: fields.requestedLicenseClass || "",
    existingLicenseNumber: fields.existingLicenseNumber || "",
    issueDate: fields.issueDate || "",
    expirationDate: fields.expirationDate || "",
    reasonForReplacement: fields.reasonForReplacement || "",
    emergencyContact: fields.emergencyContact || "",
    visionDeclaration: fields.visionDeclaration || "",
    medicalDeclaration: fields.medicalDeclaration || "",
    signature: fields.signature || "",
    // Civil Status fields (Justice Platform, V7.0) — marriage_certificate/
    // death_certificate/residence_certificate/civil_record_correction.
    spouseFullName: fields.spouseFullName || "",
    marriageDate: fields.marriageDate || "",
    marriagePlace: fields.marriagePlace || "",
    deceasedFullName: fields.deceasedFullName || "",
    dateOfDeath: fields.dateOfDeath || "",
    placeOfDeath: fields.placeOfDeath || "",
    relationshipToDeceased: fields.relationshipToDeceased || "",
    residenceSince: fields.residenceSince || "",
    correctionRecordType: fields.correctionRecordType || "",
    correctionDetails: fields.correctionDetails || "",
    // Environmental/forestry/water-use/waste-management permit fields
    // (Environment Portal, V8.0).
    permitActivityDescription: fields.permitActivityDescription || "",
    permitLocation: fields.permitLocation || "",
    permitPeriodRequested: fields.permitPeriodRequested || "",
    // Cloudinary publicId only — never a raw file or a permanently public
    // URL. uploadedAt is a plain client Date rather than serverTimestamp()
    // because Firestore doesn't allow server-timestamp sentinels inside
    // array elements.
    supportingDocuments: (fields.supportingDocuments || []).map((d) => ({
      documentType: d.documentType,
      cloudinaryPublicId: d.cloudinaryPublicId,
      resourceType: d.resourceType || "image",
      fileType: d.fileType,
      fileSize: d.fileSize,
      fileName: d.fileName || "",
      uploadedAt: d.uploadedAt || new Date(),
    })),
  };
}

export async function listMyApplications(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("applicantUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
}

// Ministry-scoped queue (Justice Ministry Dashboard, V7.0) — unlike
// AdminServiceApplications.jsx's unconstrained collection() read (safe
// only for isGovStaff(), which doesn't depend on resource.data), a
// ministry_staff caller's read permission DOES depend on resource.data
// (serviceTypeMinistryCode(serviceType)). Firestore can only prove that
// safe for a query that itself constrains serviceType to values which all
// map to the caller's own ministry — hence the explicit `in` filter here
// rather than reading the whole collection client-side.
export async function listApplicationsByServiceTypes(serviceTypes) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("serviceType", "in", serviceTypes)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((a) => a.status !== "draft")
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));
}

export async function getApplication(applicationId) {
  const snap = await getDoc(doc(db, COLLECTION, applicationId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Used by the Government Services Dashboard's status-driven cards (one per
// serviceType). `applications` is expected to already be sorted newest-
// updated-first (listMyApplications() does this), so the first match per
// service type is "what the citizen was most recently doing" — which is
// what should drive the card's status/action, whether that's an in-flight
// draft, a completed review, or a past rejection/withdrawal.
//
// Skips a superseded application (supersededBy set — currently only
// possible for an old passport an admin has marked as replaced by a
// renewal, see AdminServiceApplicationDetail.jsx's approve()) UNLESS it's
// the only application for that service, since the admin write that sets
// supersededBy happens right after the new application is approved and can
// end up with a LATER updatedAt than the new one — without this, the stale
// record could otherwise win the "most recently updated" pick.
export function getPrimaryApplicationByService(applications) {
  const bySer = {};
  const fallback = {};
  for (const app of applications) {
    if (!fallback[app.serviceType]) fallback[app.serviceType] = app;
    if (!bySer[app.serviceType] && !app.supersededBy) bySer[app.serviceType] = app;
  }
  return { ...fallback, ...bySer };
}

// Starts a new application as a draft — nothing an admin needs to act on
// yet (status stays 'draft' until the citizen explicitly submits).
export async function createDraft(user, profile, serviceType, fields) {
  const payload = {
    applicantUserId: user.uid,
    applicantEmail: user.email,
    serviceType,
    citizenId: profile.citizenId,
    memberNumber: profile.memberNumber || "",
    ...buildFieldPayload(fields),
    status: "draft",
    submittedAt: null,
    reviewedAt: null,
    reviewedBy: null,
    reviewerId: null,
    rejectionReason: "",
    requestMoreInfoMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const ref = await addDoc(collection(db, COLLECTION), payload);

  await logApplicationAuditEvent({
    type: "creation",
    applicationId: ref.id,
    userId: user.uid,
    actorId: user.uid,
    actorRole: "citizen",
    message: "Started a new application draft.",
  });

  return ref.id;
}

// Saves in-progress field edits without changing status — "Save Draft" /
// "Continue Later" and also used mid-review when responding to a
// more-information request (fields only; submitApplication() below is
// what actually moves status forward).
export async function saveDraftFields(applicationId, fields) {
  await updateDoc(doc(db, COLLECTION, applicationId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function submitApplication(user, applicationId, fields) {
  await updateDoc(doc(db, COLLECTION, applicationId), {
    ...buildFieldPayload(fields),
    status: "submitted",
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logApplicationAuditEvent({
    type: "submission",
    applicationId,
    userId: user.uid,
    actorId: user.uid,
    actorRole: "citizen",
    message: "Submitted the application for review.",
  });

  await notifySubmissionReceived(user);
}

// Owner responds to an admin's "more information required" request by
// updating fields/documents and resubmitting — moves status back into the
// review queue.
export async function respondToMoreInfo(user, applicationId, fields) {
  await updateDoc(doc(db, COLLECTION, applicationId), {
    ...buildFieldPayload(fields),
    status: "submitted",
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await logApplicationAuditEvent({
    type: "submission",
    applicationId,
    userId: user.uid,
    actorId: user.uid,
    actorRole: "citizen",
    message: "Resubmitted after a request for more information.",
  });

  await notifySubmissionReceived(user);
}

// Only allowed while draft or submitted-but-not-yet-under-review —
// firestore.rules enforces this regardless of what's passed here.
export async function withdrawApplication(user, applicationId) {
  await updateDoc(doc(db, COLLECTION, applicationId), {
    status: "withdrawn",
    updatedAt: serverTimestamp(),
  });

  await logApplicationAuditEvent({
    type: "withdrawal",
    applicationId,
    userId: user.uid,
    actorId: user.uid,
    actorRole: "citizen",
    message: "Withdrew the application.",
  });
}
