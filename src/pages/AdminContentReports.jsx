import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { CONTENT_REPORT_TARGET_LABELS, listAllContentReports, setContentReportStatus } from "../services/contentReportsService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const STATUS_LABELS = { pending: "Pending", reviewed: "Reviewed", dismissed: "Dismissed", actioned: "Actioned" };

function AdminContentReports() {
  const [admin, setAdmin] = useState(null);
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listAllContentReports();
      setReports(data);
    } catch (err) {
      console.error("Failed to load content reports:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const setStatus = async (report, status) => {
    setBusyId(report.id);
    try {
      await setContentReportStatus(report.id, status);
      await loadAll();
    } catch (err) {
      console.error("Failed to update report:", err);
      setError("Couldn't update this report. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = reports.filter((r) => r.status === "pending");
  const decided = reports.filter((r) => r.status !== "pending");

  if (!admin) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Content Reports</h1>
        <p>Fraud &amp; moderation queue for investment opportunities, marketplace listings, startups, cooperatives, agricultural opportunities/grants, and buyer/supplier profiles. Fake business, scam job, and abusive-employer reports are handled in their own existing queues.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Reports</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No pending reports.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((report) => (
                  <div className="admcrisis-row" key={report.id}>
                    <div className="admcrisis-row-title">
                      <strong>{report.targetTitle}</strong>
                      <span>{CONTENT_REPORT_TARGET_LABELS[report.targetType] || report.targetType}</span>
                    </div>
                    <p>{report.reason}</p>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === report.id} onClick={() => setStatus(report, "reviewed")}>Mark Reviewed</button>
                      <button type="button" disabled={busyId === report.id} onClick={() => setStatus(report, "actioned")}>Mark Actioned</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === report.id} onClick={() => setStatus(report, "dismissed")}>Dismiss</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Reviewed / Dismissed / Actioned</h2>
            {decided.length === 0 ? (
              <p className="admcrisis-empty">No decided reports yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decided.map((report) => (
                  <div className="admcrisis-row-inline" key={report.id}>
                    <span>{report.targetTitle} — {report.reason}</span>
                    <span className="startup-badge">{STATUS_LABELS[report.status] || report.status}</span>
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

export default AdminContentReports;
