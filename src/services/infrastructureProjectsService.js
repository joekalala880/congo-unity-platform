import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "infrastructureProjects";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    description: fields.description || "",
    province: fields.province || "",
    territory: fields.territory || "",
    infrastructureType: fields.infrastructureType || "road",
    responsibleAuthority: fields.responsibleAuthority || "",
    contractorName: fields.contractorName || "",
    startDate: fields.startDate || "",
    expectedCompletionDate: fields.expectedCompletionDate || "",
    actualCompletionDate: fields.actualCompletionDate || "",
    stage: fields.stage || "proposed",
    budgetAmount: fields.budgetAuthorized ? fields.budgetAmount || "" : "",
    budgetAuthorized: !!fields.budgetAuthorized,
    progressPercentage: Number.isFinite(fields.progressPercentage) ? fields.progressPercentage : 0,
    photos: Array.isArray(fields.photos) ? fields.photos : [],
    publicUpdates: Array.isArray(fields.publicUpdates) ? fields.publicUpdates : [],
    isPrototype: fields.isPrototype !== false,
    published: !!fields.published,
  };
}

export async function createInfrastructureProject(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateInfrastructureProject(projectId, fields) {
  await updateDoc(doc(db, COLLECTION, projectId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function addProjectPublicUpdate(projectId, currentUpdates, message) {
  const publicUpdates = [...(currentUpdates || []), { date: new Date().toISOString().slice(0, 10), message }];
  await updateDoc(doc(db, COLLECTION, projectId), { publicUpdates, updatedAt: serverTimestamp() });
}

export async function getInfrastructureProject(projectId) {
  const snap = await getDoc(doc(db, COLLECTION, projectId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listPublicInfrastructureProjects() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("published", "==", true)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllInfrastructureProjects() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
