import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (businessAuditLogs has no update/delete
// rule at all) — logs license lifecycle decisions made by Registry business
// officers or Commerce ministry staff, not owner self-service actions.
export async function logBusinessAdminAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "businessAuditLogs"), {
    action,
    targetType,
    targetId,
    adminId: staff.uid,
    adminEmail: staff.email || "",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
