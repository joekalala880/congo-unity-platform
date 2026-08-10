import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db, auth } from "../firebase";
import { createRegistration, listRegistrations } from "../services/businessRegistryService";
import { BUSINESS_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

// Business Registry — links to the EXISTING Business Directory
// (`businesses` collection) rather than rebuilding it. Only approved
// directory listings are eligible for registration.
function RegistryBusinesses() {
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [registeringId, setRegisteringId] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setRegistrations(await listRegistrations());
    } catch (err) {
      console.error("Failed to load the business registry:", err);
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

  const registeredListingIds = new Set(registrations.map((r) => r.directoryListingId));

  const search = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setMatches([]);
    setError("");
    try {
      const snap = await getDocs(query(collection(db, "businesses"), where("status", "==", "approved")));
      const needle = term.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((b) => [b.businessName, b.ownerName, b.city].filter(Boolean).some((v) => v.toLowerCase().includes(needle)))
        .slice(0, 20);
      setMatches(found);
      if (found.length === 0) setError("No approved business listing matches that search.");
    } catch (err) {
      console.error("Failed to search the business directory:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const register = async (listing) => {
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    setRegisteringId(listing.id);
    setError("");
    try {
      await createRegistration(staffUser, listing);
      await load();
    } catch (err) {
      console.error("Failed to register business:", err);
      setError(err.message || "Couldn't register this business.");
    } finally {
      setRegisteringId(null);
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Business Registry</h1>
        <p>Search the approved Business Directory to issue an official registration number.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="admapp-filters" onSubmit={search}>
        <input type="text" placeholder="Search approved business listings…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Search businesses" />
        <button type="submit" disabled={searching} className="admapt-btn-primary">{searching ? "Searching…" : "Search"}</button>
      </form>

      {matches.length > 0 && (
        <div className="admapp-list" style={{ marginTop: 12, marginBottom: 28 }}>
          {matches.map((listing) => (
            <div className="admapp-row" key={listing.id}>
              <div className="admapp-row-title"><strong>{listing.businessName}</strong></div>
              <p className="admapp-row-meta">{listing.category} · {listing.city}, {listing.provinceOrState}</p>
              <div className="admapt-row-actions">
                {registeredListingIds.has(listing.id) ? (
                  <span className="admapp-row-meta">Already registered.</span>
                ) : (
                  <button type="button" className="admapt-btn-primary" disabled={registeringId === listing.id} onClick={() => register(listing)}>
                    {registeringId === listing.id ? "Registering…" : "Issue Registration"}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <h3 className="admapt-section-title">Registered Businesses ({registrations.length})</h3>
      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : registrations.length === 0 ? (
        <p className="admapp-empty">No businesses registered yet.</p>
      ) : (
        <div className="admapp-list">
          {registrations.map((r) => (
            <Link to={`/registry/businesses/${r.registrationNumber}`} className="admapp-row" key={r.registrationNumber}>
              <div className="admapp-row-title">
                <strong>{r.businessName}</strong>
                <span className={`admapp-badge admapp-badge-${badgeSuffix(r.status)}`}>{BUSINESS_REGISTRY_STATUS_LABELS[r.status] || r.status}</span>
              </div>
              <p className="admapp-row-meta">{r.registrationNumber}</p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default RegistryBusinesses;
