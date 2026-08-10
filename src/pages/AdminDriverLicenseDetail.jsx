import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDoc, serverTimestamp } from "firebase/firestore";
import { auth, db } from "../firebase";
import {
  getLicense,
  getLicenseAuditTrail,
  reactivateLicense,
  revokeLicense,
  suspendLicense,
} from "../services/driverLicensesService";
import { LICENSE_CLASSES } from "../services/serviceApplicationTypes";
import useUserRole from "../hooks/useUserRole";
// Same detail-page look as /admin/service-applications/:id — reusing the
// "admdet-" prefixed styles rather than duplicating a near-identical
// stylesheet for a second admin detail page.
import "./AdminServiceApplicationDetail.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const AUDIT_TYPE_LABELS = {
  issued: "License issued",
  suspended: "License suspended",
  revoked: "License revoked",
  reactivated: "License reactivated",
  superseded: "Superseded by a newer license",
};

function AdminDriverLicenseDetail() {
  const { licenseNumber } = useParams();
  const navigate = useNavigate();
  // Suspend/Revoke/Reactivate are all supervisor+/admin-only per
  // firestore.rules (driverLicenses' update rule is isGovSupervisorOrAdmin()
  // — an embassy officer can view a license but never change its status).
  const { isGovSupervisorOrAdmin } = useUserRole();
  const [admin, setAdmin] = useState(null);
  const [license, setLicense] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [licenseData, trail] = await Promise.all([
        getLicense(licenseNumber),
        getLicenseAuditTrail(licenseNumber),
      ]);
      setLicense(licenseData);
      setAuditEvents(trail);
    } catch (err) {
      console.error("Failed to load license:", err);
      setError("We couldn't load this license. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [licenseNumber]);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  // Looks up the holder's email via the source application (driverLicenses
  // itself deliberately doesn't store email/contact info — see the
  // hardening pass's "avoid duplicating sensitive identity data" note) and
  // writes a notification, same shape as AdminServiceApplicationDetail.jsx's
  // notifyApplicant(). Best-effort — a failure here never blocks the
  // underlying license status change.
  const notifyLicenseHolder = async (message) => {
    try {
      const appSnap = await getDoc(doc(db, "serviceApplications", license.applicationId));
      const email = appSnap.exists() ? appSnap.data().applicantEmail : null;
      if (!email) return;
      await addDoc(collection(db, "notifications"), {
        to: email,
        from: "Congo Unity Admin",
        type: "Driver's License Update",
        message,
        relatedRoute: "/identity-dashboard",
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.error("Failed to notify license holder:", err);
    }
  };

  const runAction = async (action, requiresReason, buildNotifyMessage) => {
    let reason = "";
    if (requiresReason) {
      const entered = window.prompt("Reason? (required, shown in the audit trail)");
      if (entered === null) return;
      if (!entered.trim()) {
        setError("A reason is required for this action.");
        return;
      }
      reason = entered.trim();
    } else if (!window.confirm("Reactivate this license?")) {
      return;
    }

    setBusy(true);
    setError("");
    try {
      await action({ admin, license, reason });
      await notifyLicenseHolder(buildNotifyMessage(reason));
      showSuccess("License updated.");
      await loadAll();
    } catch (err) {
      console.error("Failed to update license:", err);
      setError(err.message || "Couldn't update this license. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">Loading…</p>
      </div>
    );
  }

  if (!license) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">License not found.</p>
      </div>
    );
  }

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/admin/driver-licenses")}>
        ← Back to Driver's Licenses
      </button>

      <div className="admdet-header">
        <div>
          <h1>{license.holderFullName || "—"}</h1>
          <p>{license.licenseNumber} · {LICENSE_CLASSES.find((c) => c.value === license.licenseClass)?.label || license.licenseClass}</p>
        </div>
        <span className={`admdet-badge admdet-badge-license-${license.status}`}>{license.status}</span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-grid">
        <div className="admdet-card">
          <h4>License Details</h4>
          <dl className="admdet-fields">
            <div><dt>License Number</dt><dd>{license.licenseNumber}</dd></div>
            <div><dt>Citizen ID</dt><dd>{license.citizenId || "—"}</dd></div>
            <div><dt>Class</dt><dd>{LICENSE_CLASSES.find((c) => c.value === license.licenseClass)?.label || license.licenseClass}</dd></div>
            <div><dt>Issue Date</dt><dd>{license.issueDate}</dd></div>
            <div><dt>Expiration Date</dt><dd>{license.expirationDate}</dd></div>
            <div><dt>Status</dt><dd>{license.status}</dd></div>
            {license.supersededBy && <div><dt>Superseded By</dt><dd>{license.supersededBy}</dd></div>}
          </dl>
          {license.statusReason && (
            <p className="admdet-note-line admdet-note-rejected">Status reason: {license.statusReason}</p>
          )}
          <Link to={`/admin/service-applications/${license.applicationId}`} className="admdet-note-line admdet-note-info">
            View source application →
          </Link>
        </div>
      </div>

      {isGovSupervisorOrAdmin ? (
        <div className="admdet-actions">
          {license.status === "active" && (
            <button
              type="button"
              onClick={() => runAction(suspendLicense, true, (reason) => `Your driver's license ${license.licenseNumber} has been suspended: ${reason}`)}
              disabled={busy}
            >
              Suspend
            </button>
          )}
          {license.status === "active" && (
            <button
              type="button"
              className="admdet-reject-button"
              onClick={() => runAction(revokeLicense, true, (reason) => `Your driver's license ${license.licenseNumber} has been revoked: ${reason}`)}
              disabled={busy}
            >
              Revoke
            </button>
          )}
          {(license.status === "suspended" || license.status === "revoked") && (
            <button
              type="button"
              onClick={() => runAction(reactivateLicense, false, () => `Your driver's license ${license.licenseNumber} has been reactivated and is active again.`)}
              disabled={busy}
            >
              Reactivate
            </button>
          )}
        </div>
      ) : (
        <p className="admdet-note-line">Suspending, revoking, and reactivating licenses requires a supervisor or admin.</p>
      )}

      <div className="admdet-card">
        <h4>Audit History</h4>
        {auditEvents.length === 0 ? (
          <p className="admdet-empty">No activity yet.</p>
        ) : (
          auditEvents.map((event) => (
            <p key={event.id} className="admdet-note-line">
              {formatDateTime(event.createdAt)} — [{event.actorRole}] {AUDIT_TYPE_LABELS[event.type] || event.type}
              {event.message ? `: ${event.message}` : ""}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export default AdminDriverLicenseDetail;
