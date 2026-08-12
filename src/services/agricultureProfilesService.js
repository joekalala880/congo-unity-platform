import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "agricultureProfiles";

export async function getMyAgricultureProfile(uid) {
  const snap = await getDoc(doc(db, COLLECTION, uid));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// merge:true — an owner's plain content edit must never silently clear an
// existing ministry `verified` flag (firestore.rules pins that field's
// value unchanged for owner writes; a non-merge overwrite would drop the
// key entirely and get rejected).
export async function saveMyAgricultureProfile(uid, fields) {
  await setDoc(doc(db, COLLECTION, uid), {
    name: fields.name,
    role: fields.role,
    description: fields.description || "",
    produceOrServices: fields.produceOrServices || "",
    province: fields.province || "",
    contactMethod: fields.contactMethod,
    status: "active",
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

export async function setAgricultureProfileActive(uid, active) {
  await updateDoc(doc(db, COLLECTION, uid), {
    status: active ? "active" : "inactive",
    updatedAt: serverTimestamp(),
  });
}

export async function listActiveAgricultureProfiles() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllAgricultureProfiles() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Agriculture-ministry-only in practice (firestore.rules blocks the owner
// from setting these).
export async function setAgricultureProfileVerified(uid, staffUser, verified) {
  await updateDoc(doc(db, COLLECTION, uid), {
    verified,
    verifiedBy: verified ? staffUser.uid : "",
    verifiedAt: verified ? serverTimestamp() : null,
    updatedAt: serverTimestamp(),
  });
}
