import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyOpportunities } from "../services/investmentOpportunitiesService";
import {
  listInterestsForOpportunity,
  updateInterestStatus,
} from "../services/investmentInterestsService";
import { OPPORTUNITY_STATUS_LABELS, INTEREST_STATUS_LABELS } from "../services/investmentTypes";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function MyInvestmentOpportunities() {
  const [user, setUser] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openInterestsFor, setOpenInterestsFor] = useState(null);
  const [interests, setInterests] = useState([]);
  const [interestsLoading, setInterestsLoading] = useState(false);

  const loadOpportunities = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const data = await listMyOpportunities(uid);
      setOpportunities(data);
    } catch (err) {
      console.error("Failed to load your investment opportunities:", err);
      setError("We couldn't load your opportunities right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }
      await loadOpportunities(currentUser.uid);
    });
    return () => unsubscribe();
  }, [loadOpportunities]);

  const toggleInterests = async (opportunityId) => {
    if (openInterestsFor === opportunityId) {
      setOpenInterestsFor(null);
      return;
    }
    setOpenInterestsFor(opportunityId);
    setInterestsLoading(true);
    try {
      const data = await listInterestsForOpportunity(opportunityId);
      setInterests(data);
    } catch (err) {
      console.error("Failed to load interests:", err);
      setError("Couldn't load interests for this opportunity.");
    } finally {
      setInterestsLoading(false);
    }
  };

  const markInterest = async (interestId, status) => {
    try {
      await updateInterestStatus(interestId, status);
      setInterests((prev) => prev.map((i) => (i.id === interestId ? { ...i, status } : i)));
    } catch (err) {
      console.error("Failed to update interest:", err);
      setError("Couldn't update this interest. Please try again.");
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Investment Opportunities</h1>
        <p>Manage the opportunities you've listed and review investor interest.</p>
      </div>

      <div className="startup-actions">
        <Link to="/investment/create"><button>List an Opportunity</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <p>Please log in to manage your opportunities.</p>
      ) : opportunities.length === 0 ? (
        <div className="card">
          <h3>No opportunities yet</h3>
          <p>List your first opportunity for the Congo Unity investment community.</p>
        </div>
      ) : (
        <div className="cards">
          {opportunities.map((opportunity) => (
            <div className="card" key={opportunity.id}>
              <span className="startup-badge">{OPPORTUNITY_STATUS_LABELS[opportunity.status] || opportunity.status}</span>
              <h3>{opportunity.title}</h3>
              <p>{opportunity.description?.slice(0, 140)}{opportunity.description?.length > 140 ? "…" : ""}</p>
              {opportunity.status === "rejected" && opportunity.adminMessage && (
                <p><strong>Rejected:</strong> {opportunity.adminMessage}</p>
              )}
              <div className="startup-actions">
                {opportunity.status === "approved" && (
                  <Link to={`/investment/${opportunity.id}`}><button type="button">View</button></Link>
                )}
                <Link to={`/investment/${opportunity.id}/edit`}><button type="button">Edit</button></Link>
                <button type="button" onClick={() => toggleInterests(opportunity.id)}>
                  {openInterestsFor === opportunity.id ? "Hide Interests" : "View Interests"}
                </button>
              </div>

              {openInterestsFor === opportunity.id && (
                <div>
                  <h4>Investor Interest</h4>
                  {interestsLoading ? (
                    <p>Loading…</p>
                  ) : interests.length === 0 ? (
                    <p className="startup-empty">No interest received yet.</p>
                  ) : (
                    interests.map((interest) => (
                      <div className="investment-interest-row" key={interest.id}>
                        <p><strong>{interest.investorEmail}</strong> — {INTEREST_STATUS_LABELS[interest.status] || interest.status}</p>
                        <p>{interest.message}</p>
                        <div className="startup-actions">
                          <Link to={`/direct-messages?with=${interest.investorUserId}`}>
                            <button type="button">Message</button>
                          </Link>
                          {interest.status === "new" && (
                            <>
                              <button type="button" onClick={() => markInterest(interest.id, "contacted")}>Mark Contacted</button>
                              <button type="button" onClick={() => markInterest(interest.id, "declined")}>Decline</button>
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyInvestmentOpportunities;
