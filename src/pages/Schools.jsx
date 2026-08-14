import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listActiveSchools } from "../services/schoolsService";
import { SCHOOL_TYPES, schoolTypeLabel } from "../services/educationTypes";
import { usePageMeta } from "../seo/pageMeta";
import "./EducationPlatform.css";

function Schools() {
  usePageMeta({
    title: "School Directory",
    description: "Find schools by province, type, and level across the Democratic Republic of the Congo.",
    path: "/education/schools",
  });
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [city, setCity] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listActiveSchools();
        setSchools(data);
      } catch (err) {
        console.error("Failed to load schools:", err);
        setError("We couldn't load schools right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return schools.filter((s) => {
      if (typeFilter !== "all" && s.schoolType !== typeFilter) return false;
      if (province.trim() && !(s.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (city.trim() && !(s.city || "").toLowerCase().includes(city.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${s.name} ${s.programs}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [schools, search, province, city, typeFilter]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Schools &amp; Institutions</h1>
        <p>Public schools, private schools, universities, colleges, and technical institutes.</p>
      </div>

      <div className="education-filters">
        <input type="text" placeholder="Search by name or program…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search schools" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <input type="text" placeholder="City…" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Filter by city" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by school type">
          <option value="all">All Types</option>
          {SCHOOL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No schools match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((s) => (
            <div className="card" key={s.id}>
              <span className="education-badge">{schoolTypeLabel(s.schoolType)}</span>
              <h3>{s.name}</h3>
              <p><strong>Location:</strong> {s.city}, {s.province}</p>
              {s.programs && <p>{s.programs}</p>}
              <Link to={`/education/schools/${s.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default Schools;
