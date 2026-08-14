import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "supportTickets";

export async function createTicket(user, { category, severity, subject, description }) {
  const ref = await addDoc(collection(db, COLLECTION), {
    userId: user.uid,
    userEmail: user.email,
    category,
    severity,
    subject: subject.trim(),
    description: description.trim(),
    status: "open",
    assignedTo: null,
    assignedToName: null,
    responses: [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return ref.id;
}

export async function listMyTickets(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("userId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Support staff/admin — no status filter narrows to a manageable working
// set client-side; a real high-volume deployment would want a composite
// index per status instead of this single unfiltered read (see V12.0
// final report's index-audit findings for the same pattern elsewhere).
export async function listAllTickets() {
  const snapshot = await getDocs(query(collection(db, COLLECTION), orderBy("createdAt", "desc")));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getTicket(ticketId) {
  const snap = await getDoc(doc(db, COLLECTION, ticketId));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

// Firestore's serverTimestamp() sentinel is not allowed inside array
// elements — each response's createdAt is a client Timestamp instead, per
// firestore.rules' isValidTicketResponseAppend() comment.
function buildResponse({ authorId, authorName, authorRole, message }) {
  return { authorId, authorName, authorRole, message: message.trim(), createdAt: Timestamp.now() };
}

export async function addCitizenResponse(ticketId, user, message) {
  const current = await getTicket(ticketId);
  if (!current) throw new Error("Ticket not found.");
  const responses = [
    ...(current.responses || []),
    buildResponse({ authorId: user.uid, authorName: user.email, authorRole: "citizen", message }),
  ];
  await updateDoc(doc(db, COLLECTION, ticketId), { responses, updatedAt: serverTimestamp() });
}

export async function addStaffResponse(ticketId, staffUser, staffName, message) {
  const current = await getTicket(ticketId);
  if (!current) throw new Error("Ticket not found.");
  const responses = [
    ...(current.responses || []),
    buildResponse({ authorId: staffUser.uid, authorName: staffName, authorRole: "support", message }),
  ];
  await updateDoc(doc(db, COLLECTION, ticketId), {
    responses,
    status: current.status === "open" ? "in_progress" : current.status,
    updatedAt: serverTimestamp(),
  });
}

export async function assignTicket(ticketId, staffUser, staffName) {
  await updateDoc(doc(db, COLLECTION, ticketId), {
    assignedTo: staffUser.uid,
    assignedToName: staffName,
    status: "assigned",
    updatedAt: serverTimestamp(),
  });
}

export async function setTicketStatus(ticketId, status) {
  await updateDoc(doc(db, COLLECTION, ticketId), { status, updatedAt: serverTimestamp() });
}
