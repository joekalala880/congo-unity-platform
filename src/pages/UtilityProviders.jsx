import { useEffect, useState } from "react";
import { listActiveUtilityProviders } from "../services/utilityProvidersService";
import { utilityProviderTypeLabel } from "../services/infrastructureV9Types";
import "./Crisis.css";

// Phase 15/17 — Electricity & Utilities Portal + Telecommunications
// directory. Physical utility ASSETS (substations, exchanges) live in
// infrastructureRecords via its electricity_infrastructure/
// telecommunications_infrastructure types instead; this page is
// organizations/offices only.
function UtilityProviders() {
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        setProviders(await listActiveUtilityProviders());
      } catch (err) {
        console.error("Failed to load utility providers:", err);
        setError("We couldn't load utility providers right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Electricity, Water &amp; Telecommunications Providers</h1>
        <p>Public utility providers and offices across the DRC. Physical infrastructure assets are listed in the Infrastructure Registry; water facilities are listed in Water Resources.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : providers.length === 0 ? (
        <div className="card"><p>No providers listed yet.</p></div>
      ) : (
        <div className="cards">
          {providers.map((p) => (
            <div className="card" key={p.id}>
              <span className="startup-badge">{utilityProviderTypeLabel(p.providerType)}</span>
              <h3>{p.name}</h3>
              {p.description && <p>{p.description}</p>}
              <p><strong>Location:</strong> {[p.city, p.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {p.serviceArea && <p><strong>Service Area:</strong> {p.serviceArea}</p>}
              {p.phone && <p><strong>Phone:</strong> {p.phone}</p>}
              {p.email && <p><strong>Email:</strong> {p.email}</p>}
              {p.website && <p><a href={p.website} target="_blank" rel="noopener noreferrer">Website</a></p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default UtilityProviders;
