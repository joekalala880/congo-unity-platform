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

const COLLECTION = "startups";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    tagline: fields.tagline || "",
    description: fields.description || "",
    industry: fields.industry || "",
    province: fields.province || "",
    city: fields.city || "",
    stage: fields.stage || "idea",
    founders: fields.founders || [],
    website: fields.website || "",
    logoUrl: fields.logoUrl || "",
    teamSize: Number(fields.teamSize) || 0,
    foundedYear: Number(fields.foundedYear) || 0,
  };
}

// businessRegistrationNumber is only ever set at creation time (immutable
// after — see firestore.rules) since it's the tie to an official
// businessRegistry record, not day-to-day editable content.
export async function createStartup(user, fields, { submitForApproval } = {}) {
  const payload = {
    ...buildFieldPayload(fields),
    ownerUserId: user.uid,
    ownerEmail: user.email,
    businessRegistrationNumber: fields.businessRegistrationNumber || "",
    status: submitForApproval ? "pending_approval" : "draft",
    adminMessage: "",
    featured: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateStartupContent(startupId, fields) {
  await updateDoc(doc(db, COLLECTION, startupId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function submitStartupForApproval(startupId) {
  await updateDoc(doc(db, COLLECTION, startupId), {
    status: "pending_approval",
    updatedAt: serverTimestamp(),
  });
}

export async function closeStartup(startupId) {
  await updateDoc(doc(db, COLLECTION, startupId), {
    status: "closed",
    updatedAt: serverTimestamp(),
  });
}

export async function getStartup(startupId) {
  const snap = await getDoc(doc(db, COLLECTION, startupId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — approved startups are fetched once and
// filtered/searched/sorted client-side, same pattern as Businesses.jsx.
export async function listApprovedStartups() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "approved")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyStartups(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listAllStartups() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
