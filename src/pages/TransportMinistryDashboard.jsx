import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listAllTransportOperators } from "../services/transportOperatorsService";
import { listAllTransportRoutes } from "../services/transportRoutesService";
import { listAllVehicleInspections } from "../services/vehicleInspectionsService";
import { listApplicationsByServiceTypes } from "../services/serviceApplicationsService";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import { transportOperatorTypeLabel, VEHICLE_INSPECTION_STATUS_LABELS } from "../services/infrastructureV9Types";
import "./AdminCrisis.css";

// Excludes driver_license — that stays Embassy-Portal-exclusive (see
// firestore.rules' canTriageServiceApplication() comment), so it never
// shows up in the Transport ministry's own permit queue.
const TRANSPORT_PERMIT_SERVICE_TYPES = [
  "commercial_transport_permit", "transport_operator_license", "freight_permit", "public_transportation_permit",
];

function TransportMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [operators, setOperators] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [operatorData, routeData, inspectionData, applicationData] = await Promise.all([
        listAllTransportOperators(), listAllTransportRoutes(), listAllVehicleInspections(),
        listApplicationsByServiceTypes(TRANSPORT_PERMIT_SERVICE_TYPES),
      ]);
      setOperators(operatorData);
      setRoutes(routeData);
      setInspections(inspectionData);
      setApplications(applicationData);
    } catch (err) {
      console.error("Failed to load Transport Ministry Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const pendingOperators = useMemo(() => operators.filter((o) => o.verificationStatus === "pending"), [operators]);
  const activeRoutes = useMemo(() => routes.filter((r) => r.status === "active"), [routes]);
  const pendingPermits = useMemo(
    () => applications.filter((a) => a.status === "submitted" || a.status === "under_review"),
    [applications]
  );

  const operatorsByType = useMemo(() => {
    const counts = {};
    operators.forEach((o) => { counts[o.operatorType] = (counts[o.operatorType] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [operators]);

  const inspectionsByStatus = useMemo(() => {
    const counts = {};
    inspections.forEach((i) => { counts[i.status] = (counts[i.status] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [inspections]);

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "transport" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Transport ministry staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Transport Ministry Dashboard</h1>
        <p>Vehicle services, transport operators, permits, and public transportation across the DRC.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{operators.length}</span>Transport Operators</div>
            <div className="admcrisis-stat"><span>{pendingOperators.length}</span>Pending Operator Verification</div>
            <div className="admcrisis-stat"><span>{activeRoutes.length}</span>Active Routes</div>
            <div className="admcrisis-stat"><span>{inspections.length}</span>Vehicle Inspections</div>
            <div className="admcrisis-stat"><span>{applications.length}</span>Transport Permit Requests</div>
          </div>

          <div className="admcrisis-section">
            <h2>Pending Moderation / Review Queues</h2>
            <div className="admcrisis-row-actions">
              <Link to="/admin/transport"><button type="button">Operator Verification ({pendingOperators.length})</button></Link>
              <Link to="/admin/transport"><button type="button">Routes &amp; Inspections</button></Link>
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Transport Permit Requests ({pendingPermits.length} pending)</h2>
            {pendingPermits.length === 0 ? (
              <p className="admcrisis-empty">No permit requests awaiting review.</p>
            ) : (
              <div className="admcrisis-list">
                {pendingPermits.map((app) => (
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
            <h2>Operators by Type</h2>
            <div className="admcrisis-list">
              {operatorsByType.map(([type, count]) => (
                <div className="admcrisis-row-inline" key={type}>
                  <span>{transportOperatorTypeLabel(type)}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Inspections by Result</h2>
            <div className="admcrisis-list">
              {inspectionsByStatus.map(([status, count]) => (
                <div className="admcrisis-row-inline" key={status}>
                  <span>{VEHICLE_INSPECTION_STATUS_LABELS[status] || status}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default TransportMinistryDashboard;
