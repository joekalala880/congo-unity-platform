import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (startupAuditLogs has no update/delete
// rule at all) — logs Commerce ministry (or admin) startup verification
// decisions. Mirrors businessAuditLogService.js exactly.
export async function logStartupAdminAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "startupAuditLogs"), {
    action,
    targetType,
    targetId,
    adminId: staff.uid,
    adminEmail: staff.email || "",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
