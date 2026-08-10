import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";
import { createNotification } from "./notificationService";

const OPPORTUNITIES = "procurementOpportunities";
const INTERESTS = "procurementInterests";

function buildOpportunityPayload(fields) {
  return {
    title: fields.title || "",
    description: fields.description || "",
    category: fields.category || "goods",
    province: fields.province || "",
    budget: fields.budget || "",
    deadline: fields.deadline || "",
    requirements: fields.requirements || "",
  };
}

export async function createOpportunity(staffUser, ministryCode, fields, { publish } = {}) {
  const payload = {
    ...buildOpportunityPayload(fields),
    ministryCode,
    status: publish ? "published" : "draft",
    createdBy: staffUser.uid,
    createdByName: staffUser.displayName || staffUser.email || "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, OPPORTUNITIES), payload);
  return ref.id;
}

export async function updateOpportunityStatus(opportunityId, status) {
  await updateDoc(doc(db, OPPORTUNITIES, opportunityId), {
    status,
    updatedAt: serverTimestamp(),
  });
}

export async function getOpportunity(opportunityId) {
  const snap = await getDoc(doc(db, OPPORTUNITIES, opportunityId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — published opportunities are fetched once
// and filtered/searched/sorted client-side, same pattern as Businesses.jsx.
export async function listPublishedOpportunities() {
  const snapshot = await getDocs(query(collection(db, OPPORTUNITIES), where("status", "==", "published")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listOpportunitiesForMinistry(ministryCode) {
  const snapshot = await getDocs(query(collection(db, OPPORTUNITIES), where("ministryCode", "==", ministryCode)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Deterministic ID (opportunityId_registrationNumber) dedupes so one
// verified business registration can express interest at most once per
// opportunity — mirrors jobApplications'/investmentInterests' pattern.
function interestDocId(opportunityId, registrationNumber) {
  return `${opportunityId}_${registrationNumber}`;
}

export async function expressInterest(user, opportunity, registration, message) {
  const id = interestDocId(opportunity.id, registration.registrationNumber);
  await setDoc(doc(db, INTERESTS, id), {
    opportunityId: opportunity.id,
    ministryCode: opportunity.ministryCode,
    registrationNumber: registration.registrationNumber,
    businessName: registration.businessName,
    businessOwnerUserId: user.uid,
    businessOwnerEmail: user.email,
    message,
    status: "new",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function listInterestsForOpportunity(opportunityId) {
  const snapshot = await getDocs(query(collection(db, INTERESTS), where("opportunityId", "==", opportunityId)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listMyProcurementInterests(uid) {
  const snapshot = await getDocs(query(collection(db, INTERESTS), where("businessOwnerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function updateInterestStatus(staffUser, interest, status) {
  await updateDoc(doc(db, INTERESTS, interest.id), {
    status,
    updatedAt: serverTimestamp(),
  });

  await createNotification({
    to: interest.businessOwnerEmail,
    from: staffUser.displayName || staffUser.email,
    fromUserId: staffUser.uid,
    type: "Procurement Interest Update",
    message: `${interest.businessName}'s interest in a procurement opportunity is now ${status}.`,
    relatedRoute: "/my-procurement-interests",
  });
}
