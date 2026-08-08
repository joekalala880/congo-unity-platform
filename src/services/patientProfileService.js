import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "patientProfiles";

// Doc ID == the patient's own uid, same one-to-one pattern as
// congoleseProfiles. Strictly self+admin readable per firestore.rules —
// never broadly public, unlike almost everything else in this app.
export async function getMyPatientProfile(uid) {
  const snap = await getDoc(doc(db, COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

export async function saveMyPatientProfile(uid, fields) {
  await setDoc(doc(db, COLLECTION, uid), {
    bloodType: fields.bloodType || "Unknown",
    allergies: fields.allergies || "",
    chronicConditions: fields.chronicConditions || "",
    emergencyContacts: fields.emergencyContacts || [],
    updatedAt: serverTimestamp(),
  });
}
