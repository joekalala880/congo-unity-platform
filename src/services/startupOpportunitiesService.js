import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "startupOpportunities";

function buildFieldPayload(fields) {
  return {
    opportunityType: fields.opportunityType || "",
    name: fields.name || "",
    description: fields.description || "",
    organization: fields.organization || "",
    province: fields.province || "",
    deadline: fields.deadline || "",
    applicationUrl: fields.applicationUrl || "",
  };
}

export async function createOpportunity(admin, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    status: "active",
    createdBy: admin.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateOpportunity(opportunityId, fields) {
  await updateDoc(doc(db, COLLECTION, opportunityId), { ...buildFieldPayload(fields), updatedAt: serverTimestamp() });
}

export async function setOpportunityActive(opportunityId, isActiveStatus) {
  await updateDoc(doc(db, COLLECTION, opportunityId), { status: isActiveStatus ? "active" : "inactive", updatedAt: serverTimestamp() });
}

export async function listActiveOpportunities() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllOpportunities() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
