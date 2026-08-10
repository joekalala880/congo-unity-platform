import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "agriculturalOpportunities";

export async function createAgriculturalOpportunity(adminUser, fields) {
  await addDoc(collection(db, COLLECTION), {
    opportunityType: fields.opportunityType,
    name: fields.name,
    description: fields.description || "",
    organization: fields.organization || "",
    province: fields.province || "",
    applicationUrl: fields.applicationUrl || "",
    status: "active",
    createdBy: adminUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function setAgriculturalOpportunityActive(opportunityId, active) {
  await updateDoc(doc(db, COLLECTION, opportunityId), {
    status: active ? "active" : "inactive",
    updatedAt: serverTimestamp(),
  });
}

export async function listActiveAgriculturalOpportunities() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllAgriculturalOpportunities() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
