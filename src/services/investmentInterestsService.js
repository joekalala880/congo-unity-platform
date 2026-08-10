import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "investmentInterests";

// Deterministic ID mirrors jobApplications' `jobId_applicantUid` pattern —
// dedupes so an investor can express interest in a given opportunity at
// most once.
function interestDocId(opportunityId, investorUid) {
  return `${opportunityId}_${investorUid}`;
}

export async function expressInterest(user, opportunity, message) {
  const id = interestDocId(opportunity.id, user.uid);
  await setDoc(doc(db, COLLECTION, id), {
    opportunityId: opportunity.id,
    opportunityOwnerId: opportunity.ownerUserId,
    investorUserId: user.uid,
    investorEmail: user.email,
    message,
    status: "new",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function listInterestsForOpportunity(opportunityId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("opportunityId", "==", opportunityId)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listInterestsForOwner(ownerUid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("opportunityOwnerId", "==", ownerUid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listMyInterests(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("investorUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function updateInterestStatus(interestId, status) {
  await updateDoc(doc(db, COLLECTION, interestId), {
    status,
    updatedAt: serverTimestamp(),
  });
}
