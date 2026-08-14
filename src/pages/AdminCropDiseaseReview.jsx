import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  getCropDiseaseReporterEmail,
  listAllCropDiseaseReports,
  setCropDiseaseReportStatus,
  CROP_DISEASE_STATUS_LABELS,
  severityLabel,
} from "../services/cropDiseaseReportsService";
import { createNotification } from "../services/notificationService";
import { logAgricultureMinistryAction } from "../services/agricultureAuditLogService";
import {
  AGRICULTURE_ALERT_CATEGORIES,
  createAgricultureAlert,
  listAllAgricultureAlerts,
  setAgricultureAlertStatus,
  agricultureAlertCategoryLabel,
} from "../services/agricultureAlertsService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_ALERT = {
  alertCategory: AGRICULTURE_ALERT_CATEGORIES[0].value, title: "", description: "",
  province: "", territory: "", severity: "low", startDate: "", endDate: "", safetyGuidance: "",
};

function AdminCropDiseaseReview() {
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

  const authorized = isAdmin || ministryCode === "agriculture";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [reportData, alertData] = await Promise.all([listAllCropDiseaseReports(), listAllAgricultureAlerts()]);
      setReports(reportData);
      setAlerts(alertData);
    } catch (err) {
      console.error("Failed to load crop disease admin data:", err);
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
      await setCropDiseaseReportStatus(report.id, status, note);
      await logAgricultureMinistryAction(staff, { action: `crop_disease_report_${status}`, targetType: "cropDiseaseReport", targetId: report.id, details: note });
      setNoteById((prev) => ({ ...prev, [report.id]: "" }));
      try {
        const email = await getCropDiseaseReporterEmail(report.reporterId);
        if (email) {
          await createNotification({
            to: email, from: "Congo Unity Agriculture Ministry", type: "Crop Disease Report Update",
            message: `Your crop disease report for "${report.crop}" is now: ${CROP_DISEASE_STATUS_LABELS[status] || status}.${note ? ` Note: ${note}` : ""}`,
            relatedRoute: "/agriculture/report-crop-disease",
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
      const alertId = await createAgricultureAlert(staff, alertFields);
      await logAgricultureMinistryAction(staff, { action: "public_alert_created", targetType: "agricultureAlert", targetId: alertId, details: alertFields.title });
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
      await setAgricultureAlertStatus(alert.id, nextStatus);
      await logAgricultureMinistryAction(staff, { action: `agriculture_alert_${nextStatus}`, targetType: "agricultureAlert", targetId: alert.id, details: alert.title });
      await loadAll();
    } catch (err) {
      console.error("Failed to update alert status:", err);
      setError("Couldn't update this alert. Please try again.");
    }
  };

  const pending = reports.filter((r) => r.status === "submitted" || r.status === "under_review");

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Agriculture ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Crop Disease Reports &amp; Agriculture Alerts</h1>
        <p>Review private farmer reports and publish safe public alerts. Never expose a reporter's identity or exact location.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
      <>
      <div className="admcrisis-section">
        <h2>Pending Reports ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="admcrisis-empty">No reports awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pending.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.crop} — {r.suspectedDisease}</strong>
                    <span>{severityLabel(r.severity)} · {[r.territory, r.province].filter(Boolean).join(", ")} · {CROP_DISEASE_STATUS_LABELS[r.status]}</span>
                  </div>
                </div>
                <p>{r.description}</p>
                {r.photoUrl && <img loading="lazy" decoding="async" src={r.photoUrl} alt="Reported crop" className="createbiz-image-preview" />}
                <input
                  type="text"
                  placeholder="Note to reporter (optional)"
                  value={noteById[r.id] || ""}
                  onChange={(e) => setNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => setStatus(r, "under_review")} disabled={busyId === r.id}>Mark Under Review</button>
                  <button type="button" onClick={() => setStatus(r, "more_info_requested")} disabled={busyId === r.id}>Request More Info</button>
                  <button type="button" onClick={() => setStatus(r, "verified")} disabled={busyId === r.id}>Verify</button>
                  <button type="button" className="admcrisis-reject" onClick={() => setStatus(r, "rejected")} disabled={busyId === r.id}>Reject</button>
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
            <select value={alertFields.alertCategory} onChange={(e) => setAlertFields((f) => ({ ...f, alertCategory: e.target.value }))}>
              {AGRICULTURE_ALERT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label><span>Title</span><input value={alertFields.title} onChange={(e) => setAlertFields((f) => ({ ...f, title: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Description</span><textarea value={alertFields.description} onChange={(e) => setAlertFields((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Province</span><input value={alertFields.province} onChange={(e) => setAlertFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>Territory</span><input value={alertFields.territory} onChange={(e) => setAlertFields((f) => ({ ...f, territory: e.target.value }))} /></label>
          <label><span>Severity</span>
            <select value={alertFields.severity} onChange={(e) => setAlertFields((f) => ({ ...f, severity: e.target.value }))}>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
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
                <span>{agricultureAlertCategoryLabel(a.alertCategory)} — {a.title} ({a.status})</span>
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

export default AdminCropDiseaseReview;
