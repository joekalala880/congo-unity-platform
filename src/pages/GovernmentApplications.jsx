import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyApplications } from "../services/serviceApplicationsService";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import "./GovernmentApplications.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function nextAction(status) {
  switch (status) {
    case "draft":
      return "Continue application";
    case "more_information_required":
      return "Response required";
    case "approved":
      return "View in wallet";
    case "submitted":
    case "under_review":
      return "Awaiting review";
    default:
      return null;
  }
}

function RowSkeleton() {
  return (
    <div className="govapp-row">
      <div className="govapp-skeleton" style={{ width: "40%", height: 16 }} />
      <div className="govapp-skeleton" style={{ width: "60%", height: 12, marginTop: 8 }} />
    </div>
  );
}

function GovernmentApplications() {
  const [user, setUser] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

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
        const apps = await listMyApplications(currentUser.uid);
        setApplications(apps);
      } catch (err) {
        console.error("Failed to load applications:", err);
        setError("We couldn't load your applications right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const filtered = applications.filter((app) => {
    if (typeFilter !== "all" && app.serviceType !== typeFilter) return false;
    if (statusFilter !== "all" && app.status !== statusFilter) return false;
    const updatedAt = app.updatedAt?.toDate?.() || (app.updatedAt ? new Date(app.updatedAt) : null);
    if (fromDate && (!updatedAt || updatedAt < new Date(fromDate))) return false;
    if (toDate && (!updatedAt || updatedAt > new Date(`${toDate}T23:59:59`))) return false;
    return true;
  });

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Applications</h1>
        <p>Track your Congo Unity Platform government service requests.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="govapp-actions">
        <Link to="/government/services">
          <button>Start New Application</button>
        </Link>
      </div>

      {!loading && user && applications.length > 0 && (
        <div className="govapp-filters">
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by service type">
            <option value="all">All services</option>
            {Object.entries(SERVICE_TYPES).map(([value, meta]) => (
              <option key={value} value={value}>{meta.label}</option>
            ))}
          </select>

          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {Object.entries(STATUS_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>

          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="Filter from date"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="Filter to date"
          />
        </div>
      )}

      {loading ? (
        <div className="govapp-list">
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ) : !user ? (
        <p className="govapp-empty">Please log in to view your applications.</p>
      ) : applications.length === 0 ? (
        <div className="govapp-empty">
          <p>No applications yet.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="govapp-empty">
          <p>No applications match your filters.</p>
        </div>
      ) : (
        <div className="govapp-list">
          {filtered.map((app) => (
            <Link to={`/government/applications/${app.id}`} className="govapp-row" key={app.id}>
              <div className="govapp-row-title">
                <strong>{SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</strong>
                <span className={`govapp-badge govapp-badge-${statusBadgeSuffix(app.status)}`}>
                  {STATUS_LABELS[app.status] || app.status}
                </span>
              </div>
              <p className="govapp-row-meta">
                {app.status === "draft" ? "Last saved" : "Submitted"} {formatDate(app.updatedAt)}
                {nextAction(app.status) && <span className="govapp-next-action"> · {nextAction(app.status)}</span>}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

export default GovernmentApplications;
