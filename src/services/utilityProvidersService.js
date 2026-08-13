import { addDoc, collection, doc, deleteDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "utilityProviders";

function buildFieldPayload(fields) {
  return {
    providerType: fields.providerType || "electricity_provider",
    name: fields.name || "",
    description: fields.description || "",
    province: fields.province || "",
    city: fields.city || "",
    serviceArea: fields.serviceArea || "",
    phone: fields.phone || "",
    email: fields.email || "",
    website: fields.website || "",
  };
}

export async function createUtilityProvider(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    isActive: true,
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateUtilityProvider(providerId, fields) {
  await updateDoc(doc(db, COLLECTION, providerId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setUtilityProviderActive(providerId, isActive) {
  await updateDoc(doc(db, COLLECTION, providerId), { isActive, updatedAt: serverTimestamp() });
}

export async function deleteUtilityProvider(providerId) {
  await deleteDoc(doc(db, COLLECTION, providerId));
}

export async function listActiveUtilityProviders() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("isActive", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllUtilityProviders() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
