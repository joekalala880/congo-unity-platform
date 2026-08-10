import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import { listProperties, registerProperty } from "../services/propertyRegistryService";
import { listRegistrations } from "../services/businessRegistryService";
import { PROPERTY_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

const EMPTY_FORM = { parcelId: "", province: "", territoryOrCity: "", titleInfo: "" };

// Property/Land Registry — the most restricted registry in this pass (see
// firestore.rules' canStaffPropertyRegistry(), which deliberately excludes
// even registry_admin). No public verification page exists for this
// registry at all.
function RegistryProperties() {
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [ownerType, setOwnerType] = useState("citizen");
  const [ownerTerm, setOwnerTerm] = useState("");
  const [ownerMatches, setOwnerMatches] = useState([]);
  const [businessMatches, setBusinessMatches] = useState([]);
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setProperties(await listProperties());
    } catch (err) {
      console.error("Failed to load the property registry:", err);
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
    setBusinessMatches([]);
    setError("");
    const needle = ownerTerm.trim().toLowerCase();
    try {
      if (ownerType === "citizen") {
        const snap = await getDocs(collection(db, "congoleseProfiles"));
        const found = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((p) => p.citizenId && [p.citizenId, p.email, p.firstName, p.lastName].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
          .slice(0, 20);
        setOwnerMatches(found);
        if (found.length === 0) setError("No citizen with a Citizen ID matches that search.");
      } else {
        const all = await listRegistrations();
        const found = all.filter((r) => [r.registrationNumber, r.businessName].filter(Boolean).some((v) => v.toLowerCase().includes(needle))).slice(0, 20);
        setBusinessMatches(found);
        if (found.length === 0) setError("No registered business matches that search.");
      }
    } catch (err) {
      console.error("Failed to search for an owner:", err);
      setError("Search failed. Please try again.");
    }
  };

  const submitForm = async (e) => {
    e.preventDefault();
    const staffUser = auth.currentUser;
    if (!staffUser || !selectedOwner) return;
    setSaving(true);
    setError("");
    try {
      const owner = ownerType === "citizen"
        ? { type: "citizen", userId: selectedOwner.userId }
        : { type: "business", registrationNumber: selectedOwner.registrationNumber };
      await registerProperty(staffUser, form, owner);
      setForm(EMPTY_FORM);
      setSelectedOwner(null);
      await load();
    } catch (err) {
      console.error("Failed to register property:", err);
      setError(err.message || "Couldn't register this property.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Property / Land Registry</h1>
        <p>Restricted access — Property Registry Officers and Super Admins only.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-card admapt-form-card">
        <h4>Register a Property</h4>

        {!selectedOwner && (
          <>
            <div className="admapt-field" style={{ marginBottom: 10 }}>
              <span>Owner type</span>
              <select value={ownerType} onChange={(e) => { setOwnerType(e.target.value); setOwnerMatches([]); setBusinessMatches([]); }}>
                <option value="citizen">Citizen</option>
                <option value="business">Registered Business</option>
              </select>
            </div>
            <form className="admapp-filters" onSubmit={searchOwner}>
              <input type="text" placeholder={ownerType === "citizen" ? "Search for the owner…" : "Search registered businesses…"} value={ownerTerm} onChange={(e) => setOwnerTerm(e.target.value)} />
              <button type="submit" className="admapt-btn-primary">Search</button>
            </form>
          </>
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
        {businessMatches.length > 0 && !selectedOwner && (
          <div className="admapp-list" style={{ marginTop: 10 }}>
            {businessMatches.map((r) => (
              <button type="button" key={r.registrationNumber} className="admapp-row admapt-row-btn" onClick={() => { setSelectedOwner(r); setBusinessMatches([]); }}>
                <div className="admapp-row-title"><strong>{r.businessName}</strong></div>
                <p className="admapp-row-meta">{r.registrationNumber}</p>
              </button>
            ))}
          </div>
        )}

        {selectedOwner && (
          <form className="admapt-form" onSubmit={submitForm}>
            <p className="admdet-note-line">
              Owner: <strong>{ownerType === "citizen" ? `${selectedOwner.firstName} ${selectedOwner.lastName}` : selectedOwner.businessName}</strong>
            </p>
            <label className="admapt-field"><span>Parcel Identifier</span><input type="text" value={form.parcelId} onChange={(e) => setForm((f) => ({ ...f, parcelId: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Province</span><input type="text" value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Territory / City</span><input type="text" value={form.territoryOrCity} onChange={(e) => setForm((f) => ({ ...f, territoryOrCity: e.target.value }))} required /></label>
            <label className="admapt-field"><span>Title Information</span><textarea value={form.titleInfo} onChange={(e) => setForm((f) => ({ ...f, titleInfo: e.target.value }))} rows={2} required /></label>
            <div className="admapt-form-actions">
              <button type="submit" disabled={saving} className="admapt-btn-primary">{saving ? "Registering…" : "Register Property"}</button>
              <button type="button" className="admapt-btn-secondary" onClick={() => { setSelectedOwner(null); setForm(EMPTY_FORM); }}>Cancel</button>
            </div>
          </form>
        )}
      </div>

      <h3 className="admapt-section-title">Registered Properties ({properties.length})</h3>
      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : properties.length === 0 ? (
        <p className="admapp-empty">No properties registered yet.</p>
      ) : (
        <div className="admapp-list">
          {properties.map((p) => (
            <Link to={`/registry/properties/${p.parcelId}`} className="admapp-row" key={p.parcelId}>
              <div className="admapp-row-title">
                <strong>{p.parcelId}</strong>
                <span className={`admapp-badge admapp-badge-${badgeSuffix(p.status)}`}>{PROPERTY_REGISTRY_STATUS_LABELS[p.status] || p.status}</span>
              </div>
              <p className="admapp-row-meta">{p.territoryOrCity}, {p.province}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default RegistryProperties;
