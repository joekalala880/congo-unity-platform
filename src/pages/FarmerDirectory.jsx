import { useEffect, useMemo, useState } from "react";
import { listPublicFarmers, getFarmerOwnerSummary } from "../services/farmersService";
import { FARM_TYPES, farmTypeLabel } from "../services/agricultureV8Types";
import "./Crisis.css";

// Public directory — verified & active farmers only (enforced by the query
// itself, see listPublicFarmers). Owner display name is a live lookup
// against congoleseProfiles (safe fields only) — never copied onto the
// farmer record itself.
function FarmerDirectory() {
  const [farmers, setFarmers] = useState([]);
  const [ownerNames, setOwnerNames] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [farmTypeFilter, setFarmTypeFilter] = useState("all");
  const [province, setProvince] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listPublicFarmers();
        setFarmers(data);
        const summaries = await Promise.all(data.map((f) => getFarmerOwnerSummary(f.userId)));
        const names = {};
        data.forEach((f, i) => {
          const s = summaries[i];
          names[f.id] = s ? [s.firstName, s.lastName].filter(Boolean).join(" ") || "Congo Unity Farmer" : "Congo Unity Farmer";
        });
        setOwnerNames(names);
      } catch (err) {
        console.error("Failed to load farmer directory:", err);
        setError("We couldn't load the farmer directory right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return farmers.filter((f) => {
      if (farmTypeFilter !== "all" && f.farmType !== farmTypeFilter) return false;
      if (province.trim() && !(f.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${ownerNames[f.id] || ""} ${(f.crops || []).join(" ")} ${(f.livestock || []).join(" ")} ${f.cityOrVillage}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [farmers, search, farmTypeFilter, province, ownerNames]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Farmer Directory</h1>
        <p>Verified farmers registered with the Congo Unity Farmer Registry.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name, crop, or location…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search farmers" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={farmTypeFilter} onChange={(e) => setFarmTypeFilter(e.target.value)} aria-label="Filter by farm type">
          <option value="all">All Farm Types</option>
          {FARM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No farmers match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((f) => (
            <div className="card" key={f.id}>
              <span className="crisiscenter-urgency crisiscenter-urgency-low">{farmTypeLabel(f.farmType)}</span>
              <h3>{ownerNames[f.id] || "Congo Unity Farmer"}</h3>
              <p><strong>Location:</strong> {[f.cityOrVillage, f.territory, f.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {f.crops?.length > 0 && <p><strong>Crops:</strong> {f.crops.join(", ")}</p>}
              {f.livestock?.length > 0 && <p><strong>Livestock:</strong> {f.livestock.join(", ")}</p>}
              <p><strong>Farm Size:</strong> {f.farmSize} {f.farmSizeUnit}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default FarmerDirectory;
