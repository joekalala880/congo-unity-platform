import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import {
  createOpportunity,
  listInterestsForOpportunity,
  listOpportunitiesForMinistry,
  updateInterestStatus,
  updateOpportunityStatus,
} from "../services/procurementService";
import {
  PROCUREMENT_CATEGORIES,
  PROCUREMENT_STATUS_LABELS,
  PROCUREMENT_INTEREST_STATUS_LABELS,
  procurementCategoryLabel,
} from "../services/procurementTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  title: "", description: "", category: PROCUREMENT_CATEGORIES[0].value,
  province: "", budget: "", deadline: "", requirements: "",
};

function MinistryProcurement() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const [user, setUser] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [openInterestsFor, setOpenInterestsFor] = useState(null);
  const [interests, setInterests] = useState([]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async (code) => {
    setLoading(true);
    setError("");
    try {
      const data = await listOpportunitiesForMinistry(code);
      setOpportunities(data);
    } catch (err) {
      console.error("Failed to load procurement opportunities:", err);
      setError("We couldn't load procurement opportunities right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ministryLoading) return;
    (async () => {
      if (ministryCode) await loadAll(ministryCode);
      else setLoading(false);
    })();
  }, [ministryLoading, ministryCode, loadAll]);

  const submitOpportunity = async (publish) => {
    if (!fields.title.trim() || !fields.description.trim()) {
      setError("Title and description are required.");
      return;
    }
    try {
      await createOpportunity(user, ministryCode, fields, { publish });
      setFields(EMPTY_FIELDS);
      await loadAll(ministryCode);
    } catch (err) {
      console.error("Failed to create procurement opportunity:", err);
      setError("Couldn't save this opportunity. Please try again.");
    }
  };

  const changeStatus = async (opportunity, status) => {
    try {
      await updateOpportunityStatus(opportunity.id, status);
      await loadAll(ministryCode);
    } catch (err) {
      console.error("Failed to update opportunity status:", err);
      setError("Couldn't update this opportunity. Please try again.");
    }
  };

  const toggleInterests = async (opportunityId) => {
    if (openInterestsFor === opportunityId) {
      setOpenInterestsFor(null);
      return;
    }
    setOpenInterestsFor(opportunityId);
    try {
      const data = await listInterestsForOpportunity(opportunityId);
      setInterests(data);
    } catch (err) {
      console.error("Failed to load interests:", err);
      setError("Couldn't load interests for this opportunity.");
    }
  };

  const markInterest = async (interest, status) => {
    try {
      await updateInterestStatus(user, interest, status);
      setInterests((prev) => prev.map((i) => (i.id === interest.id ? { ...i, status } : i)));
    } catch (err) {
      console.error("Failed to update interest:", err);
      setError("Couldn't update this interest. Please try again.");
    }
  };

  if (ministryLoading || loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (!ministryCode) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>No ministry assigned</h3>
          <p>Your account isn't assigned to a specific ministry, so there's no procurement queue to show here.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Procurement — {ministryCode}</h1>
        <p>Publish procurement opportunities for your ministry and review business interest received. Prototype functionality unless officially authorized.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>New Opportunity</h2>
        <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
          <label className="crisisform-full"><span>Title</span><input value={fields.title} onChange={(e) => setFields((f) => ({ ...f, title: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Description</span><textarea value={fields.description} onChange={(e) => setFields((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Category</span>
            <select value={fields.category} onChange={(e) => setFields((f) => ({ ...f, category: e.target.value }))}>
              {PROCUREMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>Budget</span><input value={fields.budget} onChange={(e) => setFields((f) => ({ ...f, budget: e.target.value }))} placeholder="e.g. $10,000–$25,000" /></label>
          <label><span>Deadline</span><input type="date" value={fields.deadline} onChange={(e) => setFields((f) => ({ ...f, deadline: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Requirements</span><textarea value={fields.requirements} onChange={(e) => setFields((f) => ({ ...f, requirements: e.target.value }))} /></label>
          <div className="crisisform-actions">
            <button type="button" onClick={() => submitOpportunity(false)}>Save Draft</button>
            <button type="button" onClick={() => submitOpportunity(true)}>Publish</button>
          </div>
        </form>
      </div>

      <div className="admcrisis-section">
        <h2>Your Ministry's Opportunities</h2>
        {opportunities.length === 0 ? (
          <p className="admcrisis-empty">No procurement opportunities yet.</p>
        ) : (
          <div className="admcrisis-list">
            {opportunities.map((opportunity) => (
              <div className="admcrisis-row" key={opportunity.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{opportunity.title}</strong>
                    <span>{procurementCategoryLabel(opportunity.category)}</span>
                  </div>
                  <span className="startup-badge">{PROCUREMENT_STATUS_LABELS[opportunity.status] || opportunity.status}</span>
                </div>
                <div className="admcrisis-row-actions">
                  {opportunity.status === "draft" && (
                    <button type="button" onClick={() => changeStatus(opportunity, "published")}>Publish</button>
                  )}
                  {opportunity.status !== "closed" && (
                    <button type="button" onClick={() => changeStatus(opportunity, "closed")}>Close</button>
                  )}
                  <button type="button" onClick={() => toggleInterests(opportunity.id)}>
                    {openInterestsFor === opportunity.id ? "Hide Interests" : "View Interests"}
                  </button>
                </div>

                {openInterestsFor === opportunity.id && (
                  <div>
                    {interests.length === 0 ? (
                      <p className="admcrisis-empty">No interest received yet.</p>
                    ) : (
                      interests.map((interest) => (
                        <div className="admcrisis-row-inline" key={interest.id}>
                          <span>{interest.businessName} — {PROCUREMENT_INTEREST_STATUS_LABELS[interest.status] || interest.status}</span>
                          <div className="admcrisis-row-actions">
                            <Link to={`/direct-messages?with=${interest.businessOwnerUserId}`}>
                              <button type="button">Message</button>
                            </Link>
                            {interest.status === "new" && (
                              <>
                                <button type="button" onClick={() => markInterest(interest, "reviewed")}>Reviewed</button>
                                <button type="button" onClick={() => markInterest(interest, "shortlisted")}>Shortlist</button>
                                <button type="button" onClick={() => markInterest(interest, "declined")}>Decline</button>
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
      </div>
    </section>
  );
}

export default MinistryProcurement;
