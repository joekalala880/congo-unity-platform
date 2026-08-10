import { addDoc, collection, deleteDoc, doc, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "courseAnnouncements";

export async function postAnnouncement(teacher, course, { title, message }) {
  await addDoc(collection(db, COLLECTION), {
    teacherUserId: teacher.uid,
    teacherName: teacher.name || "",
    courseId: course.courseId || course.id,
    courseName: course.courseName || course.name,
    title,
    message,
    createdAt: serverTimestamp(),
  });
}

export async function deleteAnnouncement(announcementId) {
  await deleteDoc(doc(db, COLLECTION, announcementId));
}

export async function listAnnouncementsForCourse(courseId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("courseId", "==", courseId)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
