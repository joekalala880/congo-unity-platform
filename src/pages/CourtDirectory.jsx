import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { COURT_TYPES, courtTypeLabel, listActiveCourts } from "../services/courtDirectoryService";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";
import "./InvestmentPortal.css";

// Public directory — no auth required. Only location/contact/public
// hearing-calendar information is ever shown here. This is NOT a case
// lookup — no case records, party names, or docket details are stored in
// or exposed by this collection.
function CourtDirectory() {
  usePageMeta({
    title: "Court Directory",
    description: "Find courts by province and type across the Democratic Republic of the Congo.",
    path: "/court-directory",
  });
  const [courts, setCourts] = useState([]);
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
        const data = await listActiveCourts();
        setCourts(data);
      } catch (err) {
        console.error("Failed to load court directory:", err);
        setError("We couldn't load the court directory right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return courts.filter((c) => {
      if (typeFilter !== "all" && c.courtType !== typeFilter) return false;
      if (province.trim() && !(c.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${c.name} ${c.city}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [courts, search, typeFilter, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Court Directory</h1>
        <p>Public court locations, contact information, and general hearing-calendar information.</p>
      </div>

      <p className="investment-disclaimer">
        This directory does not provide case lookup. It never contains case records, party names,
        or docket details — only a court's location, contact information, and, where a court has
        chosen to publish one, general hearing-calendar information.
      </p>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search courts" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by court type">
          <option value="all">All Court Types</option>
          {COURT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      <div className="card">
        <p>Assigned as your court's staff contact? Publish its hearing-calendar information here.</p>
        <Link to="/court-directory/staff"><button type="button">Court Staff Portal</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No courts match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((c) => (
            <div className="card" key={c.id}>
              <span className="crisiscenter-urgency crisiscenter-urgency-low">{courtTypeLabel(c.courtType)}</span>
              <h3>{c.name}</h3>
              <p><strong>Location:</strong> {[c.city, c.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {c.address && <p><strong>Address:</strong> {c.address}</p>}
              {c.phone && <p><strong>Phone:</strong> {c.phone}</p>}
              {c.email && <p><strong>Email:</strong> {c.email}</p>}
              {c.hearingCalendarInfo && <p><strong>Hearing Calendar:</strong> {c.hearingCalendarInfo}</p>}
              {c.hearingCalendarUrl && <p><a href={c.hearingCalendarUrl} target="_blank" rel="noopener noreferrer">View Hearing Calendar</a></p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default CourtDirectory;
