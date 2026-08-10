import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "courseRegistrations";

// Deterministic doc ID ({courseId}_{uid}) dedupes registration, same
// pattern as businessReviews — a student can't double-register.
function registrationIdFor(courseId, uid) {
  return `${courseId}_${uid}`;
}

export async function registerForCourse(user, course) {
  const id = registrationIdFor(course.id, user.uid);
  await setDoc(doc(db, COLLECTION, id), {
    studentUserId: user.uid,
    courseId: course.id,
    courseName: course.name,
    schoolName: course.schoolName,
    status: "registered",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function dropCourse(courseId, uid) {
  const id = registrationIdFor(courseId, uid);
  await updateDoc(doc(db, COLLECTION, id), { status: "dropped", updatedAt: serverTimestamp() });
}

export async function listMyRegistrations(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("studentUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
