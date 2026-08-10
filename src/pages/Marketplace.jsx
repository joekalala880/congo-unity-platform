import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listApprovedListings } from "../services/marketplaceListingsService";
import { MARKETPLACE_CATEGORIES, marketplaceCategoryLabel } from "../services/marketplaceTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function Marketplace() {
  const [searchParams] = useSearchParams();
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(searchParams.get("category") || "all");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listApprovedListings();
      setListings(data);
    } catch (err) {
      console.error("Failed to load Marketplace:", err);
      setError("We couldn't load the Marketplace right now. Please try again.");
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
    return listings.filter((l) => {
      if (categoryFilter !== "all" && l.category !== categoryFilter) return false;
      if (provinceFilter.trim() && !(l.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${l.title} ${l.description}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [listings, search, provinceFilter, categoryFilter]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Marketplace</h1>
        <p>Agriculture, manufacturing, technology, construction, professional services, and local products.</p>
      </div>

      <p className="investment-disclaimer">
        This is a listings and inquiries directory only — it does not process payments or orders.
        Buyers and sellers arrange terms directly.
      </p>

      <div className="startup-actions">
        {user ? (
          <Link to="/marketplace/create"><button>List an Item or Service</button></Link>
        ) : (
          <Link to="/login"><button>Log In to List an Item</button></Link>
        )}
        {user && <Link to="/my-marketplace-listings"><button type="button">My Listings</button></Link>}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="startup-filters">
        <input type="text" placeholder="Search listings…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search listings" />
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} aria-label="Filter by category">
          <option value="all">All Categories</option>
          {MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <p className="startup-empty">No listings match your search.</p>
      ) : (
        <div className="cards">
          {filtered.map((l) => (
            <div className="card" key={l.id}>
              <span className="startup-badge">{marketplaceCategoryLabel(l.category)}</span>
              <h3>{l.title}</h3>
              <p>{l.description?.slice(0, 140)}{l.description?.length > 140 ? "…" : ""}</p>
              <p>{l.price && <strong>{l.price}{l.unit && ` / ${l.unit}`}</strong>} {l.province && `· ${l.province}`}</p>
              <Link to={`/marketplace/${l.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default Marketplace;
