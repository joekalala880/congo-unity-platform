import { useEffect, useMemo, useState } from "react";
import { listVerifiedProfessionals } from "../services/healthProfessionalsService";
import { PROFESSION_TYPES, professionTypeLabel } from "../services/healthTypes";
import "./HealthPlatform.css";

function HealthProfessionals() {
  const [professionals, setProfessionals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listVerifiedProfessionals();
        setProfessionals(data);
      } catch (err) {
        console.error("Failed to load health professionals:", err);
        setError("We couldn't load healthcare professionals right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return professionals.filter((p) => {
      if (typeFilter !== "all" && p.professionType !== typeFilter) return false;
      if (search.trim()) {
        const haystack = `${p.name} ${p.specialty} ${p.hospitalName}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [professionals, search, typeFilter]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Healthcare Professionals</h1>
        <p>Verified doctors, nurses, pharmacists, dentists, and laboratory staff.</p>
      </div>

      <div className="health-filters">
        <input type="text" placeholder="Search by name, specialty, or hospital…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search professionals" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by profession">
          <option value="all">All Professions</option>
          {PROFESSION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No professionals match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((p) => (
            <div className="card" key={p.id}>
              <span className="health-badge health-badge-verified">✓ Verified</span>
              <span className="health-badge">{professionTypeLabel(p.professionType)}</span>
              <h3>{p.name}</h3>
              {p.specialty && <p><strong>Specialty:</strong> {p.specialty}</p>}
              {p.hospitalName && <p><strong>Affiliated With:</strong> {p.hospitalName}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default HealthProfessionals;
