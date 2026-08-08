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

const COLLECTION = "medicalAppointments";

export async function bookAppointment(user, fields) {
  const payload = {
    citizenUserId: user.uid,
    hospitalId: fields.hospitalId || "",
    hospitalName: fields.hospitalName || "",
    professionalId: fields.professionalId || "",
    professionalName: fields.professionalName || "",
    reason: fields.reason || "",
    preferredDate: fields.preferredDate || "",
    preferredTime: fields.preferredTime || "",
    status: "requested",
    staffNotes: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const ref = await addDoc(collection(db, COLLECTION), payload);
  return ref.id;
}

export async function cancelMyAppointment(appointmentId) {
  await updateDoc(doc(db, COLLECTION, appointmentId), { status: "cancelled", updatedAt: serverTimestamp() });
}

export async function listMyAppointments(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("citizenUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// ---------- Staff ----------

export async function listAllAppointments() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function confirmAppointment(appointmentId) {
  await updateDoc(doc(db, COLLECTION, appointmentId), { status: "confirmed", updatedAt: serverTimestamp() });
}

export async function rescheduleAppointment(appointmentId, { preferredDate, preferredTime, staffNotes }) {
  await updateDoc(doc(db, COLLECTION, appointmentId), {
    status: "rescheduled",
    preferredDate,
    preferredTime: preferredTime || "",
    staffNotes: staffNotes || "",
    updatedAt: serverTimestamp(),
  });
}

export async function cancelAppointmentAsStaff(appointmentId, staffNotes) {
  await updateDoc(doc(db, COLLECTION, appointmentId), {
    status: "cancelled",
    staffNotes: staffNotes || "",
    updatedAt: serverTimestamp(),
  });
}

export async function recordAttendance(appointmentId, attended) {
  await updateDoc(doc(db, COLLECTION, appointmentId), {
    status: attended ? "completed" : "no_show",
    updatedAt: serverTimestamp(),
  });
}
