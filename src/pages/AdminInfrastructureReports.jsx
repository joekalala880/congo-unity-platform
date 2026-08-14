import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  getInfrastructureReporterEmail,
  listAllInfrastructureReports,
  setInfrastructureReportStatus,
} from "../services/infrastructureReportsService";
import {
  createInfrastructureAlert,
  listAllInfrastructureAlerts,
  setInfrastructureAlertStatus,
} from "../services/infrastructureAlertsService";
import { createNotification } from "../services/notificationService";
import { logInfrastructureMinistryAction } from "../services/infrastructureAuditLogService";
import {
  INFRASTRUCTURE_REPORT_CATEGORIES, INFRASTRUCTURE_REPORT_STATUS_LABELS, SEVERITY_LABELS,
  infrastructureReportCategoryLabel,
} from "../services/infrastructureV9Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_ALERT = {
  category: INFRASTRUCTURE_REPORT_CATEGORIES[0].value, title: "", description: "",
  province: "", territory: "", severity: "low", startDate: "", endDate: "", safetyGuidance: "",
};

function AdminInfrastructureReports() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [reports, setReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [noteById, setNoteById] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [alertFields, setAlertFields] = useState(EMPTY_ALERT);

  const authorized = isAdmin || ministryCode === "infrastructure";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reportData, alertData] = await Promise.all([listAllInfrastructureReports(), listAllInfrastructureAlerts()]);
      setReports(reportData);
      setAlerts(alertData);
    } catch (err) {
      console.error("Failed to load infrastructure admin data:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const setStatus = async (report, status) => {
    setBusyId(report.id);
    try {
      const note = noteById[report.id] || "";
      await setInfrastructureReportStatus(report.id, status, note, report.assignedTo);
      await logInfrastructureMinistryAction(staff, { action: `infrastructure_report_${status}`, targetType: "infrastructureReport", targetId: report.id, details: note });
      setNoteById((prev) => ({ ...prev, [report.id]: "" }));
      try {
        const email = await getInfrastructureReporterEmail(report.reporterId);
        if (email) {
          await createNotification({
            to: email, from: "Congo Unity Infrastructure Ministry", type: "Infrastructure Report Update",
            message: `Your report (${infrastructureReportCategoryLabel(report.category)}) is now: ${INFRASTRUCTURE_REPORT_STATUS_LABELS[status] || status}.${note ? ` Note: ${note}` : ""}`,
            relatedRoute: "/infrastructure/report",
          });
        }
      } catch (notifyErr) {
        console.error("Failed to notify reporter:", notifyErr);
      }
      await loadAll();
    } catch (err) {
      console.error("Failed to update report status:", err);
      setError("Couldn't update this report. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const submitAlert = async (e) => {
    e.preventDefault();
    if (!alertFields.title.trim() || !alertFields.description.trim()) {
      setError("Alert title and description are required.");
      return;
    }
    try {
      const alertId = await createInfrastructureAlert(staff, alertFields);
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_alert_created", targetType: "infrastructureAlert", targetId: alertId, details: alertFields.title });
      setAlertFields(EMPTY_ALERT);
      await loadAll();
    } catch (err) {
      console.error("Failed to create alert:", err);
      setError("Couldn't create this alert. Please try again.");
    }
  };

  const toggleAlertStatus = async (alert) => {
    try {
      const nextStatus = alert.status === "active" ? "expired" : "active";
      await setInfrastructureAlertStatus(alert.id, nextStatus);
      await logInfrastructureMinistryAction(staff, { action: `infrastructure_alert_${nextStatus}`, targetType: "infrastructureAlert", targetId: alert.id, details: alert.title });
      await loadAll();
    } catch (err) {
      console.error("Failed to update alert status:", err);
      setError("Couldn't update this alert. Please try again.");
    }
  };

  const pending = reports.filter((r) => ["submitted", "under_review", "assigned", "in_progress"].includes(r.status));

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Infrastructure ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Infrastructure Reports &amp; Public Alerts</h1>
        <p>Review private citizen reports and publish safe public alerts. Never expose a reporter's identity or exact location.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
      <>
      <div className="admcrisis-section">
        <h2>Reports ({pending.length} active)</h2>
        {reports.length === 0 ? (
          <p className="admcrisis-empty">No reports yet.</p>
        ) : (
          <div className="admcrisis-list">
            {reports.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{infrastructureReportCategoryLabel(r.category)}</strong>
                    <span>{SEVERITY_LABELS[r.severity]} · {[r.territoryOrCity, r.province].filter(Boolean).join(", ")} · {INFRASTRUCTURE_REPORT_STATUS_LABELS[r.status]}</span>
                  </div>
                </div>
                <p>{r.description}</p>
                {r.photos?.map((url) => <img loading="lazy" decoding="async" key={url} src={url} alt="Reported issue" className="createbiz-image-preview" />)}
                <input
                  type="text"
                  placeholder="Note to reporter (optional)"
                  value={noteById[r.id] || ""}
                  onChange={(e) => setNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => setStatus(r, "under_review")} disabled={busyId === r.id}>Under Review</button>
                  <button type="button" onClick={() => setStatus(r, "assigned")} disabled={busyId === r.id}>Assign</button>
                  <button type="button" onClick={() => setStatus(r, "in_progress")} disabled={busyId === r.id}>In Progress</button>
                  <button type="button" onClick={() => setStatus(r, "resolved")} disabled={busyId === r.id}>Resolve</button>
                  <button type="button" className="admcrisis-reject" onClick={() => setStatus(r, "closed")} disabled={busyId === r.id}>Close</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>Publish a Public Alert</h2>
        <form className="register-form crisisform" onSubmit={submitAlert}>
          <label><span>Category</span>
            <select value={alertFields.category} onChange={(e) => setAlertFields((f) => ({ ...f, category: e.target.value }))}>
              {INFRASTRUCTURE_REPORT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label><span>Title</span><input value={alertFields.title} onChange={(e) => setAlertFields((f) => ({ ...f, title: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Description</span><textarea value={alertFields.description} onChange={(e) => setAlertFields((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Province</span><input value={alertFields.province} onChange={(e) => setAlertFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>Territory</span><input value={alertFields.territory} onChange={(e) => setAlertFields((f) => ({ ...f, territory: e.target.value }))} /></label>
          <label><span>Severity</span>
            <select value={alertFields.severity} onChange={(e) => setAlertFields((f) => ({ ...f, severity: e.target.value }))}>
              {Object.entries(SEVERITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span>Start Date</span><input type="date" value={alertFields.startDate} onChange={(e) => setAlertFields((f) => ({ ...f, startDate: e.target.value }))} /></label>
          <label><span>End Date</span><input type="date" value={alertFields.endDate} onChange={(e) => setAlertFields((f) => ({ ...f, endDate: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Safety/Advisory Guidance</span><textarea value={alertFields.safetyGuidance} onChange={(e) => setAlertFields((f) => ({ ...f, safetyGuidance: e.target.value }))} /></label>
          <div className="crisisform-actions"><button type="submit">Publish Alert</button></div>
        </form>

        <h3>All Alerts</h3>
        {alerts.length === 0 ? (
          <p className="admcrisis-empty">No alerts published yet.</p>
        ) : (
          <div className="admcrisis-list">
            {alerts.map((a) => (
              <div className="admcrisis-row-inline" key={a.id}>
                <span>{infrastructureReportCategoryLabel(a.category)} — {a.title} ({a.status})</span>
                <button type="button" onClick={() => toggleAlertStatus(a)}>{a.status === "active" ? "Expire" : "Reactivate"}</button>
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

export default AdminInfrastructureReports;
