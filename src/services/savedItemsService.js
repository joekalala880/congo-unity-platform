import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "savedItems";

// V10.0 Phase 1/7 — the first shared service for savedItems. Per the
// Phase 0 audit, 7 modules (Jobs, JobDetails, BusinessDetails,
// ProcurementOpportunityDetails, AgricultureHub, StartupHub,
// InfrastructureProjects) each write this collection directly with
// inline addDoc/updateDoc calls and no shared abstraction — that
// write-side consolidation is Phase 7's job. This file starts with the
// read side, since the Unified Citizen Dashboard (Phase 1) needs an
// accurate saved-items count across every `type`, not just job/business.
export async function listMySavedItems(email) {
  if (!email) return [];
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("userEmail", "==", email)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((item) => item.removed !== true)
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
