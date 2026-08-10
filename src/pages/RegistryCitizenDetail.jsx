import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db, auth } from "../firebase";
import { getLinkedDocuments, getRegistryEntry, setRegistryStatus } from "../services/nationalRegistryService";
import { listRegistryAuditLogs } from "../services/registryAuditService";
import { getLicenseDisplayStatus, maskLicenseNumber } from "../services/driverLicensesService";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix, LICENSE_CLASSES } from "../services/serviceApplicationTypes";
import { NATIONAL_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}
function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const AUDIT_TYPE_LABELS = {
  created: "Registry entry created",
  updated: "Status updated",
  suspended: "Suspended",
  revoked: "Revoked",
  ownership_transferred: "Ownership transferred",
  verification_performed: "Verified",
};

function RegistryCitizenDetail() {
  const { citizenId } = useParams();
  const navigate = useNavigate();
  const [entry, setEntry] = useState(null);
  const [profile, setProfile] = useState(null);
  const [linked, setLinked] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const registryEntry = await getRegistryEntry(citizenId);
      if (!registryEntry) {
        setEntry(null);
        return;
      }
      setEntry(registryEntry);

      const profileSnap = await getDocs(query(collection(db, "congoleseProfiles"), where("userId", "==", registryEntry.userId)));
      const profileData = profileSnap.empty ? null : { id: profileSnap.docs[0].id, ...profileSnap.docs[0].data() };
      setProfile(profileData);

      const [linkedDocs, logs] = await Promise.all([
        getLinkedDocuments(registryEntry.userId),
        listRegistryAuditLogs("citizen", citizenId),
      ]);
      setLinked(linkedDocs);
      setAuditEvents(logs);
    } catch (err) {
      console.error("Failed to load registry record:", err);
      setError("We couldn't load this registry record. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [citizenId]);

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
    if (!staffUser || !entry) return;

    let reason = "";
    if (status !== "active") {
      const entered = window.prompt(`Reason for marking this record ${status}? (required)`);
      if (entered === null) return;
      if (!entered.trim()) {
        setError("A reason is required.");
        return;
      }
      reason = entered.trim();
    }

    setBusy(true);
    setError("");
    try {
      await setRegistryStatus(staffUser, entry, status, reason);
      showSuccess("Registry status updated.");
      await loadAll();
    } catch (err) {
      console.error("Failed to update registry status:", err);
      setError("Couldn't update this record. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return <div className="admdet-page"><p className="admdet-loading">Loading…</p></div>;
  }

  if (!entry) {
    return <div className="admdet-page"><p className="admdet-loading">No registry record found for this Citizen ID.</p></div>;
  }

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/registry/citizens")}>← Back to Citizen Registry</button>

      <div className="admdet-header">
        <div>
          <h1>{profile?.firstName} {profile?.lastName}</h1>
          <p>{entry.citizenId} · {profile?.email}</p>
        </div>
        <span className={`admdet-badge admdet-badge-${badgeSuffix(entry.status)}`}>
          {NATIONAL_REGISTRY_STATUS_LABELS[entry.status] || entry.status}
        </span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      {entry.statusReason && (
        <p className="admdet-note-line admdet-note-rejected">Status reason: {entry.statusReason}</p>
      )}

      <div className="admdet-grid">
        <div className="admdet-card">
          <h4>Identity</h4>
          <dl className="admdet-fields">
            <div><dt>Citizen ID</dt><dd>{entry.citizenId}</dd></div>
            <div><dt>Province</dt><dd>{profile?.province || "—"}</dd></div>
            <div><dt>Country</dt><dd>{profile?.currentCountry || "—"}</dd></div>
            <div><dt>Member Number</dt><dd>{profile?.memberNumber || "—"}</dd></div>
          </dl>
        </div>

        <div className="admdet-card">
          <h4>Birth Certificate</h4>
          {linked?.approvedBirthCertificate ? (
            <>
              <p className="admdet-note-line">Approved {formatDate(linked.approvedBirthCertificate.reviewedAt)}</p>
              <Link to={`/admin/service-applications/${linked.approvedBirthCertificate.id}`} className="admdet-note-line admdet-note-info">View application →</Link>
            </>
          ) : (
            <p className="admdet-empty">None on file.</p>
          )}
        </div>

        <div className="admdet-card">
          <h4>Passport</h4>
          {linked?.approvedPassport ? (
            <>
              <p className="admdet-note-line">
                {linked.approvedPassport.issuedExpirationDate ? `Expires ${linked.approvedPassport.issuedExpirationDate}` : `Approved ${formatDate(linked.approvedPassport.reviewedAt)}`}
              </p>
              <Link to={`/admin/service-applications/${linked.approvedPassport.id}`} className="admdet-note-line admdet-note-info">View application →</Link>
            </>
          ) : (
            <p className="admdet-empty">None on file.</p>
          )}
        </div>

        <div className="admdet-card">
          <h4>Driver's License</h4>
          {linked?.currentLicense ? (
            <>
              <p className="admdet-note-line">
                {maskLicenseNumber(linked.currentLicense.licenseNumber)} · {LICENSE_CLASSES.find((c) => c.value === linked.currentLicense.licenseClass)?.label || linked.currentLicense.licenseClass}
              </p>
              <p className="admdet-note-line">Status: {getLicenseDisplayStatus(linked.currentLicense).label}</p>
              <Link to={`/admin/driver-licenses/${linked.currentLicense.licenseNumber}`} className="admdet-note-line admdet-note-info">View license →</Link>
            </>
          ) : (
            <p className="admdet-empty">None on file.</p>
          )}
        </div>
      </div>

      <div className="admdet-card">
        <h4>All Government Applications ({linked?.applications?.length || 0})</h4>
        {!linked?.applications || linked.applications.length === 0 ? (
          <p className="admdet-empty">No applications on file.</p>
        ) : (
          <div className="admapp-list">
            {linked.applications.map((app) => (
              <Link to={`/admin/service-applications/${app.id}`} className="admapp-row" key={app.id}>
                <div className="admapp-row-title">
                  <strong>{SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</strong>
                  <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(app.status)}`}>{STATUS_LABELS[app.status] || app.status}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      <div className="admdet-actions">
        {entry.status !== "active" && <button type="button" onClick={() => changeStatus("active")} disabled={busy}>Reactivate</button>}
        {entry.status !== "suspended" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("suspended")} disabled={busy}>Suspend</button>}
        {entry.status !== "archived" && <button type="button" onClick={() => changeStatus("archived")} disabled={busy}>Archive</button>}
      </div>

      <div className="admdet-card">
        <h4>Audit History</h4>
        {auditEvents.length === 0 ? (
          <p className="admdet-empty">No activity yet.</p>
        ) : (
          auditEvents.map((event) => (
            <p key={event.id} className="admdet-note-line">
              {formatDateTime(event.createdAt)} — {AUDIT_TYPE_LABELS[event.type] || event.type}: {event.message}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export default RegistryCitizenDetail;
