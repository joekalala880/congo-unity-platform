import { addDoc, collection, doc, getDocs, serverTimestamp, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "contentReports";

export const CONTENT_REPORT_TARGET_LABELS = {
  investmentOpportunity: "Investment Opportunity",
  marketplaceListing: "Marketplace Listing",
  startup: "Startup",
  cooperative: "Cooperative",
  agriculturalOpportunity: "Agricultural Opportunity/Grant",
  agricultureProfile: "Buyer/Supplier Profile",
  infrastructureRecord: "Infrastructure Record",
  infrastructureProject: "Infrastructure Project",
  transportOperator: "Transport Operator",
};

export async function reportContent(currentUser, { targetType, targetId, targetTitle, reason }) {
  await addDoc(collection(db, COLLECTION), {
    reporterUserId: currentUser.uid,
    targetType,
    targetId,
    targetTitle,
    reason,
    status: "pending",
    createdAt: serverTimestamp(),
  });
}

export async function listAllContentReports() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function setContentReportStatus(reportId, status) {
  await updateDoc(doc(db, COLLECTION, reportId), {
    status,
    updatedAt: serverTimestamp(),
  });
}
