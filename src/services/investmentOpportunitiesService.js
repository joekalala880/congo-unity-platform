import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "investmentOpportunities";

function buildFieldPayload(fields) {
  return {
    title: fields.title || "",
    description: fields.description || "",
    industry: fields.industry || "",
    province: fields.province || "",
    fundingType: fields.fundingType || "equity",
    amountSought: fields.amountSought || "",
    useOfFunds: fields.useOfFunds || "",
    contactPreference: fields.contactPreference || "",
  };
}

export async function createOpportunity(user, fields, { submitForApproval } = {}) {
  const payload = {
    ...buildFieldPayload(fields),
    ownerUserId: user.uid,
    ownerEmail: user.email,
    status: submitForApproval ? "pending_approval" : "draft",
    adminMessage: "",
    featured: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateOpportunityContent(opportunityId, fields) {
  await updateDoc(doc(db, COLLECTION, opportunityId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function submitOpportunityForApproval(opportunityId) {
  await updateDoc(doc(db, COLLECTION, opportunityId), {
    status: "pending_approval",
    updatedAt: serverTimestamp(),
  });
}

export async function closeOpportunity(opportunityId) {
  await updateDoc(doc(db, COLLECTION, opportunityId), {
    status: "closed",
    updatedAt: serverTimestamp(),
  });
}

export async function getOpportunity(opportunityId) {
  const snap = await getDoc(doc(db, COLLECTION, opportunityId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — approved opportunities are fetched once
// and filtered/searched/sorted client-side, same pattern as Businesses.jsx.
export async function listApprovedOpportunities() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "approved")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyOpportunities(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listAllOpportunities() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
