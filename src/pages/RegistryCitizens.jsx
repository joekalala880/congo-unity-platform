import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { auth } from "../firebase";
import { createRegistryEntry, listRegistryEntries, searchCitizens } from "../services/nationalRegistryService";
import { NATIONAL_REGISTRY_STATUS_LABELS, badgeSuffix } from "../services/registryTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

// National Citizen Registry — the central index over an EXISTING citizen
// profile (congoleseProfiles), not a new source of truth. See
// nationalRegistryService.js / firestore.rules for why no identity data is
// copied here.
function RegistryCitizens() {
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [creatingFor, setCreatingFor] = useState(null);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setEntries(await listRegistryEntries());
    } catch (err) {
      console.error("Failed to load the citizen registry:", err);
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

  const entryFor = (citizenId) => entries.find((e) => e.citizenId === citizenId);

  const search = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setMatches([]);
    setError("");
    try {
      const found = await searchCitizens(term);
      setMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const addToRegistry = async (profile) => {
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    setCreatingFor(profile.id);
    setError("");
    try {
      await createRegistryEntry(staffUser, profile);
      await load();
    } catch (err) {
      console.error("Failed to add to registry:", err);
      setError(err.message || "Couldn't add this citizen to the registry.");
    } finally {
      setCreatingFor(null);
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>National Citizen Registry</h1>
        <p>Search by Citizen ID, name, email, member number, or province.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="admapp-filters" onSubmit={search}>
        <input
          type="text"
          placeholder="Search citizens…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Search citizens"
        />
        <button type="submit" disabled={searching} className="admapt-btn-primary">
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {matches.length > 0 && (
        <div className="admapp-list" style={{ marginTop: 12, marginBottom: 28 }}>
          {matches.map((p) => {
            const entry = p.citizenId ? entryFor(p.citizenId) : null;
            return (
              <div className="admapp-row" key={p.id}>
                <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                <p className="admapp-row-meta">{p.citizenId || "No Citizen ID yet"} · {p.email} · {p.province || "—"}</p>
                <div className="admapt-row-actions">
                  {entry ? (
                    <Link to={`/registry/citizens/${entry.citizenId}`} className="admapt-btn-secondary" style={{ textDecoration: "none", display: "inline-block" }}>
                      View Registry Record
                    </Link>
                  ) : p.citizenId ? (
                    <button type="button" className="admapt-btn-primary" disabled={creatingFor === p.id} onClick={() => addToRegistry(p)}>
                      {creatingFor === p.id ? "Adding…" : "Add to Registry"}
                    </button>
                  ) : (
                    <span className="admapp-row-meta">No Citizen ID yet — identity verification required first.</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <h3 className="admapt-section-title">Registered Entries ({entries.length})</h3>
      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="admapp-empty">No registry entries yet.</p>
      ) : (
        <div className="admapp-list">
          {entries.map((entry) => (
            <Link to={`/registry/citizens/${entry.citizenId}`} className="admapp-row" key={entry.citizenId}>
              <div className="admapp-row-title">
                <strong>{entry.citizenId}</strong>
                <span className={`admapp-badge admapp-badge-${badgeSuffix(entry.status)}`}>
                  {NATIONAL_REGISTRY_STATUS_LABELS[entry.status] || entry.status}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export default RegistryCitizens;
