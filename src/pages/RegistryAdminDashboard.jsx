import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listRegistryEntries } from "../services/nationalRegistryService";
import { listRegistrations } from "../services/businessRegistryService";
import { listVehicles } from "../services/vehicleRegistryService";
import { listProperties } from "../services/propertyRegistryService";
import { listRegistryAuditLogs } from "../services/registryAuditService";
import useUserRole from "../hooks/useUserRole";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const DAY_MS = 24 * 60 * 60 * 1000;

function isNewThisWeek(createdAt) {
  const ms = createdAt?.toMillis?.() || 0;
  return ms >= Date.now() - 7 * DAY_MS;
}

// Registry Admin Dashboard — registry_admin/admin only (property, being
// more restricted, is deliberately excluded from registry_admin's staffing
// rights elsewhere, but its TOTALS are still shown here for visibility —
// a count is not the same exposure as record access).
function RegistryAdminDashboard() {
  const { isAdmin } = useUserRole();
  const [citizens, setCitizens] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [properties, setProperties] = useState([]);
  const [activity, setActivity] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [c, b, v, p] = await Promise.all([listRegistryEntries(), listRegistrations(), listVehicles(), listProperties()]);
        setCitizens(c);
        setBusinesses(b);
        setVehicles(v);
        setProperties(p);

        // registryAuditLogs read is scoped per registryType — a
        // registry_admin passes all four; a narrower staffer landing here
        // (shouldn't normally, page is admin/registry_admin-gated) would
        // just see fewer of these resolve, not an error.
        const logs = await Promise.all([
          listRegistryAuditLogs("citizen").catch(() => []),
          listRegistryAuditLogs("business").catch(() => []),
          listRegistryAuditLogs("vehicle").catch(() => []),
          listRegistryAuditLogs("property").catch(() => []),
        ]);
        setActivity(logs.flat().sort((a, b2) => (b2.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0)).slice(0, 30));
      } catch (err) {
        console.error("Failed to load Registry Admin Dashboard:", err);
        setError("Couldn't load the dashboard. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const suspendedCount = citizens.filter((c) => c.status === "suspended").length
    + businesses.filter((b) => b.status === "suspended").length
    + vehicles.filter((v) => v.status === "suspended").length;
  const pendingCount = businesses.filter((b) => b.status === "pending").length;
  const newThisWeek = [...citizens, ...businesses, ...vehicles, ...properties].filter((r) => isNewThisWeek(r.createdAt)).length;
  const disputedCount = properties.filter((p) => p.status === "disputed").length;

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Registry Administration</h1>
        <p>National Registry Platform overview — Citizen, Business, Vehicle, and Property registries.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : (
        <>
          <div className="admdet-grid" style={{ marginBottom: 28 }}>
            <div className="admdet-card"><h4>Total Citizens</h4><p style={{ fontSize: 28, color: "#d9a441", margin: "6px 0" }}>{citizens.length}</p></div>
            <div className="admdet-card"><h4>Total Businesses</h4><p style={{ fontSize: 28, color: "#d9a441", margin: "6px 0" }}>{businesses.length}</p></div>
            <div className="admdet-card"><h4>Total Vehicles</h4><p style={{ fontSize: 28, color: "#d9a441", margin: "6px 0" }}>{vehicles.length}</p></div>
            <div className="admdet-card"><h4>Total Properties</h4><p style={{ fontSize: 28, color: "#d9a441", margin: "6px 0" }}>{properties.length}</p></div>
            <div className="admdet-card"><h4>New This Week</h4><p style={{ fontSize: 28, color: "#4cbf6f", margin: "6px 0" }}>{newThisWeek}</p></div>
            <div className="admdet-card"><h4>Suspended Records</h4><p style={{ fontSize: 28, color: "#e07b73", margin: "6px 0" }}>{suspendedCount}</p></div>
            <div className="admdet-card"><h4>Pending Reviews</h4><p style={{ fontSize: 28, color: "#6ea8e8", margin: "6px 0" }}>{pendingCount}</p></div>
            <div className="admdet-card"><h4>Disputed Properties</h4><p style={{ fontSize: 28, color: "#e07b73", margin: "6px 0" }}>{disputedCount}</p></div>
          </div>

          <h3 className="admapt-section-title" style={{ marginBottom: 14 }}>Quick Links</h3>
          <div className="admapp-list" style={{ marginBottom: 28 }}>
            <Link to="/registry/citizens" className="admapp-row"><div className="admapp-row-title"><strong>National Citizen Registry</strong></div></Link>
            <Link to="/registry/businesses" className="admapp-row"><div className="admapp-row-title"><strong>Business Registry</strong></div></Link>
            <Link to="/registry/vehicles" className="admapp-row"><div className="admapp-row-title"><strong>Vehicle Registry</strong></div></Link>
            {isAdmin && <Link to="/registry/properties" className="admapp-row"><div className="admapp-row-title"><strong>Property Registry</strong></div></Link>}
            <Link to="/registry/search" className="admapp-row"><div className="admapp-row-title"><strong>Universal Registry Search</strong></div></Link>
          </div>

          <h3 className="admapt-section-title">Recent Registry Activity</h3>
          {activity.length === 0 ? (
            <p className="admapp-empty">No activity yet.</p>
          ) : (
            <div className="admdet-card">
              {activity.map((log) => (
                <p key={log.id} className="admdet-note-line">
                  {formatDateTime(log.createdAt)} — [{log.registryType}] {log.type}: {log.message}
                </p>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default RegistryAdminDashboard;
