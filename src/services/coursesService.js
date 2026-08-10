import {
  addDoc,
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "courses";

function buildFieldPayload(fields) {
  return {
    name: fields.name || "",
    schoolId: fields.schoolId || "",
    schoolName: fields.schoolName || "",
    description: fields.description || "",
    capacity: Number.isFinite(fields.capacity) ? fields.capacity : 0,
  };
}

export async function createCourse(staff, fields) {
  const payload = {
    ...buildFieldPayload(fields),
    status: "active",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function updateCourse(courseId, fields) {
  await updateDoc(doc(db, COLLECTION, courseId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setCourseStatus(courseId, status) {
  await updateDoc(doc(db, COLLECTION, courseId), { status, updatedAt: serverTimestamp() });
}

// No full-text search backend — active courses are fetched once and
// filtered/sorted client-side, matching the pattern used across this app.
export async function listActiveCourses() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllCourses() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
