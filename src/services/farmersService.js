import {
  collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "farmers";

function generateFarmerId() {
  const year = new Date().getFullYear();
  const random = Math.floor(100000 + Math.random() * 900000);
  return `FARM-${year}-${random}`;
}

function buildFieldPayload(fields) {
  return {
    province: fields.province || "",
    territory: fields.territory || "",
    cityOrVillage: fields.cityOrVillage || "",
    farmType: fields.farmType || "crop_farming",
    crops: Array.isArray(fields.crops) ? fields.crops : [],
    livestock: Array.isArray(fields.livestock) ? fields.livestock : [],
    farmSize: Number(fields.farmSize) || 0,
    farmSizeUnit: fields.farmSizeUnit || "hectares",
  };
}

// Doc ID is a generated FARM-{year}-{6-digit} key (same collision-retry
// convention as businessRegistryService.js' registrationNumber), not the
// caller's uid — a citizen can register more than one farm.
export async function createFarmer(user, fields) {
  let farmerId = generateFarmerId();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const existing = await getDoc(doc(db, COLLECTION, farmerId));
    if (!existing.exists()) break;
    farmerId = generateFarmerId();
  }

  const payload = {
    farmerId,
    userId: user.uid,
    ...buildFieldPayload(fields),
    cooperativeId: null,
    verificationStatus: "pending",
    status: "active",
    reviewNotes: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, COLLECTION, farmerId), payload);
  return farmerId;
}

// Content-only update — verificationStatus/status/cooperativeId are never
// touched here (firestore.rules blocks an owner from changing them anyway).
export async function updateMyFarmer(farmerId, fields) {
  await updateDoc(doc(db, COLLECTION, farmerId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function getFarmer(farmerId) {
  const snap = await getDoc(doc(db, COLLECTION, farmerId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listMyFarmers(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("userId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Public directory — verified AND active only (mirrors the Legal Aid
// self-service pattern: unverified/suspended records never appear here).
export async function listPublicFarmers() {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("verificationStatus", "==", "verified"), where("status", "==", "active"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllFarmers() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listPendingFarmerVerifications() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("verificationStatus", "==", "pending")));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0));
}

export async function verifyFarmer(farmerId) {
  await updateDoc(doc(db, COLLECTION, farmerId), {
    verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp(),
  });
}

export async function rejectFarmer(farmerId, reviewNotes) {
  await updateDoc(doc(db, COLLECTION, farmerId), {
    verificationStatus: "rejected", reviewNotes: reviewNotes || "", updatedAt: serverTimestamp(),
  });
}

export async function setFarmerStatus(farmerId, status) {
  await updateDoc(doc(db, COLLECTION, farmerId), { status, updatedAt: serverTimestamp() });
}

// Deliberately returns ONLY display-safe fields, live-looked-up rather than
// copied — same "never duplicate PII" pattern as
// startupFounderLinksService.js' getPublicFounderSummary. congoleseProfiles
// doc IDs are the Auth uid (confirmed via Register.jsx), so this is a
// direct getDoc, not a query.
// Ministry/admin-only in practice — congoleseProfiles read access for a
// profile that isn't your own requires isMinistryStaff()/isAdmin() per
// firestore.rules, so this simply fails for anyone else. Used only to
// address a review-outcome notification to the farmer.
export async function getFarmerOwnerEmail(userId) {
  const snap = await getDoc(doc(db, "congoleseProfiles", userId));
  return snap.exists() ? snap.data().email || null : null;
}

export async function getFarmerOwnerSummary(userId) {
  const snap = await getDoc(doc(db, "congoleseProfiles", userId));
  if (!snap.exists()) return null;
  const data = snap.data();
  return {
    uid: userId,
    firstName: data.firstName || "",
    lastName: data.lastName || "",
    profileImageUrl: data.profileImageUrl || "",
  };
}
