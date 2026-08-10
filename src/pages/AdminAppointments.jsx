import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, Timestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import useUserRole from "../hooks/useUserRole";
import {
  APPOINTMENT_STATUS_LABELS,
  createAppointment,
  deleteAppointment,
  listAllAppointments,
  rescheduleAppointment,
  setAppointmentStatus,
} from "../services/appointmentsService";
import { SERVICE_TYPES } from "../services/serviceApplicationTypes";
// Same admin list/filter/badge visual language as the rest of /admin.
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Converts a <input type="datetime-local"> string to a Firestore Timestamp
// in the browser's local time zone (there's no server-side scheduling
// logic that cares about time zone normalization here — this is a
// consular-office wall-clock appointment, not a cross-timezone system).
function localDateTimeToTimestamp(value) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return Timestamp.fromDate(date);
}

function statusBadgeSuffix(status) {
  if (status === "scheduled") return "review";
  if (status === "completed") return "approved";
  if (status === "cancelled") return "rejected";
  if (status === "no_show") return "info";
  return "draft";
}

const EMPTY_FORM = { title: "", serviceType: "", location: "", scheduledAt: "", notes: "" };

// Embassy Portal's Appointment Management — the first real writer against
// the `appointments` collection built read-only during the National
// Citizen Portal pass. Gated to isGovStaff() in firestore.rules (any
// officer/supervisor/admin can schedule/reschedule/mark complete or
// cancelled); deletion stays admin-only both server- and client-side.
function AdminAppointments() {
  const { isAdmin } = useUserRole();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [selectedCitizen, setSelectedCitizen] = useState(null);

  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setAppointments(await listAllAppointments());
    } catch (err) {
      console.error("Failed to load appointments:", err);
      setError("Couldn't load appointments. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, []);

  const searchCitizens = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setMatches([]);
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = term.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 20);
      setMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
      else setError("");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const startSchedule = (profile) => {
    setSelectedCitizen(profile);
    setEditingId(null);
    setForm(EMPTY_FORM);
    setMatches([]);
    setTerm("");
  };

  const startReschedule = (appt) => {
    setEditingId(appt.id);
    setSelectedCitizen(null);
    setForm({
      title: appt.title || "",
      serviceType: appt.serviceType || "",
      location: appt.location || "",
      scheduledAt: appt.scheduledAt?.toDate ? toLocalInputValue(appt.scheduledAt.toDate()) : "",
      notes: appt.notes || "",
    });
  };

  function toLocalInputValue(date) {
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  const cancelForm = () => {
    setForm(EMPTY_FORM);
    setSelectedCitizen(null);
    setEditingId(null);
  };

  const submitForm = async (e) => {
    e.preventDefault();
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    setSaving(true);
    setError("");
    try {
      const scheduledAt = localDateTimeToTimestamp(form.scheduledAt);
      if (!scheduledAt) throw new Error("Please choose a valid date and time.");

      if (editingId) {
        const appt = appointments.find((a) => a.id === editingId);
        // Look up the citizen's current email for the reschedule
        // notification — appointments don't store email themselves
        // (citizenUserId/citizenId only), so this is a best-effort lookup.
        let citizenEmail = null;
        try {
          const snap = await getDocs(collection(db, "congoleseProfiles"));
          citizenEmail = snap.docs.find((d) => d.id === appt.citizenUserId)?.data()?.email || null;
        } catch {
          citizenEmail = null;
        }
        await rescheduleAppointment(staffUser, appt, { ...form, scheduledAt }, citizenEmail);
      } else {
        if (!selectedCitizen) throw new Error("Please select a citizen first.");
        await createAppointment(staffUser, selectedCitizen, { ...form, scheduledAt });
      }
      cancelForm();
      await load();
    } catch (err) {
      console.error("Failed to save appointment:", err);
      setError(err.message || "Couldn't save this appointment. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const markStatus = async (appt, status) => {
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    try {
      let citizenEmail = null;
      try {
        const snap = await getDocs(collection(db, "congoleseProfiles"));
        citizenEmail = snap.docs.find((d) => d.id === appt.citizenUserId)?.data()?.email || null;
      } catch {
        citizenEmail = null;
      }
      await setAppointmentStatus(staffUser, appt, status, citizenEmail);
      await load();
    } catch (err) {
      console.error("Failed to update appointment status:", err);
      setError("Couldn't update this appointment. Please try again.");
    }
  };

  const remove = async (appt) => {
    if (!isAdmin) return;
    if (!window.confirm(`Delete the appointment "${appt.title}"? This cannot be undone.`)) return;
    try {
      await deleteAppointment(appt.id);
      await load();
    } catch (err) {
      console.error("Failed to delete appointment:", err);
      setError("Couldn't delete this appointment. Please try again.");
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Appointment Management</h1>
        <p>Schedule, reschedule, and manage consular appointments. Search for a citizen to schedule a new appointment, or manage existing ones below.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-card admapt-form-card">
        <h4>{editingId ? "Reschedule Appointment" : "Schedule New Appointment"}</h4>

        {!editingId && !selectedCitizen && (
          <form className="admapp-filters" onSubmit={searchCitizens}>
            <input
              type="text"
              placeholder="Search by name, email, Citizen ID, or member number…"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
              aria-label="Search citizens"
            />
            <button type="submit" disabled={searching} className="admapt-btn-primary">
              {searching ? "Searching…" : "Search"}
            </button>
          </form>
        )}

        {matches.length > 0 && !selectedCitizen && (
          <div className="admapp-list">
            {matches.map((p) => (
              <button type="button" key={p.id} className="admapp-row admapt-row-btn" onClick={() => startSchedule(p)}>
                <div className="admapp-row-title">
                  <strong>{p.firstName} {p.lastName}</strong>
                </div>
                <p className="admapp-row-meta">{p.citizenId || "No Citizen ID yet"} · {p.email}</p>
              </button>
            ))}
          </div>
        )}

        {(selectedCitizen || editingId) && (
          <form className="admapt-form" onSubmit={submitForm}>
            {selectedCitizen && (
              <p className="admdet-note-line">
                Scheduling for <strong>{selectedCitizen.firstName} {selectedCitizen.lastName}</strong> ({selectedCitizen.citizenId || "no Citizen ID"})
              </p>
            )}

            <label className="admapt-field">
              <span>Title</span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Passport Interview"
                required
              />
            </label>

            <label className="admapt-field">
              <span>Related service (optional)</span>
              <select
                value={form.serviceType}
                onChange={(e) => setForm((f) => ({ ...f, serviceType: e.target.value }))}
              >
                <option value="">General consular appointment</option>
                {Object.entries(SERVICE_TYPES).map(([key, meta]) => (
                  <option key={key} value={key}>{meta.label}</option>
                ))}
              </select>
            </label>

            <label className="admapt-field">
              <span>Location</span>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm((f) => ({ ...f, location: e.target.value }))}
                placeholder="e.g. Congo Unity Consular Office"
              />
            </label>

            <label className="admapt-field">
              <span>Date &amp; time</span>
              <input
                type="datetime-local"
                value={form.scheduledAt}
                onChange={(e) => setForm((f) => ({ ...f, scheduledAt: e.target.value }))}
                required
              />
            </label>

            <label className="admapt-field">
              <span>Notes (optional)</span>
              <textarea
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                rows={3}
              />
            </label>

            <div className="admapt-form-actions">
              <button type="submit" disabled={saving} className="admapt-btn-primary">
                {saving ? "Saving…" : editingId ? "Save Changes" : "Schedule Appointment"}
              </button>
              <button type="button" className="admapt-btn-secondary" onClick={cancelForm}>Cancel</button>
            </div>
          </form>
        )}
      </div>

      <h3 className="admapt-section-title">All Appointments</h3>

      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : appointments.length === 0 ? (
        <p className="admapp-empty">No appointments yet.</p>
      ) : (
        <div className="admapp-list">
          {appointments.map((appt) => (
            <div className="admapp-row admapt-row" key={appt.id}>
              <div className="admapp-row-title">
                <strong>{appt.title}</strong>
                <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(appt.status)}`}>
                  {APPOINTMENT_STATUS_LABELS[appt.status] || appt.status}
                </span>
              </div>
              <p className="admapp-row-meta">
                {formatDateTime(appt.scheduledAt)} · {appt.location || "No location set"}
                {appt.serviceType ? ` · ${SERVICE_TYPES[appt.serviceType]?.label || appt.serviceType}` : ""}
              </p>
              <p className="admapp-row-meta">Citizen: {appt.citizenId}</p>

              <div className="admapt-row-actions">
                <Link to="/admin/document-lookup" className="admapt-link">View citizen →</Link>
                {appt.status === "scheduled" && (
                  <>
                    <button type="button" className="admapt-btn-secondary" onClick={() => startReschedule(appt)}>Reschedule</button>
                    <button type="button" className="admapt-btn-secondary" onClick={() => markStatus(appt, "completed")}>Mark Completed</button>
                    <button type="button" className="admapt-btn-secondary" onClick={() => markStatus(appt, "no_show")}>Mark No-Show</button>
                    <button type="button" className="admapt-btn-danger" onClick={() => markStatus(appt, "cancelled")}>Cancel</button>
                  </>
                )}
                {isAdmin && (
                  <button type="button" className="admapt-btn-danger" onClick={() => remove(appt)}>Delete</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default AdminAppointments;
