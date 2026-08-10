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

const COLLECTION = "marketplaceInquiries";

// Deterministic ID mirrors investmentInterests' `opportunityId_uid`
// pattern — dedupes so a buyer can inquire about a given listing at
// most once.
function inquiryDocId(listingId, buyerUid) {
  return `${listingId}_${buyerUid}`;
}

export async function sendInquiry(user, listing, message) {
  const id = inquiryDocId(listing.id, user.uid);
  await setDoc(doc(db, COLLECTION, id), {
    listingId: listing.id,
    listingOwnerId: listing.ownerUserId,
    buyerUserId: user.uid,
    buyerEmail: user.email,
    message,
    status: "new",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function listInquiriesForListing(listingId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("listingId", "==", listingId)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listMyInquiries(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("buyerUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function updateInquiryStatus(inquiryId, status) {
  await updateDoc(doc(db, COLLECTION, inquiryId), {
    status,
    updatedAt: serverTimestamp(),
  });
}
