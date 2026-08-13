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
import { SERVICE_TYPE_MINISTRY_CODE } from "./ministryTypes";

const MINISTRIES = "ministries";
const AUDIT_LOGS = "ministryAuditLogs";

export async function listMinistries() {
  const snapshot = await getDocs(collection(db, MINISTRIES));
  return snapshot.docs.map((d) => ({ code: d.id, ...d.data() })).sort((a, b) => a.name.localeCompare(b.name));
}

export async function getMinistry(code) {
  const snap = await getDoc(doc(db, MINISTRIES, code));
  return snap.exists() ? { code: snap.id, ...snap.data() } : null;
}

async function logMinistryAuditEvent({ type, ministryCode, actor, message }) {
  try {
    await addDoc(collection(db, AUDIT_LOGS), {
      type,
      ministryCode,
      actorId: actor.uid,
      actorEmail: actor.email || "",
      message,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to log ministry audit event:", err);
  }
}

// Super Admin only per firestore.rules — creates the ministries/{code}
// document itself.
export async function createMinistry(adminUser, fields) {
  if (!fields.code?.trim()) throw new Error("Code is required.");
  if (!fields.name?.trim()) throw new Error("Name is required.");
  if (!fields.description?.trim()) throw new Error("Description is required.");

  const code = fields.code.trim().toLowerCase();
  // Ministries need their doc ID to BE the code (see firestore.rules:
  // `request.resource.data.code == ministryCode`, the path segment), so
  // this is setDoc at a caller-chosen ID rather than addDoc.
  await setDoc(doc(db, MINISTRIES, code), {
    code,
    name: fields.name.trim(),
    description: fields.description.trim(),
    serviceTypes: fields.serviceTypes || [],
    createdAt: serverTimestamp(),
    createdBy: adminUser.uid,
    updatedAt: serverTimestamp(),
  });

  await logMinistryAuditEvent({
    type: "ministry_created",
    ministryCode: code,
    actor: adminUser,
    message: `Ministry "${fields.name.trim()}" created.`,
  });

  return code;
}

export async function updateMinistry(code, fields) {
  await updateDoc(doc(db, MINISTRIES, code), {
    name: fields.name.trim(),
    description: fields.description.trim(),
    serviceTypes: fields.serviceTypes || [],
    updatedAt: serverTimestamp(),
  });
}

// Ministry-scoped "Pending Requests". Returns [] (not an error) for a
// ministry with no mapped serviceTypes yet, rather than issuing an invalid
// empty Firestore `in` query.
export async function listPendingRequestsForMinistry(serviceTypes) {
  if (!serviceTypes || serviceTypes.length === 0) return [];
  const snapshot = await getDocs(
    query(collection(db, "serviceApplications"), where("serviceType", "in", serviceTypes))
  );
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((a) => ["submitted", "under_review", "more_information_required"].includes(a.status));
}

// All congoleseProfiles docs currently assigned to this ministry — relies
// on the congoleseProfiles read widening (isMinistryStaff()) from this
// pass, same "fetch the collection, filter client-side" tradeoff
// AdminDocumentLookup.jsx already accepts (no composite index needed).
export async function listMinistryStaff(code) {
  const snapshot = await getDocs(query(collection(db, "congoleseProfiles"), where("ministryCode", "==", code)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// ministry_admin-only per firestore.rules — assigns another citizen's
// profile to the actor's OWN ministry. `profile` is a congoleseProfiles
// row ({ id: docId, userId, ... }) from a citizen search, same shape
// AdminDocumentLookup.jsx/AdminUserManagement.jsx already work with.
export async function assignMinistryStaff(actorUser, profile, ministryCode, ministryRole) {
  await updateDoc(doc(db, "congoleseProfiles", profile.id), { ministryCode, ministryRole });
  await logMinistryAuditEvent({
    type: "staff_assigned",
    ministryCode,
    actor: actorUser,
    message: `${profile.firstName || profile.email} assigned as ${ministryRole}.`,
  });
}

export async function removeMinistryStaff(actorUser, profile) {
  const ministryCode = profile.ministryCode;
  await updateDoc(doc(db, "congoleseProfiles", profile.id), { ministryCode: null, ministryRole: null });
  await logMinistryAuditEvent({
    type: "staff_removed",
    ministryCode,
    actor: actorUser,
    message: `${profile.firstName || profile.email} removed from ministry staff.`,
  });
}

// V9.0 Phase 23 — Provincial jurisdiction. ministry_admin-only per
// firestore.rules (a SEPARATE, narrower update branch than
// assignMinistryStaff's — only 'provinceScope' may change, and the actor
// can never touch their own profile this way, closing the self-escalation
// path a provincially-scoped ministry_admin could otherwise use to make
// themselves national). `province` is either a DRC_PROVINCES value or
// null to restore national scope.
export async function setStaffProvinceScope(actorUser, profile, ministryCode, province) {
  await updateDoc(doc(db, "congoleseProfiles", profile.id), { provinceScope: province });
  await logMinistryAuditEvent({
    type: province ? "provincial_scope_assigned" : "provincial_scope_removed",
    ministryCode,
    actor: actorUser,
    message: province
      ? `${profile.firstName || profile.email} scoped to ${province}.`
      : `${profile.firstName || profile.email} restored to national scope.`,
  });
}

// Super-Admin-only per firestore.rules' ministryAuditLogs read (isAdmin()
// can read any ministry's log; a ministry_admin can only read their own via
// isMinistryStaffOf(), which is why this function — used only from the
// Super Admin dashboard — deliberately doesn't scope to one ministry.
export async function listAllMinistryAuditLogs() {
  const snapshot = await getDocs(collection(db, AUDIT_LOGS));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export { SERVICE_TYPE_MINISTRY_CODE };
