import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db, auth } from "../firebase";
import { getRegistration, setRegistrationStatus } from "../services/businessRegistryService";
import { listRegistryAuditLogs } from "../services/registryAuditService";
import { BUSINESS_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function RegistryBusinessDetail() {
  const { registrationNumber } = useParams();
  const navigate = useNavigate();
  const [registration, setRegistration] = useState(null);
  const [listing, setListing] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const r = await getRegistration(registrationNumber);
      if (!r) {
        setRegistration(null);
        return;
      }
      setRegistration(r);

      const [listingSnap, logs] = await Promise.all([
        getDoc(doc(db, "businesses", r.directoryListingId)),
        listRegistryAuditLogs("business", registrationNumber),
      ]);
      setListing(listingSnap.exists() ? { id: listingSnap.id, ...listingSnap.data() } : null);
      setAuditEvents(logs);
    } catch (err) {
      console.error("Failed to load business registration:", err);
      setError("We couldn't load this registration. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [registrationNumber]);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const changeStatus = async (status) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !registration) return;
    let reason = "";
    if (status === "suspended" || status === "closed") {
      const entered = window.prompt(`Reason for marking this business ${status}? (required)`);
      if (entered === null) return;
      if (!entered.trim()) { setError("A reason is required."); return; }
      reason = entered.trim();
    }
    setBusy(true);
    setError("");
    try {
      await setRegistrationStatus(staffUser, registration, status, reason);
      showSuccess("Registration status updated.");
      await loadAll();
    } catch (err) {
      console.error("Failed to update registration status:", err);
      setError("Couldn't update this registration. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="admdet-page"><p className="admdet-loading">Loading…</p></div>;
  if (!registration) return <div className="admdet-page"><p className="admdet-loading">Registration not found.</p></div>;

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/registry/businesses")}>← Back to Business Registry</button>

      <div className="admdet-header">
        <div>
          <h1>{registration.businessName}</h1>
          <p>{registration.registrationNumber}</p>
        </div>
        <span className={`admdet-badge admdet-badge-${badgeSuffix(registration.status)}`}>
          {BUSINESS_REGISTRY_STATUS_LABELS[registration.status] || registration.status}
        </span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}
      {registration.statusReason && <p className="admdet-note-line admdet-note-rejected">Status reason: {registration.statusReason}</p>}

      <div className="admdet-card">
        <h4>Business Directory Listing</h4>
        {listing ? (
          <>
            <dl className="admdet-fields">
              <div><dt>Category</dt><dd>{listing.category}</dd></div>
              <div><dt>Address</dt><dd>{listing.address}, {listing.city}, {listing.provinceOrState}</dd></div>
              <div><dt>Phone</dt><dd>{listing.phone || "—"}</dd></div>
            </dl>
            <Link to={`/businesses/${listing.id}`} className="admdet-note-line admdet-note-info">View directory listing →</Link>
          </>
        ) : (
          <p className="admdet-empty">Linked directory listing not found.</p>
        )}
        <p className="admdet-note-line" style={{ marginTop: 10 }}>
          Public verification: <Link to={`/verify/business/${registration.registrationNumber}`} className="admdet-note-info">/verify/business/{registration.registrationNumber}</Link>
        </p>
      </div>

      <div className="admdet-actions">
        {registration.status !== "active" && <button type="button" onClick={() => changeStatus("active")} disabled={busy}>Reactivate</button>}
        {registration.status !== "suspended" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("suspended")} disabled={busy}>Suspend</button>}
        {registration.status !== "closed" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("closed")} disabled={busy}>Close</button>}
      </div>

      <div className="admdet-card">
        <h4>Audit History</h4>
        {auditEvents.length === 0 ? (
          <p className="admdet-empty">No activity yet.</p>
        ) : (
          auditEvents.map((event) => (
            <p key={event.id} className="admdet-note-line">{formatDateTime(event.createdAt)} — {event.type}: {event.message}</p>
          ))
        )}
      </div>
    </div>
  );
}

export default RegistryBusinessDetail;
