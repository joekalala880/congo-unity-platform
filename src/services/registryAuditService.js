import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../firebase";

// Small helper for the registry services below, which deliberately don't
// store owner email on the registry record itself (avoiding duplicated
// identity data) — used only right before sending a lifecycle
// notification. Returns null rather than throwing if the profile can't be
// found, so a notification failure never blocks the underlying write.
export async function getUserEmail(userId) {
  try {
    const snap = await getDocs(query(collection(db, "congoleseProfiles"), where("userId", "==", userId)));
    return snap.empty ? null : snap.docs[0].data().email || null;
  } catch (err) {
    console.error("Failed to look up owner email for a registry notification:", err);
    return null;
  }
}

const COLLECTION = "registryAuditLogs";

// Best-effort lifecycle notification to a registry record's owner — mirrors
// appointmentsService.js's notifyCitizen() pattern from the Embassy Portal
// pass. Requires the notifications collection's create rule to allow
// registry staff, which this pass adds (isAnyRegistryStaff()). A failure
// here never blocks the underlying registry write.
export async function notifyRegistryOwner(ownerEmail, actor, { type, message, relatedRoute }) {
  if (!ownerEmail) return;
  try {
    await addDoc(collection(db, "notifications"), {
      to: ownerEmail,
      from: "Congo Unity — National Registry",
      fromUserId: actor.uid,
      type,
      message,
      relatedRoute,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to create registry notification:", err);
  }
}

// Shared append-only logger for all 4 registries — same
// self-attributed-actor shape every other audit log collection in this
// app uses. Best-effort: a logging failure never blocks the underlying
// registry write.
export async function logRegistryAuditEvent({ type, registryType, recordId, actor, message }) {
  try {
    await addDoc(collection(db, COLLECTION), {
      type,
      registryType,
      recordId,
      actorId: actor.uid,
      actorRole: "staff",
      message,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to log registry audit event:", err);
  }
}

// registryType-scoped per firestore.rules' read gating — a vehicle officer
// can only read 'vehicle' events, etc. Admin/registry_admin can call this
// once per registryType from the Registry Admin Dashboard to build the
// combined "recent activity" feed.
export async function listRegistryAuditLogs(registryType, recordId = null) {
  const clauses = [where("registryType", "==", registryType)];
  if (recordId) clauses.push(where("recordId", "==", recordId));
  const snapshot = await getDocs(query(collection(db, COLLECTION), ...clauses));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
