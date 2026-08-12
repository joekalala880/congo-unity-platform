import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "farmPropertyLinks";

// Self-service — caller must actually own both the farm record and the
// referenced Property Registry parcel (firestore.rules verifies this via
// get(), not this client code).
export async function linkOwnedProperty(user, farmerId, parcelId, farmUseMetadata) {
  const payload = {
    farmerId, cooperativeId: null, parcelId,
    relationshipType: "owner", status: "active",
    farmUseMetadata: farmUseMetadata || "",
    linkedBy: user.uid,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

// Staff-only (Agriculture ministry or Property Registry officers) —
// asserts an authorized_manager/lessee relationship that Property Registry
// itself has no concept of.
export async function linkAuthorizedRelationship(staffUser, { farmerId, cooperativeId, parcelId, relationshipType, farmUseMetadata }) {
  const payload = {
    farmerId: farmerId || null,
    cooperativeId: cooperativeId || null,
    parcelId, relationshipType, status: "active",
    farmUseMetadata: farmUseMetadata || "",
    linkedBy: staffUser.uid,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function revokeFarmPropertyLink(linkId) {
  await updateDoc(doc(db, COLLECTION, linkId), { status: "revoked", updatedAt: serverTimestamp() });
}

export async function listLinksForFarmer(farmerId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("farmerId", "==", farmerId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listLinksForCooperative(cooperativeId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("cooperativeId", "==", cooperativeId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
