import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listAllInfrastructureRecords } from "../services/infrastructureRecordsService";
import { listAllInfrastructureProjects } from "../services/infrastructureProjectsService";
import { listAllInfrastructureReports } from "../services/infrastructureReportsService";
import { listAllInfrastructureAlerts } from "../services/infrastructureAlertsService";
import { PROJECT_STAGE_LABELS, infrastructureTypeLabel } from "../services/infrastructureV9Types";
import "./AdminCrisis.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function InfrastructureMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [records, setRecords] = useState([]);
  const [projects, setProjects] = useState([]);
  const [reports, setReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [recordData, projectData, reportData, alertData] = await Promise.all([
        listAllInfrastructureRecords(),
        listAllInfrastructureProjects(),
        listAllInfrastructureReports(),
        listAllInfrastructureAlerts(),
      ]);
      setRecords(recordData);
      setProjects(projectData);
      setReports(reportData);
      setAlerts(alertData);
    } catch (err) {
      console.error("Failed to load Infrastructure Ministry Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const pendingRecords = useMemo(() => records.filter((r) => r.verificationStatus === "pending"), [records]);
  const activeReports = useMemo(() => reports.filter((r) => !["resolved", "closed"].includes(r.status)), [reports]);
  const activeAlerts = useMemo(() => alerts.filter((a) => a.status === "active"), [alerts]);

  const recordsByType = useMemo(() => {
    const counts = {};
    records.forEach((r) => { counts[r.infrastructureType] = (counts[r.infrastructureType] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [records]);

  const projectsByProvince = useMemo(() => {
    const counts = {};
    projects.forEach((p) => { counts[p.province] = (counts[p.province] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [projects]);

  const projectsByStage = useMemo(() => {
    const counts = {};
    projects.forEach((p) => { counts[p.stage] = (counts[p.stage] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [projects]);

  const recentActivity = useMemo(() => {
    const items = [
      ...records.map((r) => ({ id: r.id, type: "Infrastructure Record", label: r.name, date: r.updatedAt })),
      ...projects.map((p) => ({ id: p.id, type: "Project", label: p.name, date: p.updatedAt })),
      ...reports.map((r) => ({ id: r.id, type: "Citizen Report", label: r.category, date: r.updatedAt })),
    ];
    return items
      .filter((i) => i.date)
      .sort((a, b) => (b.date?.toMillis?.() || 0) - (a.date?.toMillis?.() || 0))
      .slice(0, 10);
  }, [records, projects, reports]);

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "infrastructure" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Infrastructure ministry staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Infrastructure Ministry Dashboard</h1>
        <p>Infrastructure registry, projects, citizen reports, and public alerts across the DRC.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{records.length}</span>Infrastructure Records</div>
            <div className="admcrisis-stat"><span>{pendingRecords.length}</span>Pending Verification</div>
            <div className="admcrisis-stat"><span>{projects.length}</span>Infrastructure Projects</div>
            <div className="admcrisis-stat"><span>{activeReports.length}</span>Active Citizen Reports</div>
            <div className="admcrisis-stat"><span>{activeAlerts.length}</span>Active Public Alerts</div>
          </div>

          <div className="admcrisis-section">
            <h2>Pending Moderation / Review Queues</h2>
            <div className="admcrisis-row-actions">
              <Link to="/admin/infrastructure/registry"><button type="button">Infrastructure Verification ({pendingRecords.length})</button></Link>
              <Link to="/admin/infrastructure/projects"><button type="button">Project Management</button></Link>
              <Link to="/admin/infrastructure/reports"><button type="button">Citizen Reports &amp; Alerts ({activeReports.length})</button></Link>
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Infrastructure by Type</h2>
            <div className="admcrisis-list">
              {recordsByType.map(([type, count]) => (
                <div className="admcrisis-row-inline" key={type}>
                  <span>{infrastructureTypeLabel(type)}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Projects by Province</h2>
            <div className="admcrisis-list">
              {projectsByProvince.map(([province, count]) => (
                <div className="admcrisis-row-inline" key={province}>
                  <span>{province || "Unspecified"}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Projects by Stage</h2>
            <div className="admcrisis-list">
              {projectsByStage.map(([stage, count]) => (
                <div className="admcrisis-row-inline" key={stage}>
                  <span>{PROJECT_STAGE_LABELS[stage] || stage}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Recent Activity</h2>
            {recentActivity.length === 0 ? (
              <p className="admcrisis-empty">No recent activity.</p>
            ) : (
              <div className="admcrisis-list">
                {recentActivity.map((item) => (
                  <div className="admcrisis-row-inline" key={`${item.type}-${item.id}`}>
                    <span>{item.type}: {item.label}</span>
                    <span>{formatDate(item.date)}</span>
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

export default InfrastructureMinistryDashboard;
