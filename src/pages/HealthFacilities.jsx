import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listActiveHospitals } from "../services/hospitalsService";
import { FACILITY_TYPES, facilityTypeLabel } from "../services/healthTypes";
import { usePageMeta } from "../seo/pageMeta";
import "./HealthPlatform.css";

function HealthFacilities() {
  usePageMeta({
    title: "Hospitals & Health Facilities",
    description: "Find hospitals and health facilities by province and type across the Democratic Republic of the Congo.",
    path: "/health/facilities",
  });
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [emergencyOnly, setEmergencyOnly] = useState(false);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listActiveHospitals();
        setHospitals(data);
      } catch (err) {
        console.error("Failed to load facilities:", err);
        setError("We couldn't load facilities right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return hospitals.filter((h) => {
      if (typeFilter !== "all" && h.facilityType !== typeFilter) return false;
      if (emergencyOnly && !h.emergencyAvailable) return false;
      if (province.trim() && !(h.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (city.trim() && !(h.city || "").toLowerCase().includes(city.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${h.name} ${h.services}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [hospitals, search, province, city, typeFilter, emergencyOnly]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Hospitals &amp; Health Facilities</h1>
        <p>Public hospitals, private hospitals, clinics, health centers, and specialized treatment centers.</p>
      </div>

      <div className="health-filters">
        <input type="text" placeholder="Search by name or service…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search facilities" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <input type="text" placeholder="City…" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Filter by city" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by facility type">
          <option value="all">All Types</option>
          {FACILITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <label className="health-checkbox">
          <input type="checkbox" checked={emergencyOnly} onChange={(e) => setEmergencyOnly(e.target.checked)} />
          Emergency available only
        </label>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No facilities match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((h) => (
            <div className="card" key={h.id}>
              {h.emergencyAvailable && <span className="health-badge health-badge-emergency">Emergency Available</span>}
              <span className="health-badge">{facilityTypeLabel(h.facilityType)}</span>
              <h3>{h.name}</h3>
              <p><strong>Location:</strong> {h.city}, {h.province}</p>
              {h.services && <p>{h.services}</p>}
              <Link to={`/health/facilities/${h.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default HealthFacilities;
