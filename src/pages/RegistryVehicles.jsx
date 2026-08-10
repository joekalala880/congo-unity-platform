import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import { listVehicles, registerVehicle } from "../services/vehicleRegistryService";
import { VEHICLE_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

const EMPTY_FORM = { vin: "", plateNumber: "", make: "", model: "", year: "" };

function RegistryVehicles() {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [ownerTerm, setOwnerTerm] = useState("");
  const [ownerMatches, setOwnerMatches] = useState([]);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setVehicles(await listVehicles());
    } catch (err) {
      console.error("Failed to load the vehicle registry:", err);
      setError("Couldn't load the registry. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, []);

  const searchOwner = async (e) => {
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

  const submitForm = async (e) => {
    e.preventDefault();
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    setSaving(true);
    setError("");
    try {
      await registerVehicle(staffUser, selectedOwner, form);
      setForm(EMPTY_FORM);
      setSelectedOwner(null);
      setOwnerMatches([]);
      setOwnerTerm("");
      await load();
    } catch (err) {
      console.error("Failed to register vehicle:", err);
      setError(err.message || "Couldn't register this vehicle.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Vehicle Registry</h1>
        <p>Register vehicles and manage plate/VIN records.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-card admapt-form-card">
        <h4>Register a Vehicle</h4>

        {!selectedOwner && (
          <form className="admapp-filters" onSubmit={searchOwner}>
            <input type="text" placeholder="Search for the owner by name, email, or Citizen ID…" value={ownerTerm} onChange={(e) => setOwnerTerm(e.target.value)} />
            <button type="submit" className="admapt-btn-primary">Search</button>
          </form>
        )}

        {ownerMatches.length > 0 && !selectedOwner && (
          <div className="admapp-list" style={{ marginTop: 10 }}>
            {ownerMatches.map((p) => (
              <button type="button" key={p.id} className="admapp-row admapt-row-btn" onClick={() => { setSelectedOwner(p); setOwnerMatches([]); }}>
                <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                <p className="admapp-row-meta">{p.citizenId} · {p.email}</p>
              </button>
            ))}
          </div>
        )}

        {selectedOwner && (
          <form className="admapt-form" onSubmit={submitForm}>
            <p className="admdet-note-line">Owner: <strong>{selectedOwner.firstName} {selectedOwner.lastName}</strong> ({selectedOwner.citizenId})</p>
            <label className="admapt-field"><span>VIN</span><input type="text" value={form.vin} onChange={(e) => setForm((f) => ({ ...f, vin: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Plate Number</span><input type="text" value={form.plateNumber} onChange={(e) => setForm((f) => ({ ...f, plateNumber: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Make</span><input type="text" value={form.make} onChange={(e) => setForm((f) => ({ ...f, make: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Model</span><input type="text" value={form.model} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Year</span><input type="number" value={form.year} onChange={(e) => setForm((f) => ({ ...f, year: e.target.value }))} required /></label>
            <div className="admapt-form-actions">
              <button type="submit" disabled={saving} className="admapt-btn-primary">{saving ? "Registering…" : "Register Vehicle"}</button>
              <button type="button" className="admapt-btn-secondary" onClick={() => { setSelectedOwner(null); setForm(EMPTY_FORM); }}>Cancel</button>
            </div>
          </form>
        )}
      </div>

      <h3 className="admapt-section-title">Registered Vehicles ({vehicles.length})</h3>
      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : vehicles.length === 0 ? (
        <p className="admapp-empty">No vehicles registered yet.</p>
      ) : (
        <div className="admapp-list">
          {vehicles.map((v) => (
            <Link to={`/registry/vehicles/${v.vin}`} className="admapp-row" key={v.vin}>
              <div className="admapp-row-title">
                <strong>{v.make} {v.model} ({v.year})</strong>
                <span className={`admapp-badge admapp-badge-${badgeSuffix(v.status)}`}>{VEHICLE_REGISTRY_STATUS_LABELS[v.status] || v.status}</span>
              </div>
              <p className="admapp-row-meta">Plate {v.plateNumber} · VIN {v.vin}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default RegistryVehicles;
