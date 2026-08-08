import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listActiveHospitals } from "../services/hospitalsService";
import { listVerifiedProfessionals } from "../services/healthProfessionalsService";
import {
  bookAppointment,
  cancelMyAppointment,
  listMyAppointments,
} from "../services/medicalAppointmentsService";
import { APPOINTMENT_STATUS_LABELS, appointmentStatusBadgeSuffix } from "../services/healthTypes";
import "./CrisisForms.css";

const EMPTY_FIELDS = {
  hospitalId: "",
  hospitalName: "",
  professionalId: "",
  professionalName: "",
  reason: "",
  preferredDate: "",
  preferredTime: "",
};

function MedicalAppointments() {
  const [user, setUser] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [professionals, setProfessionals] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    try {
      const [hospitalsData, professionalsData, appointmentsData] = await Promise.all([
        listActiveHospitals(),
        listVerifiedProfessionals(),
        listMyAppointments(uid),
      ]);
      setHospitals(hospitalsData);
      setProfessionals(professionalsData);
      setAppointments(appointmentsData);
    } catch (err) {
      console.error("Failed to load appointments:", err);
      setError("We couldn't load your appointments right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadAll(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const handleHospitalChange = (e) => {
    const value = e.target.value;
    const hospital = hospitals.find((h) => h.id === value);
    setFields((prev) => ({ ...prev, hospitalId: value, hospitalName: hospital?.name || "" }));
  };

  const handleProfessionalChange = (e) => {
    const value = e.target.value;
    const professional = professionals.find((p) => p.id === value);
    setFields((prev) => ({ ...prev, professionalId: value, professionalName: professional?.name || "" }));
  };

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    if (!fields.hospitalId || !fields.reason.trim() || !fields.preferredDate) {
      setError("Hospital, reason, and preferred date are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      await bookAppointment(user, fields);
      setSuccessMessage("Appointment requested. A staff member will confirm it soon.");
      setFields(EMPTY_FIELDS);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to book appointment:", err);
      setError(err.message || "Couldn't book this appointment. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const cancel = async (appointmentId) => {
    if (!window.confirm("Cancel this appointment?")) return;
    try {
      await cancelMyAppointment(appointmentId);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to cancel appointment:", err);
      setError("Couldn't cancel this appointment. Please try again.");
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Medical Appointments</h1>
          <p>Please log in to book a medical appointment.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Medical Appointments</h1>
        <p>Book an appointment at a hospital or clinic. A staff member will confirm it once received.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <form className="register-form crisisform" onSubmit={submit}>
        <label><span>Hospital / Facility</span>
          <select value={fields.hospitalId} onChange={handleHospitalChange}>
            <option value="">Select a facility…</option>
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </label>
        <label><span>Doctor (optional)</span>
          <select value={fields.professionalId} onChange={handleProfessionalChange}>
            <option value="">No preference</option>
            {professionals.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>

        <label><span>Preferred Date</span><input type="date" name="preferredDate" value={fields.preferredDate} onChange={handleChange} /></label>
        <label><span>Preferred Time</span><input name="preferredTime" value={fields.preferredTime} onChange={handleChange} placeholder="e.g. Morning, or 2:00 PM" /></label>

        <label className="crisisform-full"><span>Reason for Visit</span><textarea name="reason" value={fields.reason} onChange={handleChange} /></label>

        <div className="crisisform-actions">
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Booking…" : "Request Appointment"}</button>
        </div>
      </form>

      <div className="crisisform-mylist">
        <h2>My Appointments</h2>
        {loading ? (
          <p>Loading…</p>
        ) : appointments.length === 0 ? (
          <p>You haven't booked any appointments yet.</p>
        ) : (
          appointments.map((appt) => (
            <div className="crisisform-mylist-row" key={appt.id}>
              <div className="crisisform-mylist-title">
                <strong>{appt.hospitalName}</strong>
                <span className={`crisis-status-badge crisis-status-${appointmentStatusBadgeSuffix(appt.status)}`}>
                  {APPOINTMENT_STATUS_LABELS[appt.status] || appt.status}
                </span>
              </div>
              <p>{appt.preferredDate} {appt.preferredTime && `· ${appt.preferredTime}`} {appt.professionalName && `· ${appt.professionalName}`}</p>
              <p>{appt.reason}</p>
              {appt.staffNotes && <p className="crisisform-mylist-message">Note: {appt.staffNotes}</p>}
              {["requested", "confirmed"].includes(appt.status) && (
                <div className="crisisform-mylist-actions">
                  <button type="button" onClick={() => cancel(appt.id)}>Cancel</button>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default MedicalAppointments;
