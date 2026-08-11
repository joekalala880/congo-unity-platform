import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyStartups } from "../services/startupsService";
import { STARTUP_STATUS_LABELS } from "../services/startupTypes";
import "./StartupHubPlatform.css";

function MyStartups() {
  const [user, setUser] = useState(null);
  const [startups, setStartups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError("");
      try {
        const data = await listMyStartups(currentUser.uid);
        setStartups(data);
      } catch (err) {
        console.error("Failed to load your startups:", err);
        setError("We couldn't load your startups right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Startups</h1>
        <p>Manage the startups you've listed.</p>
      </div>

      <div className="startup-actions">
        <Link to="/startups/create"><button>List a Startup</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <p>Please log in to manage your startups.</p>
      ) : startups.length === 0 ? (
        <div className="card">
          <h3>No startups yet</h3>
          <p>List your first startup for the Congo Unity community.</p>
        </div>
      ) : (
        <div className="cards">
          {startups.map((startup) => (
            <div className="card" key={startup.id}>
              <span className="startup-badge">{STARTUP_STATUS_LABELS[startup.status] || startup.status}</span>
              <h3>{startup.name}</h3>
              <p>{startup.tagline}</p>
              {startup.status === "rejected" && startup.adminMessage && (
                <p><strong>Rejected:</strong> {startup.adminMessage}</p>
              )}
              {startup.status === "suspended" && startup.adminMessage && (
                <p><strong>Suspended:</strong> {startup.adminMessage}</p>
              )}
              <div className="startup-actions">
                {startup.status === "approved" && (
                  <Link to={`/startups/${startup.id}`}><button type="button">View</button></Link>
                )}
                <Link to={`/startups/${startup.id}/edit`}><button type="button">Edit</button></Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyStartups;
