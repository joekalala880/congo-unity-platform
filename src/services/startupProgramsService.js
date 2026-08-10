import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "startupPrograms";

function buildFieldPayload(fields) {
  return {
    programType: fields.programType || "",
    name: fields.name || "",
    description: fields.description || "",
    organization: fields.organization || "",
    province: fields.province || "",
    website: fields.website || "",
    applicationUrl: fields.applicationUrl || "",
  };
}

export async function createProgram(admin, fields) {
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

export async function updateProgram(programId, fields) {
  await updateDoc(doc(db, COLLECTION, programId), { ...buildFieldPayload(fields), updatedAt: serverTimestamp() });
}

export async function setProgramActive(programId, isActiveStatus) {
  await updateDoc(doc(db, COLLECTION, programId), { status: isActiveStatus ? "active" : "inactive", updatedAt: serverTimestamp() });
}

export async function listActivePrograms() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllPrograms() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
