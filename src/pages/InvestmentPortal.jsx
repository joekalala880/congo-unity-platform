import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listApprovedOpportunities } from "../services/investmentOpportunitiesService";
import { FUNDING_TYPES, fundingTypeLabel } from "../services/investmentTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function InvestmentPortal() {
  const [user, setUser] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [fundingTypeFilter, setFundingTypeFilter] = useState("all");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listApprovedOpportunities();
      setOpportunities(data);
    } catch (err) {
      console.error("Failed to load Investment Portal:", err);
      setError("We couldn't load the Investment Portal right now. Please try again.");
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
      if (fundingTypeFilter !== "all" && o.fundingType !== fundingTypeFilter) return false;
      if (industryFilter.trim() && !(o.industry || "").toLowerCase().includes(industryFilter.trim().toLowerCase())) return false;
      if (provinceFilter.trim() && !(o.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${o.title} ${o.description}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [opportunities, search, industryFilter, provinceFilter, fundingTypeFilter]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Investment Portal</h1>
        <p>Discover Congolese business and project opportunities seeking funding or partnership.</p>
      </div>

      <p className="investment-disclaimer">
        This is a discovery and networking directory only. It does not process trades, transfers,
        or securities offerings of any kind — contact details are exchanged directly between the
        parties involved.
      </p>

      <div className="startup-actions">
        {user ? (
          <Link to="/investment/create"><button>List an Opportunity</button></Link>
        ) : (
          <Link to="/login"><button>Log In to List an Opportunity</button></Link>
        )}
        {user && <Link to="/my-investment-opportunities"><button type="button">My Opportunities</button></Link>}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="startup-filters">
        <input type="text" placeholder="Search opportunities…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search opportunities" />
        <input type="text" placeholder="Industry…" value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)} aria-label="Filter by industry" />
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
        <select value={fundingTypeFilter} onChange={(e) => setFundingTypeFilter(e.target.value)} aria-label="Filter by funding type">
          <option value="all">All Funding Types</option>
          {FUNDING_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="startup-empty">No opportunities match your search.</p>
      ) : (
        <div className="cards">
          {filtered.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{fundingTypeLabel(o.fundingType)}</span>
              <h3>{o.title}</h3>
              <p>{o.description?.slice(0, 140)}{o.description?.length > 140 ? "…" : ""}</p>
              <p><strong>Industry:</strong> {o.industry} {o.province && `· ${o.province}`}</p>
              <Link to={`/investment/${o.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default InvestmentPortal;
