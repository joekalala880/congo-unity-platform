import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "appointments";

const APPOINTMENT_STATUSES = ["scheduled", "completed", "cancelled", "no_show"];

export const APPOINTMENT_STATUS_LABELS = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No-Show",
};

// Built during the National Citizen Portal pass as read-only; the Embassy &
// Government Portal pass adds the write side below (create/update/cancel),
// gated in firestore.rules to isGovStaff() — see the appointments match
// block's comment for why scheduling is treated as officer-level day-to-day
// work rather than a supervisor-gated final decision.
export async function listMyAppointments(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("citizenUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.scheduledAt?.toMillis?.() || 0) - (b.scheduledAt?.toMillis?.() || 0));
}

export function upcomingAppointments(appointments) {
  const now = Date.now();
  return appointments.filter((a) => a.status === "scheduled" && (a.scheduledAt?.toMillis?.() || 0) >= now);
}

// Gov-staff-facing: the whole queue, not just one citizen's. There's no
// free-text search index on this collection (small volume, same tradeoff
// AdminDocumentLookup.jsx already accepts for congoleseProfiles), so this
// fetches everything and the page sorts/filters client-side.
export async function listAllAppointments() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.scheduledAt?.toMillis?.() || 0) - (b.scheduledAt?.toMillis?.() || 0));
}

// Best-effort notification to the citizen — mirrors
// serviceApplicationsService.js's notifySubmissionReceived pattern. Never
// blocks the actual appointment write on failure.
async function notifyCitizen(citizenEmail, staffUser, { type, message, relatedRoute }) {
  try {
    await addDoc(collection(db, "notifications"), {
      to: citizenEmail,
      from: "Congo Unity — Embassy Services",
      fromUserId: staffUser.uid,
      type,
      message,
      relatedRoute,
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to create appointment notification:", err);
  }
}

// citizen = { userId, citizenId, email } picked from the citizen search UI.
export async function createAppointment(staffUser, citizen, fields) {
  if (!citizen?.userId || !citizen?.citizenId) {
    throw new Error("A citizen must be selected before scheduling an appointment.");
  }
  if (!fields.title?.trim()) {
    throw new Error("Title is required.");
  }
  if (!fields.scheduledAt) {
    throw new Error("Date and time are required.");
  }

  const payload = {
    citizenUserId: citizen.userId,
    citizenId: citizen.citizenId,
    title: fields.title.trim(),
    location: fields.location?.trim() || "",
    scheduledAt: fields.scheduledAt,
    status: "scheduled",
    notes: fields.notes?.trim() || "",
    createdAt: serverTimestamp(),
    createdBy: staffUser.uid,
    updatedAt: serverTimestamp(),
  };
  if (fields.serviceType) payload.serviceType = fields.serviceType;

  const ref = await addDoc(collection(db, COLLECTION), payload);

  if (citizen.email) {
    await notifyCitizen(citizen.email, staffUser, {
      type: "Appointment Scheduled",
      message: `An appointment has been scheduled: "${payload.title}".`,
      relatedRoute: "/appointments",
    });
  }

  return ref.id;
}

export async function rescheduleAppointment(staffUser, appointment, fields, citizenEmail) {
  await updateDoc(doc(db, COLLECTION, appointment.id), {
    title: fields.title?.trim() || appointment.title,
    location: fields.location?.trim() ?? appointment.location ?? "",
    scheduledAt: fields.scheduledAt || appointment.scheduledAt,
    notes: fields.notes?.trim() ?? appointment.notes ?? "",
    status: "scheduled",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });

  if (citizenEmail) {
    await notifyCitizen(citizenEmail, staffUser, {
      type: "Appointment Rescheduled",
      message: `Your appointment "${appointment.title}" has been rescheduled.`,
      relatedRoute: "/appointments",
    });
  }
}

export async function setAppointmentStatus(staffUser, appointment, status, citizenEmail) {
  if (!APPOINTMENT_STATUSES.includes(status)) {
    throw new Error(`Unknown appointment status: ${status}`);
  }
  await updateDoc(doc(db, COLLECTION, appointment.id), {
    status,
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });

  if (citizenEmail && (status === "cancelled" || status === "completed")) {
    await notifyCitizen(citizenEmail, staffUser, {
      type: status === "cancelled" ? "Appointment Cancelled" : "Appointment Completed",
      message:
        status === "cancelled"
          ? `Your appointment "${appointment.title}" has been cancelled.`
          : `Your appointment "${appointment.title}" is complete.`,
      relatedRoute: "/appointments",
    });
  }
}

// Full-admin-only per firestore.rules (destructive) — the page must hide
// this control for officer/supervisor tiers, not just rely on the rule.
export async function deleteAppointment(appointmentId) {
  await deleteDoc(doc(db, COLLECTION, appointmentId));
}
