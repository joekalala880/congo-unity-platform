import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";

// Append-only per firestore.rules (infrastructureAuditLogs has no
// update/delete rule at all). Single ministry_staff actor model — mirrors
// driverLicenseAuditLogs/registryAuditLogs, since every action this
// covers is inherently a staff/admin decision, not a citizen self-service
// one (see the rules comment on this collection).
export async function logInfrastructureMinistryAction(staff, { action, targetType, targetId, details }) {
  await addDoc(collection(db, "infrastructureAuditLogs"), {
    action, targetType, targetId,
    actorId: staff.uid, actorEmail: staff.email || "",
    details: details || "",
    createdAt: serverTimestamp(),
  });
}
