import { useEffect, useMemo, useState } from "react";
import { PUBLIC_SAFETY_TYPES, publicSafetyTypeLabel, listActivePublicSafetyResources } from "../services/publicSafetyService";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";

// Public directory — no auth required. Police stations, fire departments,
// civil protection offices, and their emergency contacts/locations only.
function PublicSafetyDirectory() {
  usePageMeta({
    title: "Public Safety Directory",
    description: "Find police stations, fire departments, and civil protection offices across the Democratic Republic of the Congo.",
    path: "/public-safety",
  });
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
        const data = await listActivePublicSafetyResources();
        setResources(data);
      } catch (err) {
        console.error("Failed to load public safety directory:", err);
        setError("We couldn't load the public safety directory right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return resources.filter((r) => {
      if (typeFilter !== "all" && r.facilityType !== typeFilter) return false;
      if (province.trim() && !(r.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${r.name} ${r.city}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [resources, search, typeFilter, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Public Safety Directory</h1>
        <p>Police stations, fire departments, and civil protection offices.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search public safety facilities" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by facility type">
          <option value="all">All Facility Types</option>
          {PUBLIC_SAFETY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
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
          {filtered.map((r) => (
            <div className="card" key={r.id}>
              <span className="crisiscenter-urgency crisiscenter-urgency-high">{publicSafetyTypeLabel(r.facilityType)}</span>
              <h3>{r.name}</h3>
              <p><strong>Location:</strong> {[r.city, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {r.address && <p><strong>Address:</strong> {r.address}</p>}
              {r.phone && <p><strong>Phone:</strong> {r.phone}</p>}
              {r.emergencyPhone && <p><strong>Emergency Line:</strong> {r.emergencyPhone}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default PublicSafetyDirectory;
