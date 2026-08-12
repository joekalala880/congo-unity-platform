import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listApprovedAgricultureListings } from "../services/marketplaceListingsService";
import { AGRICULTURE_MARKETPLACE_CATEGORIES, AVAILABILITY_STATUS_LABELS, agricultureMarketplaceCategoryLabel } from "../services/agricultureV8Types";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

// Reuses marketplaceListings (category 'agriculture') — the same
// collection, rules, create/edit pages, and inquiries as the general
// Marketplace (V6.0 Phase 8). This page is just a richer, sub-category-
// aware view over the same data, per V8.0 Phases 4 & 6.
function AgricultureMarketplace() {
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [subCategory, setSubCategory] = useState("all");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setListings(await listApprovedAgricultureListings());
    } catch (err) {
      console.error("Failed to load Agriculture Marketplace:", err);
      setError("We couldn't load the Agriculture Marketplace right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const filtered = useMemo(() => {
    return listings.filter((l) => {
      if (subCategory !== "all" && l.agricultureCategory !== subCategory) return false;
      if (province.trim() && !(l.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${l.title} ${l.description} ${l.variety || ""}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [listings, search, province, subCategory]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Agriculture Marketplace</h1>
        <p>Crops, produce, livestock, seeds, equipment, and agricultural services.</p>
      </div>

      <p className="investment-disclaimer">
        This is a listings and inquiries directory only — it does not process payments or orders.
        Buyers and sellers arrange terms directly.
      </p>

      <div className="startup-actions">
        {user ? (
          <Link to="/marketplace/create"><button>List a Product or Service</button></Link>
        ) : (
          <Link to="/login"><button>Log In to List an Item</button></Link>
        )}
        {user && <Link to="/my-marketplace-listings"><button type="button">My Listings</button></Link>}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="startup-filters">
        <input type="text" placeholder="Search listings…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search agriculture listings" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={subCategory} onChange={(e) => setSubCategory(e.target.value)} aria-label="Filter by agriculture category">
          <option value="all">All Types</option>
          {AGRICULTURE_MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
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
              <span className="startup-badge">{agricultureMarketplaceCategoryLabel(l.agricultureCategory)}</span>
              {l.availabilityStatus && l.availabilityStatus !== "available" && (
                <span className="startup-badge">{AVAILABILITY_STATUS_LABELS[l.availabilityStatus]}</span>
              )}
              <h3>{l.title}</h3>
              {l.variety && <p><strong>Variety:</strong> {l.variety}</p>}
              <p>{l.description?.slice(0, 140)}{l.description?.length > 140 ? "…" : ""}</p>
              <p>{l.price && <strong>{l.price}{l.unit && ` / ${l.unit}`}</strong>} {l.quantity && `· Qty: ${l.quantity}`} {l.province && `· ${l.province}`}</p>
              {l.harvestDate && <p><strong>Harvest Date:</strong> {l.harvestDate}</p>}
              {(l.availableFrom || l.availableUntil) && (
                <p><strong>Available:</strong> {l.availableFrom || "—"} to {l.availableUntil || "—"}</p>
              )}
              <Link to={`/marketplace/${l.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AgricultureMarketplace;
