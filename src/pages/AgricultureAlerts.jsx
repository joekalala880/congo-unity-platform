import { useEffect, useMemo, useState } from "react";
import { agricultureAlertCategoryLabel, listActiveAgricultureAlerts } from "../services/agricultureAlertsService";
import { severityLabel } from "../services/cropDiseaseReportsService";
import "./Crisis.css";

// Public, verified-only alerts — ministry/admin-entered (see
// agricultureAlertsService.js's header comment: no weather data is
// fabricated here).
function AgricultureAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [province, setProvince] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        setAlerts(await listActiveAgricultureAlerts());
      } catch (err) {
        console.error("Failed to load agriculture alerts:", err);
        setError("We couldn't load agriculture alerts right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return alerts.filter((a) => !province.trim() || (a.province || "").toLowerCase().includes(province.trim().toLowerCase()));
  }, [alerts, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Agriculture Alerts</h1>
        <p>Verified drought, flood, storm, disease, pest, and market alerts from the Agriculture Ministry.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card"><h3>No active alerts</h3><p>Check back later, or adjust your province filter.</p></div>
      ) : (
        <div className="cards">
          {filtered.map((a) => (
            <div className="card" key={a.id}>
              <span className={`crisiscenter-urgency crisiscenter-urgency-${a.severity === "high" ? "high" : a.severity === "medium" ? "medium" : "low"}`}>
                {agricultureAlertCategoryLabel(a.alertCategory)} · {severityLabel(a.severity)}
              </span>
              <h3>{a.title}</h3>
              <p>{a.description}</p>
              <p><strong>Location:</strong> {[a.territory, a.province].filter(Boolean).join(", ") || "Nationwide"}</p>
              {(a.startDate || a.endDate) && <p><strong>Period:</strong> {a.startDate || "—"} to {a.endDate || "—"}</p>}
              {a.safetyGuidance && <p><strong>Guidance:</strong> {a.safetyGuidance}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AgricultureAlerts;
