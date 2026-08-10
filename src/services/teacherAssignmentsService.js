import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "teacherAssignments";

// Deterministic doc ID ({courseId}_{teacherUserId}) dedupes assignment,
// same pattern as courseRegistrations.
function assignmentIdFor(courseId, teacherUserId) {
  return `${courseId}_${teacherUserId}`;
}

export async function assignTeacherToCourse(staff, { teacherUserId, teacherName, course }) {
  const id = assignmentIdFor(course.id, teacherUserId);
  await setDoc(doc(db, COLLECTION, id), {
    teacherUserId,
    teacherName,
    courseId: course.id,
    courseName: course.name,
    schoolId: course.schoolId || "",
    schoolName: course.schoolName,
    status: "active",
    createdBy: staff.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function setAssignmentStatus(courseId, teacherUserId, status) {
  const id = assignmentIdFor(courseId, teacherUserId);
  await updateDoc(doc(db, COLLECTION, id), { status, updatedAt: serverTimestamp() });
}

export async function listMyAssignments(teacherUserId) {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("teacherUserId", "==", teacherUserId), where("status", "==", "active"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAssignmentsForCourse(courseId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("courseId", "==", courseId)));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Education ministry staff/admin only (per firestore.rules) — used for the
// Ministry Dashboard's aggregate counts.
export async function listAllAssignments() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
