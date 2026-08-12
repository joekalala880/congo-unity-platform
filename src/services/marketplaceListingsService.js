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

// Agriculture-specific fields (V8.0 Phases 4/6) are only ever included when
// the caller passes a category of 'agriculture' — every other category's
// listings never see these keys at all, so this stays a no-op for the
// existing non-agriculture marketplace flows.
function buildFieldPayload(fields) {
  const payload = {
    title: fields.title || "",
    description: fields.description || "",
    category: fields.category || "agriculture",
    province: fields.province || "",
    price: fields.price || "",
    unit: fields.unit || "",
    quantity: fields.quantity || "",
    contactPreference: fields.contactPreference || "",
  };
  if (payload.category === "agriculture") {
    payload.agricultureCategory = fields.agricultureCategory || "produce";
    payload.variety = fields.variety || "";
    payload.harvestDate = fields.harvestDate || "";
    payload.availableFrom = fields.availableFrom || "";
    payload.availableUntil = fields.availableUntil || "";
    payload.availabilityStatus = fields.availabilityStatus || "available";
    payload.photos = Array.isArray(fields.photos) ? fields.photos : [];
  }
  return payload;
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

// V8.0 Agriculture Marketplace / Crop-Produce Listings — same collection,
// filtered to category 'agriculture' (query-constrained on `status`, same
// safety reasoning as listApprovedListings — the read rule's public branch
// depends on `status`, so the query must constrain that field).
export async function listApprovedAgricultureListings() {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("status", "==", "approved"), where("category", "==", "agriculture"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listMyListings(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Produce availability (V8.0 Phase 6) — separate from the moderation
// `status` above; only usable once a listing is 'approved' (firestore.rules
// enforces this and blocks 'suspended', a moderation-only value).
export async function setListingAvailabilityStatus(listingId, availabilityStatus) {
  await updateDoc(doc(db, COLLECTION, listingId), { availabilityStatus, updatedAt: serverTimestamp() });
}

export async function listAllListings() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
