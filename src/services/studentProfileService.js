import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "studentProfiles";

// Doc ID == the student's own uid, same one-to-one pattern as
// congoleseProfiles/patientProfiles. Strictly self+admin readable per
// firestore.rules — never broadly public.
export async function getMyStudentProfile(uid) {
  const snap = await getDoc(doc(db, COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

export async function saveMyStudentProfile(uid, fields) {
  await setDoc(doc(db, COLLECTION, uid), {
    schoolId: fields.schoolId || "",
    schoolName: fields.schoolName || "",
    gradeLevel: fields.gradeLevel || "",
    guardianName: fields.guardianName || "",
    guardianContact: fields.guardianContact || "",
    updatedAt: serverTimestamp(),
  });
}
