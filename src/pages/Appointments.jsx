import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyAppointments } from "../services/appointmentsService";
import { SERVICE_TYPES } from "../services/serviceApplicationTypes";
// Same simple list-page look as /government/applications — reusing rather
// than introducing a new stylesheet for what's structurally the same kind
// of page.
import "./GovernmentServices.css";
import "./GovernmentApplications.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const STATUS_LABELS = {
  scheduled: "Scheduled",
  completed: "Completed",
  cancelled: "Cancelled",
  no_show: "No Show",
};

function statusBadgeSuffix(status) {
  if (status === "completed") return "approved";
  if (status === "cancelled") return "rejected";
  if (status === "no_show") return "info";
  return "submitted";
}

function Appointments() {
  const [user, setUser] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        setAppointments(await listMyAppointments(currentUser.uid));
      } catch (err) {
        console.error("Failed to load appointments:", err);
        setError("We couldn't load your appointments right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Appointments</h1>
        <p>In-person or consular appointments scheduled for you by Congo Unity staff.</p>
      </div>

      <p className="govsvc-disclaimer">
        There's no self-service booking yet — appointments shown here are scheduled by Congo
        Unity staff and appear automatically once set.
      </p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p className="govapp-empty">Loading…</p>
      ) : !user ? (
        <p className="govapp-empty">Please log in to view your appointments.</p>
      ) : appointments.length === 0 ? (
        <div className="govapp-empty">
          <p>No appointments scheduled.</p>
        </div>
      ) : (
        <div className="govapp-list">
          {appointments.map((appt) => (
            <div className="govapp-row" key={appt.id}>
              <div className="govapp-row-title">
                <strong>{appt.title}</strong>
                <span className={`govapp-badge govapp-badge-${statusBadgeSuffix(appt.status)}`}>
                  {STATUS_LABELS[appt.status] || appt.status}
                </span>
              </div>
              <p className="govapp-row-meta">{formatDateTime(appt.scheduledAt)}{appt.location ? ` · ${appt.location}` : ""}</p>
              {appt.serviceType && (
                <p className="govapp-row-meta">Related to: {SERVICE_TYPES[appt.serviceType]?.label || appt.serviceType}</p>
              )}
              {appt.notes && <p className="govapp-row-meta">{appt.notes}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default Appointments;
