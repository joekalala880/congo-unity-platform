import { useEffect, useMemo, useState } from "react";
import { listAllWaterResources, WATER_FACILITY_TYPES, WATER_OPERATIONAL_STATUS_LABELS, waterFacilityTypeLabel } from "../services/waterResourcesService";
import "./Crisis.css";

// Fully public — facility location/status is safe infrastructure
// information (see firestore.rules' comment on waterResources).
function WaterResources() {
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
        setResources(await listAllWaterResources());
      } catch (err) {
        console.error("Failed to load water resources:", err);
        setError("We couldn't load water resources right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      if (typeFilter !== "all" && r.facilityType !== typeFilter) return false;
      if (province.trim() && !(r.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim() && !`${r.name}`.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [resources, search, typeFilter, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Water Resources</h1>
        <p>Wells, water points, irrigation facilities, water-treatment facilities, and reservoirs.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search water resources" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by facility type">
          <option value="all">All Facility Types</option>
          {WATER_FACILITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card"><h3>No facilities match your search</h3><p>Try adjusting your filters, or check back soon.</p></div>
      ) : (
        <div className="cards">
          {filtered.map((r) => (
            <div className="card" key={r.id}>
              <span className="crisiscenter-urgency crisiscenter-urgency-low">{waterFacilityTypeLabel(r.facilityType)}</span>
              <h3>{r.name}</h3>
              <p><strong>Status:</strong> {WATER_OPERATIONAL_STATUS_LABELS[r.operationalStatus] || r.operationalStatus}</p>
              <p><strong>Location:</strong> {[r.territory, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {r.coordinates && <p><strong>Coordinates:</strong> {r.coordinates}</p>}
              {r.organization && <p><strong>Organization:</strong> {r.organization}</p>}
              {r.phone && <p><strong>Phone:</strong> {r.phone}</p>}
              {r.email && <p><strong>Email:</strong> {r.email}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default WaterResources;
