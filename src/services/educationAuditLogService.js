import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (educationAuditLogs has no update/delete
// rule at all) — logs Education Ministry staff actions on the school
// registry, not student record access.
export async function logEducationAdminAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "educationAuditLogs"), {
    action,
    targetType,
    targetId,
    adminId: staff.uid,
    adminEmail: staff.email || "",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
