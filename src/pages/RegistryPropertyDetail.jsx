import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import { getProperty, listTransfers, setPropertyStatus, transferProperty } from "../services/propertyRegistryService";
import { listRegistrations } from "../services/businessRegistryService";
import { PROPERTY_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function RegistryPropertyDetail() {
  const { parcelId } = useParams();
  const navigate = useNavigate();
  const [property, setProperty] = useState(null);
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");

  const [transferring, setTransferring] = useState(false);
  const [ownerType, setOwnerType] = useState("citizen");
  const [ownerTerm, setOwnerTerm] = useState("");
  const [ownerMatches, setOwnerMatches] = useState([]);
  const [businessMatches, setBusinessMatches] = useState([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const p = await getProperty(parcelId);
      setProperty(p);
      if (p) setTransfers(await listTransfers(parcelId));
    } catch (err) {
      console.error("Failed to load property:", err);
      setError("We couldn't load this property. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [parcelId]);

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
    if (!staffUser || !property) return;
    let reason = "";
    if (status === "disputed" || status === "archived") {
      const entered = window.prompt(`Reason for marking this property ${status}? (required)`);
      if (entered === null) return;
      if (!entered.trim()) { setError("A reason is required."); return; }
      reason = entered.trim();
    }
    setBusy(true);
    setError("");
    try {
      await setPropertyStatus(staffUser, property, status, reason);
      showSuccess("Property status updated.");
      await loadAll();
    } catch (err) {
      console.error("Failed to update property status:", err);
      setError("Couldn't update this property. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const searchNewOwner = async (e) => {
    e.preventDefault();
    if (!ownerTerm.trim()) return;
    setOwnerMatches([]);
    setBusinessMatches([]);
    setError("");
    const needle = ownerTerm.trim().toLowerCase();
    try {
      if (ownerType === "citizen") {
        const snap = await getDocs(collection(db, "congoleseProfiles"));
        const found = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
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

  const doTransfer = async (newOwner) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !property) return;
    const owner = ownerType === "citizen" ? { type: "citizen", userId: newOwner.userId, firstName: newOwner.firstName, email: newOwner.email } : { type: "business", registrationNumber: newOwner.registrationNumber, businessName: newOwner.businessName };
    if (!window.confirm(`Transfer this property to ${ownerType === "citizen" ? newOwner.firstName || newOwner.email : newOwner.businessName}?`)) return;
    const reason = window.prompt("Reason for transfer (optional)") || "";
    setBusy(true);
    setError("");
    try {
      await transferProperty(staffUser, property, owner, reason);
      showSuccess("Ownership transferred.");
      setTransferring(false);
      setOwnerMatches([]);
      setBusinessMatches([]);
      setOwnerTerm("");
      await loadAll();
    } catch (err) {
      console.error("Failed to transfer property:", err);
      setError(err.message || "Couldn't transfer this property.");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="admdet-page"><p className="admdet-loading">Loading…</p></div>;
  if (!property) return <div className="admdet-page"><p className="admdet-loading">Property not found.</p></div>;

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/registry/properties")}>← Back to Property Registry</button>

      <div className="admdet-header">
        <div>
          <h1>{property.parcelId}</h1>
          <p>{property.territoryOrCity}, {property.province}</p>
        </div>
        <span className={`admdet-badge admdet-badge-${badgeSuffix(property.status)}`}>{PROPERTY_REGISTRY_STATUS_LABELS[property.status] || property.status}</span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}
      {property.statusReason && <p className="admdet-note-line admdet-note-rejected">Status reason: {property.statusReason}</p>}

      <div className="admdet-card">
        <h4>Title Information</h4>
        <p className="admdet-note-line">{property.titleInfo}</p>
        <p className="admdet-note-line">
          Owner: {property.ownerType === "citizen" ? `Citizen ${property.ownerUserId}` : `Business ${property.ownerBusinessRegistrationNumber}`}
        </p>
      </div>

      <div className="admdet-actions">
        {property.status !== "active" && <button type="button" onClick={() => changeStatus("active")} disabled={busy}>Reactivate</button>}
        {property.status !== "disputed" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("disputed")} disabled={busy}>Mark Disputed</button>}
        {property.status !== "archived" && <button type="button" className="admdet-reject-button" onClick={() => changeStatus("archived")} disabled={busy}>Archive</button>}
        <button type="button" onClick={() => setTransferring((t) => !t)} disabled={busy}>{transferring ? "Cancel Transfer" : "Transfer Ownership"}</button>
      </div>

      {transferring && (
        <div className="admdet-card">
          <h4>Transfer Ownership</h4>
          <div className="admapt-field" style={{ marginBottom: 10 }}>
            <span>New owner type</span>
            <select value={ownerType} onChange={(e) => { setOwnerType(e.target.value); setOwnerMatches([]); setBusinessMatches([]); }}>
              <option value="citizen">Citizen</option>
              <option value="business">Registered Business</option>
            </select>
          </div>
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
          {businessMatches.length > 0 && (
            <div className="admapp-list" style={{ marginTop: 10 }}>
              {businessMatches.map((r) => (
                <button type="button" key={r.registrationNumber} className="admapp-row admapt-row-btn" onClick={() => doTransfer(r)} disabled={busy}>
                  <div className="admapp-row-title"><strong>{r.businessName}</strong></div>
                  <p className="admapp-row-meta">{r.registrationNumber}</p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="admdet-card">
        <h4>Transfer History</h4>
        {transfers.length === 0 ? (
          <p className="admdet-empty">No transfers yet — original registration only.</p>
        ) : (
          transfers.map((t) => (
            <p key={t.id} className="admdet-note-line">
              {formatDateTime(t.transferredAt)} — {t.fromOwnerType} → {t.toOwnerType}{t.reason ? `: ${t.reason}` : ""}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export default RegistryPropertyDetail;
