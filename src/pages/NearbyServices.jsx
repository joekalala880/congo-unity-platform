import { useState } from "react";
import { Link } from "react-router-dom";
import { listActiveEmergencyResources } from "../services/emergencyResourcesService";
import { listActiveHospitals } from "../services/hospitalsService";
import { listActiveLegalAidResources } from "../services/legalAidService";
import { listActiveCourts } from "../services/courtDirectoryService";
import { listActiveSchools } from "../services/schoolsService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { requestCurrentPosition } from "../mobile/location";
import "./NearbyServices.css";

const CATEGORIES = [
  { key: "emergency", label: "Emergency Resources", linkTo: "/crisis/resources", fetch: listActiveEmergencyResources },
  { key: "hospitals", label: "Hospitals & Clinics", linkTo: "/health/facilities", fetch: listActiveHospitals },
  { key: "legalAid", label: "Legal Aid", linkTo: "/legal-aid", fetch: listActiveLegalAidResources },
  { key: "courts", label: "Courts", linkTo: "/court-directory", fetch: listActiveCourts },
  { key: "schools", label: "Schools", linkTo: "/education/schools", fetch: listActiveSchools },
];

function matchesProvince(item, province) {
  if (!province) return true;
  return (item.province || "").toLowerCase() === province.toLowerCase();
}

function NearbyServices() {
  const [province, setProvince] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [locationState, setLocationState] = useState("idle");
  const [coordinates, setCoordinates] = useState(null);

  async function handleFindServices() {
    setLoading(true);
    setError("");
    try {
      const lists = await Promise.all(CATEGORIES.map((c) => c.fetch()));
      const byCategory = {};
      CATEGORIES.forEach((c, i) => {
        byCategory[c.key] = lists[i].filter((item) => matchesProvince(item, province));
      });
      setResults(byCategory);
    } catch (err) {
      console.error("Failed to load nearby services:", err);
      setError("We couldn't load services right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUseLocation() {
    setLocationState("requesting");
    try {
      const position = await requestCurrentPosition();
      setCoordinates(position);
      setLocationState("granted");
    } catch (err) {
      console.error("Location request failed:", err);
      setLocationState("denied");
    }
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Nearby Services</h1>
        <p>Find emergency resources, hospitals, legal aid, courts, and schools in your province.</p>
      </div>

      <div className="nearby-location">
        <button type="button" onClick={handleUseLocation} disabled={locationState === "requesting"}>
          {locationState === "granted" ? "Location detected" : "Use my location"}
        </button>
        {locationState === "granted" && coordinates && (
          <p className="nearby-location__hint">
            Your approximate coordinates are {coordinates.latitude.toFixed(2)}, {coordinates.longitude.toFixed(2)}.
            This app can't automatically match coordinates to a province — please confirm your province below.
          </p>
        )}
        {locationState === "denied" && (
          <p className="nearby-location__hint">
            Location wasn't available. You can still pick your province manually below. Location access is always optional.
          </p>
        )}
      </div>

      <div className="nearby-filters">
        <select value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Select your province">
          <option value="">All provinces</option>
          {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
        </select>
        <button type="button" onClick={handleFindServices} disabled={loading}>
          {loading ? "Searching…" : "Find services"}
        </button>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {results && (
        <div className="nearby-results">
          {CATEGORIES.map((c) => (
            <div className="card" key={c.key}>
              <h3>{c.label}</h3>
              <p>{results[c.key].length} found{province ? ` in ${province}` : ""}.</p>
              <Link to={c.linkTo}>View directory →</Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default NearbyServices;
