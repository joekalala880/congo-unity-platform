import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listApplicationsByServiceTypes } from "../services/serviceApplicationsService";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import "./AdminCrisis.css";

const ENVIRONMENT_SERVICE_TYPES = [
  "environmental_permit", "forestry_permit", "water_use_permit", "waste_management_permit",
];

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function EnvironmentMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listApplicationsByServiceTypes(ENVIRONMENT_SERVICE_TYPES);
      setApplications(data);
    } catch (err) {
      console.error("Failed to load Environment Ministry Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const pending = useMemo(
    () => applications.filter((a) => a.status === "submitted" || a.status === "under_review"),
    [applications]
  );
  const needsInfo = useMemo(() => applications.filter((a) => a.status === "more_information_required"), [applications]);
  const recent = useMemo(() => applications.slice(0, 10), [applications]);

  const byServiceType = useMemo(() => {
    const counts = {};
    applications.forEach((a) => { counts[a.serviceType] = (counts[a.serviceType] || 0) + 1; });
    return counts;
  }, [applications]);

  const byStatus = useMemo(() => {
    const counts = {};
    applications.forEach((a) => { counts[a.status] = (counts[a.status] || 0) + 1; });
    return counts;
  }, [applications]);

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "environment" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Environment ministry staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Environment Ministry Dashboard</h1>
        <p>Environmental, forestry, water-use, and waste-management permit requests.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{applications.length}</span>Total Requests</div>
            <div className="admcrisis-stat"><span>{pending.length}</span>Pending Review</div>
            <div className="admcrisis-stat"><span>{needsInfo.length}</span>Awaiting Applicant</div>
            <div className="admcrisis-stat"><span>{byStatus.approved || 0}</span>Approved</div>
            <div className="admcrisis-stat"><span>{byStatus.rejected || 0}</span>Rejected</div>
          </div>

          <div className="admcrisis-section">
            <h2>Review Queue</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No applications awaiting review.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((app) => (
                  <Link to={`/admin/service-applications/${app.id}`} className="admcrisis-row-inline" key={app.id}>
                    <span>{app.applicantFullName} — {SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</span>
                    <span className={`crisis-status-badge crisis-status-${statusBadgeSuffix(app.status)}`}>
                      {STATUS_LABELS[app.status] || app.status}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Permit Statistics</h2>
            <div className="admcrisis-list">
              {ENVIRONMENT_SERVICE_TYPES.map((type) => (
                <div className="admcrisis-row-inline" key={type}>
                  <span>{SERVICE_TYPES[type]?.label || type}</span>
                  <span>{byServiceType[type] || 0}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Recent Activity</h2>
            {recent.length === 0 ? (
              <p className="admcrisis-empty">No recent activity.</p>
            ) : (
              <div className="admcrisis-list">
                {recent.map((app) => (
                  <Link to={`/admin/service-applications/${app.id}`} className="admcrisis-row-inline" key={app.id}>
                    <span>{app.applicantFullName} — {SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</span>
                    <span>{formatDate(app.updatedAt)}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Related Directories</h2>
            <p>Manage the public-facing reference directories in Environment's domain.</p>
            <div className="admcrisis-row-actions">
              <Link to="/admin/environment/resources"><button type="button">Environment Portal</button></Link>
              <Link to="/admin/environment/water-resources"><button type="button">Water Resources</button></Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default EnvironmentMinistryDashboard;
