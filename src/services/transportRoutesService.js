import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "transportRoutes";

function buildFieldPayload(fields) {
  return {
    mode: fields.mode || "bus",
    operatorId: fields.operatorId || "",
    routeName: fields.routeName || "",
    origin: fields.origin || "",
    destination: fields.destination || "",
    stops: Array.isArray(fields.stops) ? fields.stops : [],
    scheduleInfo: fields.scheduleInfo || "",
    scheduleVerified: !!fields.scheduleVerified,
    contactInfo: fields.contactInfo || "",
    province: fields.province || "",
  };
}

export async function createTransportRoute(staff, fields) {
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

export async function updateTransportRoute(routeId, fields) {
  await updateDoc(doc(db, COLLECTION, routeId), {
    ...buildFieldPayload(fields),
    updatedAt: serverTimestamp(),
  });
}

export async function setTransportRouteStatus(routeId, status) {
  await updateDoc(doc(db, COLLECTION, routeId), { status, updatedAt: serverTimestamp() });
}

export async function listActiveTransportRoutes() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("status", "==", "active")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function listAllTransportRoutes() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
