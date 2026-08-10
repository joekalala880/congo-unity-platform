import { useState } from "react";
import { Link } from "react-router-dom";
import useRegistryRole from "../hooks/useRegistryRole";
import useUserRole from "../hooks/useUserRole";
import { universalSearch } from "../services/universalRegistrySearchService";
import { SERVICE_TYPES } from "../services/serviceApplicationTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

// Universal Registry Search — ONE search box, but the result set is
// entirely determined by the caller's role. A citizen_registry_officer
// only ever sees citizen + government-application results; a
// vehicle_registry_officer only ever sees vehicles; registry_admin/admin
// see everything. No "browse all citizens" access is granted here beyond
// what each role already has via the underlying registry pages — this is
// a convenience index over the same collections, not a new privilege.
function RegistrySearch() {
  const registryRoleState = useRegistryRole();
  const { isAdmin } = useUserRole();
  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState(null);
  const [error, setError] = useState("");

  const permissions = isAdmin
    ? { canStaffCitizenRegistry: true, canStaffBusinessRegistry: true, canStaffVehicleRegistry: true, canStaffPropertyRegistry: true }
    : registryRoleState;

  const search = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setError("");
    setResults(null);
    try {
      const found = await universalSearch(term, permissions);
      setResults(found);
      const total = found.citizens.length + found.businesses.length + found.vehicles.length + found.properties.length + found.applications.length;
      if (total === 0) setError("No results in the registries you have access to.");
    } catch (err) {
      console.error("Universal registry search failed:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const noAccess =
    !permissions.canStaffCitizenRegistry &&
    !permissions.canStaffBusinessRegistry &&
    !permissions.canStaffVehicleRegistry &&
    !permissions.canStaffPropertyRegistry;

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Universal Registry Search</h1>
        <p>Search across every registry you have access to. Results are scoped to your role.</p>
      </div>

      {noAccess ? (
        <p className="admapp-empty">You don't have access to any registry yet. Contact a Super Admin.</p>
      ) : (
        <>
          <form className="admapp-filters" onSubmit={search}>
            <input type="text" placeholder="Search citizens, businesses, vehicles, properties…" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Universal registry search" />
            <button type="submit" disabled={searching} className="admapt-btn-primary">{searching ? "Searching…" : "Search"}</button>
          </form>

          {error && <p className="register-form__error" role="alert">{error}</p>}

          {results && (
            <>
              {permissions.canStaffCitizenRegistry && (
                <>
                  <h3 className="admapt-section-title">Citizens ({results.citizens.length})</h3>
                  <div className="admapp-list" style={{ marginBottom: 24 }}>
                    {results.citizens.map((p) => (
                      <div className="admapp-row" key={p.id}>
                        <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                        <p className="admapp-row-meta">{p.citizenId || "No Citizen ID"} · {p.email}</p>
                        {p.citizenId && <Link to={`/registry/citizens/${p.citizenId}`} className="admdet-note-info">View registry record →</Link>}
                      </div>
                    ))}
                  </div>

                  <h3 className="admapt-section-title">Government Applications ({results.applications.length})</h3>
                  <div className="admapp-list" style={{ marginBottom: 24 }}>
                    {results.applications.map((a) => (
                      <Link to={`/admin/service-applications/${a.id}`} className="admapp-row" key={a.id}>
                        <div className="admapp-row-title"><strong>{a.applicantFullName}</strong></div>
                        <p className="admapp-row-meta">{SERVICE_TYPES[a.serviceType]?.label || a.serviceType}</p>
                      </Link>
                    ))}
                  </div>
                </>
              )}

              {permissions.canStaffBusinessRegistry && (
                <>
                  <h3 className="admapt-section-title">Businesses ({results.businesses.length})</h3>
                  <div className="admapp-list" style={{ marginBottom: 24 }}>
                    {results.businesses.map((b) => (
                      <Link to={`/registry/businesses/${b.registrationNumber}`} className="admapp-row" key={b.registrationNumber}>
                        <div className="admapp-row-title"><strong>{b.businessName}</strong></div>
                        <p className="admapp-row-meta">{b.registrationNumber}</p>
                      </Link>
                    ))}
                  </div>
                </>
              )}

              {permissions.canStaffVehicleRegistry && (
                <>
                  <h3 className="admapt-section-title">Vehicles ({results.vehicles.length})</h3>
                  <div className="admapp-list" style={{ marginBottom: 24 }}>
                    {results.vehicles.map((v) => (
                      <Link to={`/registry/vehicles/${v.vin}`} className="admapp-row" key={v.vin}>
                        <div className="admapp-row-title"><strong>{v.make} {v.model}</strong></div>
                        <p className="admapp-row-meta">Plate {v.plateNumber}</p>
                      </Link>
                    ))}
                  </div>
                </>
              )}

              {permissions.canStaffPropertyRegistry && (
                <>
                  <h3 className="admapt-section-title">Properties ({results.properties.length})</h3>
                  <div className="admapp-list">
                    {results.properties.map((p) => (
                      <Link to={`/registry/properties/${p.parcelId}`} className="admapp-row" key={p.parcelId}>
                        <div className="admapp-row-title"><strong>{p.parcelId}</strong></div>
                        <p className="admapp-row-meta">{p.territoryOrCity}, {p.province}</p>
                      </Link>
                    ))}
                  </div>
                </>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

export default RegistrySearch;
