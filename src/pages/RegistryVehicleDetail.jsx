import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import { getVehicle, listTransfers, setVehicleStatus, transferOwnership } from "../services/vehicleRegistryService";
import { VEHICLE_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function RegistryVehicleDetail() {
  const { vin } = useParams();
  const navigate = useNavigate();
  const [vehicle, setVehicle] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const [transferring, setTransferring] = useState(false);
  const [ownerTerm, setOwnerTerm] = useState("");
  const [ownerMatches, setOwnerMatches] = useState([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const v = await getVehicle(vin);
      setVehicle(v);
      if (v) setTransfers(await listTransfers(vin));
    } catch (err) {
      console.error("Failed to load vehicle:", err);
      setError("We couldn't load this vehicle. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [vin]);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const changeStatus = async (status) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !vehicle) return;
    let reason = "";
    if (status !== "active") {
      const entered = window.prompt(`Reason for marking this vehicle ${status}? (required)`);
      if (entered === null) return;
      if (!entered.trim()) { setError("A reason is required."); return; }
      reason = entered.trim();
    }
    setBusy(true);
    setError("");
    try {
      await setVehicleStatus(staffUser, vehicle, status, reason);
      showSuccess("Vehicle status updated.");
      await loadAll();
    } catch (err) {
      console.error("Failed to update vehicle status:", err);
      setError("Couldn't update this vehicle. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const searchNewOwner = async (e) => {
    e.preventDefault();
    if (!ownerTerm.trim()) return;
    setOwnerMatches([]);
    setError("");
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = ownerTerm.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) => p.citizenId && [p.citizenId, p.email, p.firstName, p.lastName].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
        .slice(0, 20);
      setOwnerMatches(found);
      if (found.length === 0) setError("No citizen with a Citizen ID matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    }
  };

  const doTransfer = async (newOwner) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !vehicle) return;
    if (!window.confirm(`Transfer this vehicle to ${newOwner.firstName || newOwner.email}?`)) return;
    const reason = window.prompt("Reason for transfer (optional)") || "";
    setBusy(true);
    setError("");
    try {
      await transferOwnership(staffUser, vehicle, newOwner, reason);
      showSuccess("Ownership transferred.");
      setTransferring(false);
      setOwnerMatches([]);
      setOwnerTerm("");
      await loadAll();
    } catch (err) {
      console.error("Failed to transfer ownership:", err);
      setError(err.message || "Couldn't transfer ownership.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="admdet-page"><p className="admdet-loading">Loading…</p></div>;
  if (!vehicle) return <div className="admdet-page"><p className="admdet-loading">Vehicle not found.</p></div>;

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/registry/vehicles")}>← Back to Vehicle Registry</button>

      <div className="admdet-header">
        <div>
          <h1>{vehicle.make} {vehicle.model} ({vehicle.year})</h1>
          <p>Plate {vehicle.plateNumber} · VIN {vehicle.vin}</p>
        </div>
        <span className={`admdet-badge admdet-badge-${badgeSuffix(vehicle.status)}`}>{VEHICLE_REGISTRY_STATUS_LABELS[vehicle.status] || vehicle.status}</span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}
      {vehicle.statusReason && <p className="admdet-note-line admdet-note-rejected">Status reason: {vehicle.statusReason}</p>}

      <div className="admdet-card">
        <h4>Registration Details</h4>
        <dl className="admdet-fields">
          <div><dt>Owner Citizen ID</dt><dd>{vehicle.ownerCitizenId}</dd></div>
          <div><dt>Insurance Status</dt><dd>{vehicle.insuranceStatus || "Not tracked"}</dd></div>
          <div><dt>Inspection Status</dt><dd>{vehicle.inspectionStatus || "Not tracked"}</dd></div>
        </dl>
        <p className="admdet-note-line">
          Public verification: <Link to={`/verify/vehicle/${vehicle.plateNumber}`} className="admdet-note-info">/verify/vehicle/{vehicle.plateNumber}</Link>
        </p>
      </div>

      <div className="admdet-actions">
        {vehicle.status !== "active" && <button type="button" onClick={() => changeStatus("active")} disabled={busy}>Reactivate</button>}
        {vehicle.status !== "suspended" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("suspended")} disabled={busy}>Suspend</button>}
        {vehicle.status !== "archived" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("archived")} disabled={busy}>Archive</button>}
        <button type="button" onClick={() => setTransferring((t) => !t)} disabled={busy}>{transferring ? "Cancel Transfer" : "Transfer Ownership"}</button>
      </div>

      {transferring && (
        <div className="admdet-card">
          <h4>Transfer Ownership</h4>
          <form className="admapp-filters" onSubmit={searchNewOwner}>
            <input type="text" placeholder="Search for the new owner…" value={ownerTerm} onChange={(e) => setOwnerTerm(e.target.value)} />
            <button type="submit" className="admapt-btn-primary">Search</button>
          </form>
          {ownerMatches.length > 0 && (
            <div className="admapp-list" style={{ marginTop: 10 }}>
              {ownerMatches.map((p) => (
                <button type="button" key={p.id} className="admapp-row admapt-row-btn" onClick={() => doTransfer(p)} disabled={busy}>
                  <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                  <p className="admapp-row-meta">{p.citizenId} · {p.email}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="admdet-card">
        <h4>Ownership History</h4>
        {transfers.length === 0 ? (
          <p className="admdet-empty">No transfers yet — original registration only.</p>
        ) : (
          transfers.map((t) => (
            <p key={t.id} className="admdet-note-line">
              {formatDateTime(t.transferredAt)} — transferred{t.reason ? `: ${t.reason}` : "."}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export default RegistryVehicleDetail;
