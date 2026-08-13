import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  listAllTransportOperators,
  rejectTransportOperator,
  verifyTransportOperator,
} from "../services/transportOperatorsService";
import { createTransportRoute, listAllTransportRoutes, setTransportRouteStatus } from "../services/transportRoutesService";
import { createVehicleInspection, listAllVehicleInspections } from "../services/vehicleInspectionsService";
import { createNotification } from "../services/notificationService";
import { logInfrastructureMinistryAction } from "../services/infrastructureAuditLogService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import {
  TRANSPORT_MODE_LABELS, VEHICLE_INSPECTION_STATUS_LABELS, VERIFICATION_STATUS_LABELS,
  transportOperatorTypeLabel,
} from "../services/infrastructureV9Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_ROUTE = { mode: "bus", operatorId: "", routeName: "", origin: "", destination: "", stops: "", scheduleInfo: "", scheduleVerified: false, contactInfo: "", province: DRC_PROVINCES[0] };
const EMPTY_INSPECTION = { vin: "", inspectionCenterName: "", inspectionDate: "", expirationDate: "", inspectorName: "", status: "pending", notes: "" };

function AdminTransportPortal() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [operators, setOperators] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [rejectNoteById, setRejectNoteById] = useState({});
  const [routeFields, setRouteFields] = useState(EMPTY_ROUTE);
  const [inspectionFields, setInspectionFields] = useState(EMPTY_INSPECTION);

  const authorized = isAdmin || ministryCode === "transport";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [operatorData, routeData, inspectionData] = await Promise.all([
        listAllTransportOperators(), listAllTransportRoutes(), listAllVehicleInspections(),
      ]);
      setOperators(operatorData);
      setRoutes(routeData);
      setInspections(inspectionData);
    } catch (err) {
      console.error("Failed to load Transport admin data:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const approveOperator = async (operator) => {
    setBusyId(operator.id);
    try {
      await verifyTransportOperator(operator.id);
      await logInfrastructureMinistryAction(staff, { action: "transport_operator_verified", targetType: "transportOperator", targetId: operator.id, details: operator.name });
      if (operator.contactEmail) {
        await createNotification({
          to: operator.contactEmail, from: "Congo Unity Transport Ministry", type: "Transport Operator Update",
          message: `Your operator "${operator.name}" was verified and is now listed publicly.`, relatedRoute: "/transport/operators/mine",
        });
      }
      await loadAll();
    } catch (err) {
      console.error("Failed to verify operator:", err);
      setError("Couldn't verify this operator. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const rejectOperator = async (operator) => {
    const note = (rejectNoteById[operator.id] || "").trim();
    setBusyId(operator.id);
    try {
      await rejectTransportOperator(operator.id, note);
      await logInfrastructureMinistryAction(staff, { action: "transport_operator_rejected", targetType: "transportOperator", targetId: operator.id, details: note });
      setRejectNoteById((prev) => ({ ...prev, [operator.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject operator:", err);
      setError("Couldn't reject this operator. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const submitRoute = async (e) => {
    e.preventDefault();
    if (!routeFields.routeName.trim()) {
      setError("Route name is required.");
      return;
    }
    try {
      const id = await createTransportRoute(staff, {
        ...routeFields, stops: routeFields.stops.split(",").map((s) => s.trim()).filter(Boolean),
      });
      await logInfrastructureMinistryAction(staff, { action: "transport_route_created", targetType: "transportRoute", targetId: id, details: routeFields.routeName });
      setRouteFields(EMPTY_ROUTE);
      await loadAll();
    } catch (err) {
      console.error("Failed to create route:", err);
      setError("Couldn't create this route. Please try again.");
    }
  };

  const toggleRouteStatus = async (route) => {
    try {
      const nextStatus = route.status === "active" ? "suspended" : "active";
      await setTransportRouteStatus(route.id, nextStatus);
      await logInfrastructureMinistryAction(staff, { action: "transport_route_status_changed", targetType: "transportRoute", targetId: route.id, details: nextStatus });
      await loadAll();
    } catch (err) {
      console.error("Failed to update route status:", err);
      setError("Couldn't update this route. Please try again.");
    }
  };

  const submitInspection = async (e) => {
    e.preventDefault();
    if (!inspectionFields.vin.trim()) {
      setError("A VIN is required.");
      return;
    }
    try {
      const id = await createVehicleInspection(staff, inspectionFields);
      await logInfrastructureMinistryAction(staff, { action: "vehicle_inspection_recorded", targetType: "vehicleInspection", targetId: id, details: inspectionFields.vin });
      setInspectionFields(EMPTY_INSPECTION);
      await loadAll();
    } catch (err) {
      console.error("Failed to record inspection:", err);
      setError(err.message || "Couldn't record this inspection. It must reference an existing vehicle registry VIN.");
    }
  };

  const pendingOperators = operators.filter((o) => o.verificationStatus === "pending");

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Transport ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Transport Ministry Administration</h1>
        <p>Verify operators, manage public transportation routes, and record vehicle inspections.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>Pending Operator Verification ({pendingOperators.length})</h2>
        {pendingOperators.length === 0 ? (
          <p className="admcrisis-empty">No operators awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pendingOperators.map((o) => (
              <div className="admcrisis-row" key={o.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{o.name}</strong>
                    <span>{transportOperatorTypeLabel(o.operatorType)} · {[o.city, o.province].filter(Boolean).join(", ")}</span>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectNoteById[o.id] || ""}
                  onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [o.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => approveOperator(o)} disabled={busyId === o.id}>Verify</button>
                  <button type="button" className="admcrisis-reject" onClick={() => rejectOperator(o)} disabled={busyId === o.id}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>All Operators ({operators.length})</h2>
        {loading ? <p>Loading…</p> : (
          <div className="admcrisis-list">
            {operators.map((o) => (
              <div className="admcrisis-row-inline" key={o.id}>
                <span>{o.name} — {VERIFICATION_STATUS_LABELS[o.verificationStatus]} · {o.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>Public Transportation Routes</h2>
        <form className="register-form crisisform" onSubmit={submitRoute}>
          <label><span>Mode</span>
            <select value={routeFields.mode} onChange={(e) => setRouteFields((f) => ({ ...f, mode: e.target.value }))}>
              {Object.entries(TRANSPORT_MODE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label><span>Route Name</span><input value={routeFields.routeName} onChange={(e) => setRouteFields((f) => ({ ...f, routeName: e.target.value }))} required /></label>
          <label><span>Origin</span><input value={routeFields.origin} onChange={(e) => setRouteFields((f) => ({ ...f, origin: e.target.value }))} /></label>
          <label><span>Destination</span><input value={routeFields.destination} onChange={(e) => setRouteFields((f) => ({ ...f, destination: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Stops (comma-separated)</span><input value={routeFields.stops} onChange={(e) => setRouteFields((f) => ({ ...f, stops: e.target.value }))} /></label>
          <label><span>Province</span>
            <select value={routeFields.province} onChange={(e) => setRouteFields((f) => ({ ...f, province: e.target.value }))}>
              {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label><span>Contact Info</span><input value={routeFields.contactInfo} onChange={(e) => setRouteFields((f) => ({ ...f, contactInfo: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Schedule Info</span><textarea value={routeFields.scheduleInfo} onChange={(e) => setRouteFields((f) => ({ ...f, scheduleInfo: e.target.value }))} /></label>
          <label>
            <span>Schedule Verified Against Real Operator</span>
            <input type="checkbox" checked={routeFields.scheduleVerified} onChange={(e) => setRouteFields((f) => ({ ...f, scheduleVerified: e.target.checked }))} />
          </label>
          <div className="crisisform-actions"><button type="submit">Add Route</button></div>
        </form>

        <div className="admcrisis-list">
          {routes.map((r) => (
            <div className="admcrisis-row-inline" key={r.id}>
              <span>{TRANSPORT_MODE_LABELS[r.mode]} — {r.routeName} ({r.status})</span>
              <button type="button" onClick={() => toggleRouteStatus(r)}>{r.status === "active" ? "Suspend" : "Reactivate"}</button>
            </div>
          ))}
        </div>
      </div>

      <div className="admcrisis-section">
        <h2>Vehicle Inspections</h2>
        <form className="register-form crisisform" onSubmit={submitInspection}>
          <label><span>Vehicle VIN</span><input value={inspectionFields.vin} onChange={(e) => setInspectionFields((f) => ({ ...f, vin: e.target.value }))} required /></label>
          <label><span>Inspection Center</span><input value={inspectionFields.inspectionCenterName} onChange={(e) => setInspectionFields((f) => ({ ...f, inspectionCenterName: e.target.value }))} /></label>
          <label><span>Inspection Date</span><input type="date" value={inspectionFields.inspectionDate} onChange={(e) => setInspectionFields((f) => ({ ...f, inspectionDate: e.target.value }))} /></label>
          <label><span>Expiration Date</span><input type="date" value={inspectionFields.expirationDate} onChange={(e) => setInspectionFields((f) => ({ ...f, expirationDate: e.target.value }))} /></label>
          <label><span>Inspector Name</span><input value={inspectionFields.inspectorName} onChange={(e) => setInspectionFields((f) => ({ ...f, inspectorName: e.target.value }))} /></label>
          <label><span>Result</span>
            <select value={inspectionFields.status} onChange={(e) => setInspectionFields((f) => ({ ...f, status: e.target.value }))}>
              {Object.entries(VEHICLE_INSPECTION_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="crisisform-full"><span>Notes</span><textarea value={inspectionFields.notes} onChange={(e) => setInspectionFields((f) => ({ ...f, notes: e.target.value }))} /></label>
          <div className="crisisform-actions"><button type="submit">Record Inspection</button></div>
        </form>

        <div className="admcrisis-list">
          {inspections.map((i) => (
            <div className="admcrisis-row-inline" key={i.id}>
              <span>VIN {i.vin} — {VEHICLE_INSPECTION_STATUS_LABELS[i.status]} ({i.inspectionDate || "no date"})</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default AdminTransportPortal;
