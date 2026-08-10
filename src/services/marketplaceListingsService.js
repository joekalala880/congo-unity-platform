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

const COLLECTION = "marketplaceListings";

function buildFieldPayload(fields) {
  return {
    title: fields.title || "",
    description: fields.description || "",
    category: fields.category || "agriculture",
    province: fields.province || "",
    price: fields.price || "",
    unit: fields.unit || "",
    quantity: fields.quantity || "",
    contactPreference: fields.contactPreference || "",
  };
}

export async function createListing(user, fields, { submitForApproval } = {}) {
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

export async function updateListingContent(listingId, fields) {
  await updateDoc(doc(db, COLLECTION, listingId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function submitListingForApproval(listingId) {
  await updateDoc(doc(db, COLLECTION, listingId), {
    status: "pending_approval",
    updatedAt: serverTimestamp(),
  });
}

export async function closeListing(listingId) {
  await updateDoc(doc(db, COLLECTION, listingId), {
    status: "closed",
    updatedAt: serverTimestamp(),
  });
}

export async function getListing(listingId) {
  const snap = await getDoc(doc(db, COLLECTION, listingId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// No full-text search backend — approved listings are fetched once and
// filtered/searched/sorted client-side, same pattern as Businesses.jsx.
export async function listApprovedListings() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "approved")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyListings(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listAllListings() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
