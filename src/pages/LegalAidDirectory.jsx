import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { LEGAL_AID_TYPES, legalAidTypeLabel, listActiveLegalAidResources } from "../services/legalAidService";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";

// Public directory — no auth required. Only safe public contact fields are
// ever shown (name/description/location/phone/email/website/services/fees)
// — no internal notes, no private applicant data (this collection has none
// to begin with; it's reference data, not an application record).
function LegalAidDirectory() {
  usePageMeta({
    title: "Legal Aid Directory",
    description: "Find legal aid organizations and resources by province across the Democratic Republic of the Congo.",
    path: "/legal-aid",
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
        const data = await listActiveLegalAidResources();
        setResources(data);
      } catch (err) {
        console.error("Failed to load legal aid resources:", err);
        setError("We couldn't load the legal aid directory right now. Please try again.");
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
        const haystack = `${r.name} ${r.description} ${r.city}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [resources, search, typeFilter, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Legal Aid Directory</h1>
        <p>Lawyers, legal clinics, NGOs, and public legal-aid resources.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search legal aid resources" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type">
          <option value="all">All Types</option>
          {LEGAL_AID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      <div className="card">
        <p>Are you a lawyer, legal clinic, or NGO offering legal aid? List your practice or claim an existing entry.</p>
        <Link to="/legal-aid/my-listings"><button type="button">Manage My Legal Aid Listings</button></Link>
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
              <span className="crisiscenter-urgency crisiscenter-urgency-low">{legalAidTypeLabel(r.resourceType)}</span>
              <h3>{r.name}</h3>
              {r.description && <p>{r.description}</p>}
              <p><strong>Location:</strong> {[r.city, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {r.address && <p><strong>Address:</strong> {r.address}</p>}
              {r.phone && <p><strong>Phone:</strong> {r.phone}</p>}
              {r.email && <p><strong>Email:</strong> {r.email}</p>}
              {r.website && <p><a href={r.website} target="_blank" rel="noopener noreferrer">Visit Website</a></p>}
              {r.servicesOffered && <p><strong>Services:</strong> {r.servicesOffered}</p>}
              {r.feesInfo && <p><strong>Fees:</strong> {r.feesInfo}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default LegalAidDirectory;
