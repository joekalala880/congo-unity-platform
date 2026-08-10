import { doc, getDoc, getDocs, collection, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "mentors";

// Doc ID == the mentor's own uid, same one-to-one self-profile pattern as
// patientProfiles/studentProfiles — no approval workflow, admin can
// deactivate an abusive/fake entry.
export async function getMyMentorProfile(uid) {
  const snap = await getDoc(doc(db, COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

export async function saveMyMentorProfile(uid, fields) {
  await setDoc(doc(db, COLLECTION, uid), {
    name: fields.name || "",
    expertise: fields.expertise || "",
    bio: fields.bio || "",
    contactMethod: fields.contactMethod || "",
    status: "active",
    updatedAt: serverTimestamp(),
  });
}

export async function setMentorActive(uid, isActiveStatus) {
  await updateDoc(doc(db, COLLECTION, uid), { status: isActiveStatus ? "active" : "inactive", updatedAt: serverTimestamp() });
}

export async function listActiveMentors() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
