import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "agriculturalOpportunities";

export async function createAgriculturalOpportunity(staffUser, fields) {
  await addDoc(collection(db, COLLECTION), {
    opportunityType: fields.opportunityType,
    name: fields.name,
    description: fields.description || "",
    organization: fields.organization || "",
    province: fields.province || "",
    eligibility: fields.eligibility || "",
    deadline: fields.deadline || "",
    amount: fields.amount || "",
    applicationUrl: fields.applicationUrl || "",
    status: "active",
    createdBy: staffUser.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function updateAgriculturalOpportunity(opportunityId, fields) {
  await updateDoc(doc(db, COLLECTION, opportunityId), {
    opportunityType: fields.opportunityType,
    name: fields.name,
    description: fields.description || "",
    organization: fields.organization || "",
    province: fields.province || "",
    eligibility: fields.eligibility || "",
    deadline: fields.deadline || "",
    amount: fields.amount || "",
    applicationUrl: fields.applicationUrl || "",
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
