import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listActiveHospitals } from "../services/hospitalsService";
import { listVerifiedProfessionals } from "../services/healthProfessionalsService";
import { facilityTypeLabel, professionTypeLabel } from "../services/healthTypes";
import "./HealthPlatform.css";

function Health() {
  const [user, setUser] = useState(null);
  const [hospitals, setHospitals] = useState([]);
  const [professionals, setProfessionals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [hospitalsData, professionalsData] = await Promise.all([
          listActiveHospitals(),
          listVerifiedProfessionals(),
        ]);
        setHospitals(hospitalsData);
        setProfessionals(professionalsData);
      } catch (err) {
        console.error("Failed to load Health Platform data:", err);
        setError("We couldn't load the Health Platform right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const searchResults = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return { hospitals: [], professionals: [] };
    return {
      hospitals: hospitals.filter((h) => `${h.name} ${h.city} ${h.province} ${h.services}`.toLowerCase().includes(term)),
      professionals: professionals.filter((p) => `${p.name} ${p.specialty} ${p.hospitalName}`.toLowerCase().includes(term)),
    };
  }, [search, hospitals, professionals]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Health Platform</h1>
        <p>Find hospitals, clinics, and verified healthcare professionals across the Congo Unity community.</p>
      </div>

      <div className="health-actions">
        {user ? (
          <Link to="/patient-portal"><button>My Health Profile</button></Link>
        ) : (
          <Link to="/login"><button>Log In for Your Health Profile</button></Link>
        )}
        <Link to="/health/facilities"><button type="button">Browse Facilities</button></Link>
        <Link to="/health/professionals"><button type="button">Browse Professionals</button></Link>
      </div>

      <div className="health-filters">
        <input
          type="text"
          placeholder="Search hospitals, clinics, or healthcare professionals…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Health search"
        />
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {search.trim() && !loading && (
        <>
          <h2>Search Results</h2>
          {searchResults.hospitals.length === 0 && searchResults.professionals.length === 0 ? (
            <p className="health-empty">No matches for "{search.trim()}".</p>
          ) : (
            <div className="cards">
              {searchResults.hospitals.map((h) => (
                <div className="card" key={h.id}>
                  <span className="health-badge">{facilityTypeLabel(h.facilityType)}</span>
                  <h3>{h.name}</h3>
                  <p>{h.city}, {h.province}</p>
                  <Link to={`/health/facilities/${h.id}`}><button type="button">View Details</button></Link>
                </div>
              ))}
              {searchResults.professionals.map((p) => (
                <div className="card" key={p.id}>
                  <span className="health-badge">{professionTypeLabel(p.professionType)}</span>
                  <h3>{p.name}</h3>
                  <p>{p.specialty} {p.hospitalName && `· ${p.hospitalName}`}</p>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <h2>Featured Facilities</h2>
      {loading ? (
        <p>Loading…</p>
      ) : hospitals.length === 0 ? (
        <p className="health-empty">No facilities listed yet.</p>
      ) : (
        <div className="cards">
          {hospitals.slice(0, 4).map((h) => (
            <div className="card" key={h.id}>
              {h.emergencyAvailable && <span className="health-badge health-badge-emergency">Emergency Available</span>}
              <h3>{h.name}</h3>
              <p>{facilityTypeLabel(h.facilityType)} · {h.city}, {h.province}</p>
              <Link to={`/health/facilities/${h.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
      <Link to="/health/facilities">View all facilities →</Link>
    </section>
  );
}

export default Health;
