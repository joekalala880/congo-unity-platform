import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listPublishedOpportunities } from "../services/procurementService";
import { PROCUREMENT_CATEGORIES, procurementCategoryLabel } from "../services/procurementTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function ProcurementPortal() {
  const [user, setUser] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listPublishedOpportunities();
      setOpportunities(data);
    } catch (err) {
      console.error("Failed to load Procurement Portal:", err);
      setError("We couldn't load the Procurement Portal right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const filtered = useMemo(() => {
    return opportunities.filter((o) => {
      if (categoryFilter !== "all" && o.category !== categoryFilter) return false;
      if (provinceFilter.trim() && !(o.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${o.title} ${o.description}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [opportunities, search, provinceFilter, categoryFilter]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Procurement Portal</h1>
        <p>Government ministries publish procurement opportunities here for verified businesses to review.</p>
      </div>

      <p className="investment-disclaimer">
        Prototype functionality unless officially authorized by the publishing ministry. Requirements,
        budgets, and deadlines shown here are not a legal solicitation until confirmed by that ministry.
      </p>

      {user && <Link to="/my-procurement-interests"><button type="button">My Procurement Interests</button></Link>}

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="startup-filters">
        <input type="text" placeholder="Search opportunities…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search opportunities" />
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Filter by category">
          <option value="all">All Categories</option>
          {PROCUREMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="startup-empty">No procurement opportunities match your search.</p>
      ) : (
        <div className="cards">
          {filtered.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{procurementCategoryLabel(o.category)}</span>
              <h3>{o.title}</h3>
              <p>{o.description?.slice(0, 140)}{o.description?.length > 140 ? "…" : ""}</p>
              <p><strong>Ministry:</strong> {o.ministryCode} {o.province && `· ${o.province}`}</p>
              {o.deadline && <p><strong>Deadline:</strong> {o.deadline}</p>}
              <Link to={`/procurement/${o.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default ProcurementPortal;
