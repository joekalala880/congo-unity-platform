import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ENVIRONMENT_RESOURCE_TYPES, environmentResourceTypeLabel, listActiveEnvironmentResources } from "../services/environmentResourcesService";
import "./Crisis.css";

// Public directory — no auth required. Conservation projects, forestry
// programs, reforestation, community forestry, protected areas, waste
// management, environmental announcements, and environmental/forestry
// organizations all live in one flexible directory (resourceType), same
// admin-managed-if-active shape as every other V7.0/V8.0 public directory.
function EnvironmentPortal() {
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [province, setProvince] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        setResources(await listActiveEnvironmentResources());
      } catch (err) {
        console.error("Failed to load Environment Portal:", err);
        setError("We couldn't load the Environment Portal right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      if (typeFilter !== "all" && r.resourceType !== typeFilter) return false;
      if (province.trim() && !(r.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${r.name} ${r.description}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [resources, search, typeFilter, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Environment Portal</h1>
        <p>Conservation, forestry, waste management, protected areas, and environmental organizations.</p>
      </div>

      <div className="card">
        <p>Looking for water infrastructure or need an environmental permit?</p>
        <Link to="/environment/water-resources"><button type="button">Water Resources</button></Link>
        <Link to="/government/services"><button type="button">Apply for a Permit</button></Link>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search environment resources" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type">
          <option value="all">All Types</option>
          {ENVIRONMENT_RESOURCE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No resources match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((r) => (
            <div className="card" key={r.id}>
              <span className="crisiscenter-urgency crisiscenter-urgency-low">{environmentResourceTypeLabel(r.resourceType)}</span>
              <h3>{r.name}</h3>
              {r.description && <p>{r.description}</p>}
              <p><strong>Location:</strong> {[r.city, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {r.address && <p><strong>Address:</strong> {r.address}</p>}
              {r.phone && <p><strong>Phone:</strong> {r.phone}</p>}
              {r.email && <p><strong>Email:</strong> {r.email}</p>}
              {r.website && <p><a href={r.website} target="_blank" rel="noopener noreferrer">Visit Website</a></p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default EnvironmentPortal;
