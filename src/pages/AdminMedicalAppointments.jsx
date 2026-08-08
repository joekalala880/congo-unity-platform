import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { createNotification } from "../services/notificationService";
import {
  cancelAppointmentAsStaff,
  confirmAppointment,
  listAllAppointments,
  recordAttendance,
  rescheduleAppointment,
} from "../services/medicalAppointmentsService";
import { APPOINTMENT_STATUS_LABELS, appointmentStatusBadgeSuffix } from "../services/healthTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

async function getCitizenEmail(uid) {
  try {
    const snap = await getDoc(doc(db, "congoleseProfiles", uid));
    return snap.exists() ? snap.data().email : null;
  } catch (err) {
    console.error("Failed to load citizen profile:", err);
    return null;
  }
}

function AdminMedicalAppointments() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listAllAppointments();
      setAppointments(data);
    } catch (err) {
      console.error("Failed to load appointments:", err);
      setError("We couldn't load appointments right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  // Best-effort: notification creation is gated by isGovStaff()/
  // isAnyRegistryStaff() in firestore.rules, so a health ministry staffer
  // who isn't also a super admin may not have permission yet — the
  // appointment status change itself always succeeds regardless, this is
  // just a courtesy ping.
  const notifyCitizen = async (citizenUserId, message) => {
    const email = await getCitizenEmail(citizenUserId);
    if (!email) return;
    try {
      await createNotification({
        to: email,
        from: "Congo Unity Health Ministry",
        fromUserId: staff.uid,
        type: "Health Appointment Update",
        message,
        relatedRoute: "/health/appointments",
      });
    } catch (err) {
      console.error("Failed to notify citizen (may lack notification permission):", err);
    }
  };

  const pending = appointments.filter((a) => a.status === "requested");
  const upcoming = appointments.filter((a) => ["confirmed", "rescheduled"].includes(a.status));
  const past = appointments.filter((a) => ["completed", "no_show", "cancelled"].includes(a.status));

  const confirm = async (appt) => {
    setBusyId(appt.id);
    try {
      await confirmAppointment(appt.id);
      await loadAll();
    } catch (err) {
      console.error("Failed to confirm appointment:", err);
      setError("Couldn't confirm this appointment. Please try again.");
    } finally {
      setBusyId(null);
    }
    await notifyCitizen(appt.citizenUserId, `Your appointment at ${appt.hospitalName} on ${appt.preferredDate} was confirmed.`);
  };

  const reschedule = async (appt) => {
    const newDate = window.prompt("New date (YYYY-MM-DD)?", appt.preferredDate);
    if (newDate === null || !newDate.trim()) return;
    const newTime = window.prompt("New time (optional)?", appt.preferredTime || "") || "";
    const notes = window.prompt("Note for the patient (optional)?", "") || "";
    setBusyId(appt.id);
    try {
      await rescheduleAppointment(appt.id, { preferredDate: newDate.trim(), preferredTime: newTime, staffNotes: notes });
      await loadAll();
    } catch (err) {
      console.error("Failed to reschedule appointment:", err);
      setError("Couldn't reschedule this appointment. Please try again.");
    } finally {
      setBusyId(null);
    }
    await notifyCitizen(appt.citizenUserId, `Your appointment at ${appt.hospitalName} was rescheduled to ${newDate.trim()}.`);
  };

  const cancelAsStaff = async (appt) => {
    const notes = window.prompt("Reason for cancelling (optional)?", "") || "";
    setBusyId(appt.id);
    try {
      await cancelAppointmentAsStaff(appt.id, notes);
      await loadAll();
    } catch (err) {
      console.error("Failed to cancel appointment:", err);
      setError("Couldn't cancel this appointment. Please try again.");
    } finally {
      setBusyId(null);
    }
    await notifyCitizen(appt.citizenUserId, `Your appointment at ${appt.hospitalName} was cancelled.${notes ? ` Reason: ${notes}` : ""}`);
  };

  const markAttendance = async (appt, attended) => {
    setBusyId(appt.id);
    try {
      await recordAttendance(appt.id, attended);
      await loadAll();
    } catch (err) {
      console.error("Failed to record attendance:", err);
      setError("Couldn't update this appointment. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "health" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Ministry of Health staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Medical Appointments Administration</h1>
        <p>Confirm, reschedule, cancel, and record attendance for citizen-booked appointments.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Requests</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No pending appointment requests.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((appt) => (
                  <div className="admcrisis-row" key={appt.id}>
                    <div className="admcrisis-row-title">
                      <strong>{appt.hospitalName}</strong>
                      <span>{appt.preferredDate} {appt.preferredTime && `· ${appt.preferredTime}`} {appt.professionalName && `· ${appt.professionalName}`}</span>
                    </div>
                    <p>{appt.reason}</p>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === appt.id} onClick={() => confirm(appt)}>Confirm</button>
                      <button type="button" disabled={busyId === appt.id} onClick={() => reschedule(appt)}>Reschedule</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === appt.id} onClick={() => cancelAsStaff(appt)}>Cancel</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Upcoming</h2>
            {upcoming.length === 0 ? (
              <p className="admcrisis-empty">No upcoming appointments.</p>
            ) : (
              <div className="admcrisis-list">
                {upcoming.map((appt) => (
                  <div className="admcrisis-row" key={appt.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{appt.hospitalName}</strong>
                        <span>{appt.preferredDate} {appt.preferredTime && `· ${appt.preferredTime}`}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${appointmentStatusBadgeSuffix(appt.status)}`}>
                        {APPOINTMENT_STATUS_LABELS[appt.status]}
                      </span>
                    </div>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === appt.id} onClick={() => reschedule(appt)}>Reschedule</button>
                      <button type="button" disabled={busyId === appt.id} onClick={() => markAttendance(appt, true)}>Mark Completed</button>
                      <button type="button" disabled={busyId === appt.id} onClick={() => markAttendance(appt, false)}>Mark No-Show</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === appt.id} onClick={() => cancelAsStaff(appt)}>Cancel</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Past / Cancelled</h2>
            {past.length === 0 ? (
              <p className="admcrisis-empty">No past appointments yet.</p>
            ) : (
              <div className="admcrisis-list">
                {past.map((appt) => (
                  <div className="admcrisis-row" key={appt.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{appt.hospitalName}</strong>
                        <span>{appt.preferredDate}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${appointmentStatusBadgeSuffix(appt.status)}`}>
                        {APPOINTMENT_STATUS_LABELS[appt.status]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default AdminMedicalAppointments;
