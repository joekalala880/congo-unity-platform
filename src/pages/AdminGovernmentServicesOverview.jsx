import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import { getLicenseDisplayStatus } from "../services/driverLicensesService";
// Reuses the existing admin list-page look (cards/badges/rows) rather than
// introducing a fourth admin stylesheet for what's structurally the same
// kind of page.
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const PENDING_REVIEW_STATUSES = ["submitted", "under_review", "more_information_required"];

function AdminGovernmentServicesOverview() {
  const [applications, setApplications] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [appsSnap, licensesSnap] = await Promise.all([
          getDocs(collection(db, "serviceApplications")),
          getDocs(collection(db, "driverLicenses")),
        ]);
        setApplications(
          appsSnap.docs
            .map((d) => ({ id: d.id, ...d.data() }))
            .filter((a) => a.status !== "draft") // drafts aren't admin-actionable yet, same filter AdminServiceApplications.jsx uses
        );
        setLicenses(licensesSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.error("Failed to load government services overview:", err);
        setError("We couldn't load the overview right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const totalsByService = Object.keys(SERVICE_TYPES).reduce((acc, serviceType) => {
    acc[serviceType] = applications.filter((a) => a.serviceType === serviceType).length;
    return acc;
  }, {});

  const totalsByStatus = Object.keys(STATUS_LABELS).reduce((acc, status) => {
    acc[status] = applications.filter((a) => a.status === status).length;
    return acc;
  }, {});

  const pendingReview = applications
    .filter((a) => PENDING_REVIEW_STATUSES.includes(a.status))
    .sort((a, b) => (a.updatedAt?.toMillis?.() || 0) - (b.updatedAt?.toMillis?.() || 0)); // oldest-waiting first

  const recentApplications = [...applications]
    .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0))
    .slice(0, 8);

  const licenseTotals = licenses.reduce(
    (acc, license) => {
      const key = getLicenseDisplayStatus(license).key;
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    },
    { active: 0, expiring_soon: 0, expired: 0, suspended: 0, revoked: 0, replaced: 0 }
  );

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Government Services Overview</h1>
        <p>Totals, recent activity, and the pending review queue across all Congo Unity government services.</p>
      </div>

      <div className="admdet-actions" style={{ justifyContent: "center", marginBottom: 24 }}>
        <Link to="/admin/document-lookup"><button type="button">Look Up a Citizen's Documents</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : (
        <>
          <div className="admdet-grid">
            <div className="admdet-card">
              <h4>Applications by Service</h4>
              <dl className="admdet-fields">
                {Object.entries(SERVICE_TYPES).map(([serviceType, meta]) => (
                  <div key={serviceType}>
                    <dt>{meta.label}</dt>
                    <dd>{totalsByService[serviceType]}</dd>
                  </div>
                ))}
              </dl>
              <Link to="/admin/service-applications" className="admdet-note-line admdet-note-info">
                View all applications →
              </Link>
            </div>

            <div className="admdet-card">
              <h4>Applications by Status</h4>
              <dl className="admdet-fields">
                {Object.entries(STATUS_LABELS)
                  .filter(([status]) => status !== "draft")
                  .map(([status, label]) => (
                    <div key={status}>
                      <dt>{label}</dt>
                      <dd>{totalsByStatus[status]}</dd>
                    </div>
                  ))}
              </dl>
            </div>

            <div className="admdet-card">
              <h4>Driver's Licenses</h4>
              <dl className="admdet-fields">
                <div><dt>Active</dt><dd>{licenseTotals.active}</dd></div>
                <div><dt>Expiring Soon</dt><dd>{licenseTotals.expiring_soon}</dd></div>
                <div><dt>Expired</dt><dd>{licenseTotals.expired}</dd></div>
                <div><dt>Suspended</dt><dd>{licenseTotals.suspended}</dd></div>
                <div><dt>Revoked</dt><dd>{licenseTotals.revoked}</dd></div>
                <div><dt>Replaced</dt><dd>{licenseTotals.replaced}</dd></div>
              </dl>
              <Link to="/admin/driver-licenses" className="admdet-note-line admdet-note-info">
                Manage driver's licenses →
              </Link>
            </div>
          </div>

          <div className="admdet-card">
            <h4>Pending Review Queue ({pendingReview.length})</h4>
            {pendingReview.length === 0 ? (
              <p className="admdet-empty">Nothing waiting on review.</p>
            ) : (
              <div className="admapp-list">
                {pendingReview.slice(0, 15).map((app) => (
                  <Link to={`/admin/service-applications/${app.id}`} className="admapp-row" key={app.id}>
                    <div className="admapp-row-title">
                      <strong>{app.applicantFullName}</strong>
                      <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(app.status)}`}>
                        {STATUS_LABELS[app.status] || app.status}
                      </span>
                    </div>
                    <p className="admapp-row-meta">
                      {SERVICE_TYPES[app.serviceType]?.label || app.serviceType} · waiting since {formatDate(app.updatedAt)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="admdet-card">
            <h4>Recent Activity</h4>
            {recentApplications.length === 0 ? (
              <p className="admdet-empty">No activity yet.</p>
            ) : (
              <div className="admapp-list">
                {recentApplications.map((app) => (
                  <Link to={`/admin/service-applications/${app.id}`} className="admapp-row" key={app.id}>
                    <div className="admapp-row-title">
                      <strong>{app.applicantFullName}</strong>
                      <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(app.status)}`}>
                        {STATUS_LABELS[app.status] || app.status}
                      </span>
                    </div>
                    <p className="admapp-row-meta">
                      {SERVICE_TYPES[app.serviceType]?.label || app.serviceType} · updated {formatDate(app.updatedAt)}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default AdminGovernmentServicesOverview;
