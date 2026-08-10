import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyProcurementInterests } from "../services/procurementService";
import { PROCUREMENT_INTEREST_STATUS_LABELS } from "../services/procurementTypes";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function MyProcurementInterests() {
  const [user, setUser] = useState(null);
  const [interests, setInterests] = useState([]);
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
        const data = await listMyProcurementInterests(currentUser.uid);
        setInterests(data);
      } catch (err) {
        console.error("Failed to load your procurement interests:", err);
        setError("We couldn't load your procurement interests right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Procurement Interests</h1>
        <p>Track the procurement opportunities your business has expressed interest in.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <p>Please log in to view your procurement interests.</p>
      ) : interests.length === 0 ? (
        <div className="card">
          <h3>No interests yet</h3>
          <p>Browse the <Link to="/procurement">Procurement Portal</Link> to find opportunities.</p>
        </div>
      ) : (
        <div className="cards">
          {interests.map((interest) => (
            <div className="card" key={interest.id}>
              <span className="startup-badge">{PROCUREMENT_INTEREST_STATUS_LABELS[interest.status] || interest.status}</span>
              <h3>{interest.businessName}</h3>
              <p><strong>Ministry:</strong> {interest.ministryCode}</p>
              <p>{interest.message}</p>
              <Link to={`/procurement/${interest.opportunityId}`}><button type="button">View Opportunity</button></Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyProcurementInterests;
