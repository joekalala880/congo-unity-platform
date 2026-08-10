import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  serverTimestamp,
  updateDoc,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "governmentAnnouncements";

// Public read (see firestore.rules) — anyone can list announcements,
// signed in or not. Write is isGovSupervisorOrAdmin()-only. Deliberately a
// separate collection from `news` (see the rules comment on
// governmentAnnouncements for why), so this file has no overlap with
// CongoNews.jsx/CreateNews.jsx's logic.
export async function listAnnouncements() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0);
    });
}

export async function createAnnouncement(staffUser, fields) {
  if (!fields.title?.trim()) throw new Error("Title is required.");
  if (!fields.body?.trim()) throw new Error("Body is required.");

  const ref = await addDoc(collection(db, COLLECTION), {
    title: fields.title.trim(),
    body: fields.body.trim(),
    authorId: staffUser.uid,
    authorEmail: staffUser.email || "",
    pinned: !!fields.pinned,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function updateAnnouncement(announcementId, fields) {
  await updateDoc(doc(db, COLLECTION, announcementId), {
    title: fields.title.trim(),
    body: fields.body.trim(),
    pinned: !!fields.pinned,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteAnnouncement(announcementId) {
  await deleteDoc(doc(db, COLLECTION, announcementId));
}
