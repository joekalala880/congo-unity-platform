import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (agricultureAuditLogs has no update/
// delete rule at all). Two actor roles: ministry staff/admin logging a
// verification or moderation decision, or a cooperative admin (a plain
// citizen) logging a membership change — mirrors
// serviceApplicationAuditService.js's dual actorRole pattern.
export async function logAgricultureMinistryAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "agricultureAuditLogs"), {
    action, targetType, targetId,
    actorId: staff.uid, actorEmail: staff.email || "", actorRole: "ministry_staff",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}

export async function logCooperativeMembershipChange(admin, { targetId, details }) {
  await addDoc(collection(db, "agricultureAuditLogs"), {
    action: "cooperative_membership_change", targetType: "cooperative", targetId,
    actorId: admin.uid, actorEmail: admin.email || "", actorRole: "citizen",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
