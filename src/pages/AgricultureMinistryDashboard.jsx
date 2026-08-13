import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listAllFarmers } from "../services/farmersService";
import { listAllCooperatives } from "../services/cooperativesService";
import { listAllListings } from "../services/marketplaceListingsService";
import { listAllAgriculturalOpportunities } from "../services/agriculturalOpportunitiesService";
import { listAllAgricultureProfiles } from "../services/agricultureProfilesService";
import { listAllCropDiseaseReports } from "../services/cropDiseaseReportsService";
import { listAllAgricultureAlerts } from "../services/agricultureAlertsService";
import { AVAILABILITY_STATUS_LABELS } from "../services/agricultureV8Types";
import "./AdminCrisis.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function AgricultureMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [farmers, setFarmers] = useState([]);
  const [cooperatives, setCooperatives] = useState([]);
  const [listings, setListings] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [cropReports, setCropReports] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [farmerData, coopData, listingData, oppData, profileData, cropData, alertData] = await Promise.all([
        listAllFarmers(),
        listAllCooperatives(),
        listAllListings(),
        listAllAgriculturalOpportunities(),
        listAllAgricultureProfiles(),
        listAllCropDiseaseReports(),
        listAllAgricultureAlerts(),
      ]);
      setFarmers(farmerData);
      setCooperatives(coopData);
      setListings(listingData.filter((l) => l.category === "agriculture"));
      setOpportunities(oppData);
      setBusinesses(profileData.filter((p) => p.role === "buyer" || p.role === "supplier"));
      setCropReports(cropData);
      setAlerts(alertData);
    } catch (err) {
      console.error("Failed to load Agriculture Ministry Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const verifiedFarmers = useMemo(() => farmers.filter((f) => f.verificationStatus === "verified"), [farmers]);
  const pendingFarmers = useMemo(() => farmers.filter((f) => f.verificationStatus === "pending"), [farmers]);
  const pendingCooperatives = useMemo(() => cooperatives.filter((c) => c.verificationStatus === "pending"), [cooperatives]);
  const pendingCropReports = useMemo(() => cropReports.filter((r) => r.status === "submitted" || r.status === "under_review"), [cropReports]);
  const activeAlerts = useMemo(() => alerts.filter((a) => a.status === "active"), [alerts]);

  const farmersByProvince = useMemo(() => {
    const counts = {};
    farmers.forEach((f) => { counts[f.province] = (counts[f.province] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [farmers]);

  const cooperativesByProvince = useMemo(() => {
    const counts = {};
    cooperatives.forEach((c) => { counts[c.province] = (counts[c.province] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [cooperatives]);

  const farmersByCrop = useMemo(() => {
    const counts = {};
    farmers.forEach((f) => (f.crops || []).forEach((crop) => { counts[crop] = (counts[crop] || 0) + 1; }));
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [farmers]);

  const listingsByAvailability = useMemo(() => {
    const counts = {};
    listings.forEach((l) => { counts[l.availabilityStatus] = (counts[l.availabilityStatus] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [listings]);

  const recentActivity = useMemo(() => {
    const items = [
      ...farmers.map((f) => ({ id: f.id, type: "Farmer", label: f.farmerId, date: f.updatedAt })),
      ...cooperatives.map((c) => ({ id: c.id, type: "Cooperative", label: c.name, date: c.updatedAt })),
      ...cropReports.map((r) => ({ id: r.id, type: "Crop Report", label: `${r.crop} — ${r.suspectedDisease}`, date: r.updatedAt })),
    ];
    return items
      .filter((i) => i.date)
      .sort((a, b) => (b.date?.toMillis?.() || 0) - (a.date?.toMillis?.() || 0))
      .slice(0, 10);
  }, [farmers, cooperatives, cropReports]);

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "agriculture" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Agriculture ministry staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Agriculture Ministry Dashboard</h1>
        <p>Farmers, cooperatives, marketplace, grants, and crop disease reports across the DRC.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{farmers.length}</span>Total Farmers</div>
            <div className="admcrisis-stat"><span>{verifiedFarmers.length}</span>Verified Farmers</div>
            <div className="admcrisis-stat"><span>{cooperatives.length}</span>Cooperatives</div>
            <div className="admcrisis-stat"><span>{pendingCooperatives.length}</span>Pending Cooperative Verification</div>
            <div className="admcrisis-stat"><span>{listings.length}</span>Produce/Marketplace Listings</div>
            <div className="admcrisis-stat"><span>{opportunities.length}</span>Grants/Programs</div>
            <div className="admcrisis-stat"><span>{businesses.length}</span>Buyers/Suppliers</div>
            <div className="admcrisis-stat"><span>{cropReports.length}</span>Crop Disease Reports</div>
            <div className="admcrisis-stat"><span>{activeAlerts.length}</span>Active Alerts</div>
          </div>

          <div className="admcrisis-section">
            <h2>Pending Moderation / Review Queues</h2>
            <div className="admcrisis-row-actions">
              <Link to="/admin/agriculture/farmers"><button type="button">Farmer Verification ({pendingFarmers.length})</button></Link>
              <Link to="/admin/agriculture/cooperatives"><button type="button">Cooperative Verification ({pendingCooperatives.length})</button></Link>
              <Link to="/admin/agriculture/crop-disease"><button type="button">Crop Disease Reports ({pendingCropReports.length})</button></Link>
              <Link to="/admin/marketplace"><button type="button">Marketplace Moderation</button></Link>
              <Link to="/admin/agriculture-hub"><button type="button">Directory &amp; Grants Moderation</button></Link>
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Farmers by Province</h2>
            {farmersByProvince.length === 0 ? (
              <p className="admcrisis-empty">No farmer records yet.</p>
            ) : (
              <div className="admcrisis-list">
                {farmersByProvince.map(([province, count]) => (
                  <div className="admcrisis-row-inline" key={province}>
                    <span>{province || "Unspecified"}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Cooperatives by Province</h2>
            {cooperativesByProvince.length === 0 ? (
              <p className="admcrisis-empty">No cooperative records yet.</p>
            ) : (
              <div className="admcrisis-list">
                {cooperativesByProvince.map(([province, count]) => (
                  <div className="admcrisis-row-inline" key={province}>
                    <span>{province || "Unspecified"}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Farmers by Crop</h2>
            {farmersByCrop.length === 0 ? (
              <p className="admcrisis-empty">No crop data yet.</p>
            ) : (
              <div className="admcrisis-list">
                {farmersByCrop.map(([crop, count]) => (
                  <div className="admcrisis-row-inline" key={crop}>
                    <span>{crop}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Produce Availability</h2>
            {listingsByAvailability.length === 0 ? (
              <p className="admcrisis-empty">No agriculture marketplace listings yet.</p>
            ) : (
              <div className="admcrisis-list">
                {listingsByAvailability.map(([status, count]) => (
                  <div className="admcrisis-row-inline" key={status}>
                    <span>{AVAILABILITY_STATUS_LABELS[status] || status || "Unspecified"}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Recent Activity</h2>
            {recentActivity.length === 0 ? (
              <p className="admcrisis-empty">No recent activity.</p>
            ) : (
              <div className="admcrisis-list">
                {recentActivity.map((item) => (
                  <div className="admcrisis-row-inline" key={`${item.type}-${item.id}`}>
                    <span>{item.type}: {item.label}</span>
                    <span>{formatDate(item.date)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default AgricultureMinistryDashboard;
