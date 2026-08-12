import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { listPublicFarmers } from "../services/farmersService";
import { listPublicCooperatives } from "../services/cooperativesService";
import { listApprovedAgricultureListings } from "../services/marketplaceListingsService";
import { listActiveAgriculturalOpportunities } from "../services/agriculturalOpportunitiesService";
import { listActiveAgricultureAlerts } from "../services/agricultureAlertsService";
import "./Crisis.css";

// One aggregation page per province — reuses every existing V8.0 service
// (no duplicate province records, no separate per-province data store):
// each section is just the same list already used elsewhere, filtered
// client-side to this province.
function AgricultureProvincePage() {
  const { provinceName } = useParams();
  const [farmers, setFarmers] = useState([]);
  const [cooperatives, setCooperatives] = useState([]);
  const [listings, setListings] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [farmerData, coopData, listingData, oppData, alertData] = await Promise.all([
          listPublicFarmers(),
          listPublicCooperatives(),
          listApprovedAgricultureListings(),
          listActiveAgriculturalOpportunities(),
          listActiveAgricultureAlerts(),
        ]);
        setFarmers(farmerData);
        setCooperatives(coopData);
        setListings(listingData);
        setOpportunities(oppData);
        setAlerts(alertData);
      } catch (err) {
        console.error("Failed to load province agriculture data:", err);
        setError("We couldn't load this province's agriculture information right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, [provinceName]);

  const matchesProvince = useMemo(
    () => (item) => (item.province || "").toLowerCase() === provinceName.toLowerCase(),
    [provinceName]
  );

  const provinceFarmers = useMemo(() => farmers.filter(matchesProvince), [farmers, matchesProvince]);
  const provinceCooperatives = useMemo(() => cooperatives.filter(matchesProvince), [cooperatives, matchesProvince]);
  const provinceListings = useMemo(() => listings.filter(matchesProvince), [listings, matchesProvince]);
  const provinceOpportunities = useMemo(() => opportunities.filter(matchesProvince), [opportunities, matchesProvince]);
  const provinceAlerts = useMemo(() => alerts.filter(matchesProvince), [alerts, matchesProvince]);

  const majorCrops = useMemo(() => {
    const counts = {};
    provinceFarmers.forEach((f) => (f.crops || []).forEach((c) => { counts[c] = (counts[c] || 0) + 1; }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([crop]) => crop);
  }, [provinceFarmers]);

  if (!DRC_PROVINCES.includes(provinceName)) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Province not found</h3>
          <p>"{provinceName}" isn't a recognized DRC province.</p>
          <Link to="/agriculture"><button type="button">Back to Agriculture Hub</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>{provinceName} — Agriculture</h1>
        <p>Farmers, cooperatives, produce, grants, and alerts for {provinceName}.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{provinceFarmers.length}</span>Verified Farmers</div>
            <div className="admcrisis-stat"><span>{provinceCooperatives.length}</span>Cooperatives</div>
            <div className="admcrisis-stat"><span>{provinceListings.length}</span>Produce Listings</div>
            <div className="admcrisis-stat"><span>{provinceOpportunities.length}</span>Grants/Programs</div>
            <div className="admcrisis-stat"><span>{provinceAlerts.length}</span>Active Alerts</div>
          </div>

          {majorCrops.length > 0 && (
            <div className="card">
              <h3>Major Crops</h3>
              <p>{majorCrops.join(", ")}</p>
            </div>
          )}

          {provinceAlerts.length > 0 && (
            <div className="card">
              <h3>Active Alerts</h3>
              {provinceAlerts.map((a) => <p key={a.id}><strong>{a.title}</strong> — {a.description}</p>)}
            </div>
          )}

          <div className="card">
            <p>More for {provinceName}:</p>
            <Link to={`/jobs?category=Agriculture`}><button type="button">Agriculture Jobs</button></Link>
            <Link to={`/events?category=Agriculture%20Event`}><button type="button">Agriculture Events</button></Link>
            <Link to="/agriculture/marketplace"><button type="button">Agriculture Marketplace</button></Link>
          </div>

          <h2>Farmers</h2>
          {provinceFarmers.length === 0 ? (
            <p className="admcrisis-empty">No verified farmers listed for this province yet.</p>
          ) : (
            <div className="cards">
              {provinceFarmers.map((f) => (
                <div className="card" key={f.id}>
                  <p><strong>{[f.cityOrVillage, f.territory].filter(Boolean).join(", ") || "Location not specified"}</strong></p>
                  {f.crops?.length > 0 && <p>Crops: {f.crops.join(", ")}</p>}
                </div>
              ))}
            </div>
          )}

          <h2>Cooperatives</h2>
          {provinceCooperatives.length === 0 ? (
            <p className="admcrisis-empty">No verified cooperatives listed for this province yet.</p>
          ) : (
            <div className="cards">
              {provinceCooperatives.map((c) => (
                <div className="card" key={c.id}>
                  <h3>{c.name}</h3>
                  {c.mainProducts?.length > 0 && <p>Products: {c.mainProducts.join(", ")}</p>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default AgricultureProvincePage;
