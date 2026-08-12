import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listPublicFarmers, getFarmerOwnerSummary } from "../services/farmersService";
import { listPublicCooperatives } from "../services/cooperativesService";
import { listApprovedAgricultureListings } from "../services/marketplaceListingsService";
import { listActiveAgriculturalOpportunities } from "../services/agriculturalOpportunitiesService";
import { listActiveAgricultureProfiles } from "../services/agricultureProfilesService";
import { agricultureRoleLabel } from "../services/agricultureTypes";
import "./Crisis.css";

// One search across every public V8.0 agriculture surface — public
// results only (verified/approved/active). Owners see their own private
// records via My Farms/My Cooperatives/My Marketplace Listings; ministry
// staff see authorized administrative records via the Agriculture Ministry
// Dashboard and its review queues — this page doesn't attempt to fold
// those role-scoped views into one UI, since each already has its own
// properly-permissioned page.
function AgricultureSearch() {
  const [query, setQuery] = useState("");
  const [farmers, setFarmers] = useState([]);
  const [farmerNames, setFarmerNames] = useState({});
  const [cooperatives, setCooperatives] = useState([]);
  const [listings, setListings] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [farmerData, coopData, listingData, oppData, profileData] = await Promise.all([
          listPublicFarmers(),
          listPublicCooperatives(),
          listApprovedAgricultureListings(),
          listActiveAgriculturalOpportunities(),
          listActiveAgricultureProfiles(),
        ]);
        setFarmers(farmerData);
        setCooperatives(coopData);
        setListings(listingData);
        setOpportunities(oppData);
        setProfiles(profileData);

        const names = {};
        const summaries = await Promise.all(farmerData.map((f) => getFarmerOwnerSummary(f.userId)));
        farmerData.forEach((f, i) => {
          const s = summaries[i];
          names[f.id] = s ? [s.firstName, s.lastName].filter(Boolean).join(" ") || "Congo Unity Farmer" : "Congo Unity Farmer";
        });
        setFarmerNames(names);
      } catch (err) {
        console.error("Failed to load Agriculture Search data:", err);
        setError("We couldn't load search results right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const needle = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!needle) return null;
    return {
      farmers: farmers.filter((f) => `${farmerNames[f.id] || ""} ${(f.crops || []).join(" ")} ${(f.livestock || []).join(" ")} ${f.cityOrVillage} ${f.province}`.toLowerCase().includes(needle)),
      cooperatives: cooperatives.filter((c) => `${c.name} ${(c.mainProducts || []).join(" ")} ${c.city} ${c.province}`.toLowerCase().includes(needle)),
      listings: listings.filter((l) => `${l.title} ${l.description} ${l.variety || ""}`.toLowerCase().includes(needle)),
      opportunities: opportunities.filter((o) => `${o.name} ${o.description} ${o.organization}`.toLowerCase().includes(needle)),
      profiles: profiles.filter((p) => `${p.name} ${p.produceOrServices} ${p.province}`.toLowerCase().includes(needle)),
    };
  }, [needle, farmers, farmerNames, cooperatives, listings, opportunities, profiles]);

  const totalResults = results
    ? results.farmers.length + results.cooperatives.length + results.listings.length + results.opportunities.length + results.profiles.length
    : 0;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Agriculture Search</h1>
        <p>Search farmers, cooperatives, produce listings, grants, and buyers/suppliers — public information only.</p>
      </div>

      <input
        type="text"
        placeholder="Search crops, names, products, organizations…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Agriculture search"
      />

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !needle ? (
        <p className="startup-empty">Start typing to search across the Agriculture platform.</p>
      ) : totalResults === 0 ? (
        <p className="startup-empty">No results for "{query}".</p>
      ) : (
        <>
          {results.farmers.length > 0 && (
            <>
              <h2>Farmers ({results.farmers.length})</h2>
              <div className="cards">
                {results.farmers.map((f) => (
                  <div className="card" key={f.id}>
                    <h3>{farmerNames[f.id]}</h3>
                    <p>{[f.cityOrVillage, f.province].filter(Boolean).join(", ")}</p>
                    {f.crops?.length > 0 && <p>Crops: {f.crops.join(", ")}</p>}
                  </div>
                ))}
              </div>
            </>
          )}

          {results.cooperatives.length > 0 && (
            <>
              <h2>Cooperatives ({results.cooperatives.length})</h2>
              <div className="cards">
                {results.cooperatives.map((c) => (
                  <div className="card" key={c.id}>
                    <h3>{c.name}</h3>
                    <p>{[c.city, c.province].filter(Boolean).join(", ")}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {results.listings.length > 0 && (
            <>
              <h2>Marketplace Listings ({results.listings.length})</h2>
              <div className="cards">
                {results.listings.map((l) => (
                  <div className="card" key={l.id}>
                    <h3>{l.title}</h3>
                    <p>{l.province}</p>
                    <Link to={`/marketplace/${l.id}`}><button type="button">View</button></Link>
                  </div>
                ))}
              </div>
            </>
          )}

          {results.opportunities.length > 0 && (
            <>
              <h2>Grants/Programs ({results.opportunities.length})</h2>
              <div className="cards">
                {results.opportunities.map((o) => (
                  <div className="card" key={o.id}>
                    <h3>{o.name}</h3>
                    <p>{o.organization}</p>
                  </div>
                ))}
              </div>
            </>
          )}

          {results.profiles.length > 0 && (
            <>
              <h2>Buyers/Suppliers ({results.profiles.length})</h2>
              <div className="cards">
                {results.profiles.map((p) => (
                  <div className="card" key={p.id}>
                    <span className="startup-badge">{agricultureRoleLabel(p.role)}</span>
                    <h3>{p.name}</h3>
                    <p>{p.province}</p>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default AgricultureSearch;
