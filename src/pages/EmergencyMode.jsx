import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listActiveEmergencyResources } from "../services/emergencyResourcesService";
import "./EmergencyMode.css";

// V11.0 Phase 23 — deliberately minimal: no images, no wallet/account data,
// nothing that requires being signed in. This is the screen a citizen opens
// when connectivity or time is scarce, so it fetches only emergency
// hotlines (a single small query) instead of every resource type.
function EmergencyMode() {
  const [hotlines, setHotlines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const all = await listActiveEmergencyResources();
        setHotlines(all.filter((r) => r.resourceType === "emergency_hotline"));
      } catch (err) {
        console.error("Failed to load emergency hotlines:", err);
        setError("Couldn't load hotlines — check the Crisis Center directly.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <section className="register-section emergency-mode">
      <div className="register-header">
        <h1>Emergency Mode</h1>
        <p>Fast access to help. This page loads minimal data and works even on a weak connection.</p>
      </div>

      <div className="emergency-mode__links">
        <Link to="/crisis" className="emergency-mode__action">Crisis Center</Link>
        <Link to="/crisis/report" className="emergency-mode__action">Report a Crisis</Link>
        <Link to="/crisis-alerts" className="emergency-mode__action">Active Alerts</Link>
        <Link to="/nearby" className="emergency-mode__action">Nearby Resources</Link>
      </div>

      <h2>Emergency Hotlines</h2>
      {loading ? (
        <p>Loading…</p>
      ) : error ? (
        <p className="register-form__error" role="alert">{error}</p>
      ) : hotlines.length === 0 ? (
        <p>No hotlines are listed yet. Use the Crisis Center link above for verified help.</p>
      ) : (
        <ul className="emergency-mode__hotlines">
          {hotlines.map((h) => (
            <li key={h.id}>
              <strong>{h.name}</strong>
              {h.phone && <> — <a href={`tel:${h.phone}`}>{h.phone}</a></>}
              {h.province && <span> ({h.province})</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default EmergencyMode;
