import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (healthAuditLogs has no update/delete
// rule at all) — logs Health Ministry staff actions on the hospital/doctor
// registries, not patient record access.
export async function logHealthAdminAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "healthAuditLogs"), {
    action,
    targetType,
    targetId,
    adminId: staff.uid,
    adminEmail: staff.email || "",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
