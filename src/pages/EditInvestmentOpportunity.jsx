import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  closeOpportunity,
  getOpportunity,
  submitOpportunityForApproval,
  updateOpportunityContent,
} from "../services/investmentOpportunitiesService";
import { FUNDING_TYPES, OPPORTUNITY_STATUS_LABELS } from "../services/investmentTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

function EditInvestmentOpportunity() {
  const { opportunityId } = useParams();
  const [user, setUser] = useState(null);
  const [opportunity, setOpportunity] = useState(null);
  const [fields, setFields] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }
      try {
        const data = await getOpportunity(opportunityId);
        setOpportunity(data);
        if (data) {
          setFields({
            title: data.title || "",
            description: data.description || "",
            industry: data.industry || "",
            province: data.province || "",
            fundingType: data.fundingType || FUNDING_TYPES[0].value,
            amountSought: data.amountSought || "",
            useOfFunds: data.useOfFunds || "",
            contactPreference: data.contactPreference || "",
          });
        }
      } catch (err) {
        console.error("Failed to load investment opportunity:", err);
        setError("We couldn't load this opportunity. Please try again.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [opportunityId]);

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    if (!fields.title.trim() || !fields.description.trim()) {
      setError("Title and description are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      await updateOpportunityContent(opportunityId, fields);
      setOpportunity((prev) => ({ ...prev, ...fields }));
      setSuccessMessage("Opportunity updated.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to update investment opportunity:", err);
      setError(err.message || "Couldn't update this opportunity. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForApproval = async () => {
    try {
      await submitOpportunityForApproval(opportunityId);
      setOpportunity((prev) => ({ ...prev, status: "pending_approval" }));
    } catch (err) {
      console.error("Failed to submit for approval:", err);
      setError("Couldn't submit this opportunity for approval. Please try again.");
    }
  };

  const handleClose = async () => {
    if (!window.confirm("Close this opportunity listing? It will no longer be publicly visible.")) return;
    try {
      await closeOpportunity(opportunityId);
      setOpportunity((prev) => ({ ...prev, status: "closed" }));
    } catch (err) {
      console.error("Failed to close investment opportunity:", err);
      setError("Couldn't close this opportunity. Please try again.");
    }
  };

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (!user || !opportunity || opportunity.ownerUserId !== user.uid) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Opportunity not found</h3>
          <p>This opportunity doesn't exist or isn't yours to edit.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Edit Investment Opportunity</h1>
        <span className="startup-badge">{OPPORTUNITY_STATUS_LABELS[opportunity.status] || opportunity.status}</span>
      </div>

      {opportunity.status === "rejected" && opportunity.adminMessage && (
        <p className="register-form__error" role="alert">Rejected: {opportunity.adminMessage}</p>
      )}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label className="crisisform-full"><span>Title</span><input name="title" value={fields.title} onChange={handleChange} /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Funding Type</span>
          <select name="fundingType" value={fields.fundingType} onChange={handleChange}>
            {FUNDING_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </label>
        <label><span>Amount Sought</span><input name="amountSought" value={fields.amountSought} onChange={handleChange} /></label>

        <label><span>Industry</span><input name="industry" value={fields.industry} onChange={handleChange} /></label>
        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Use of Funds</span><textarea name="useOfFunds" value={fields.useOfFunds} onChange={handleChange} /></label>
        <label className="crisisform-full"><span>Preferred Contact Method</span><input name="contactPreference" value={fields.contactPreference} onChange={handleChange} /></label>

        <div className="crisisform-actions">
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save Changes"}</button>
          {opportunity.status === "draft" && (
            <button type="button" onClick={handleSubmitForApproval}>Submit for Approval</button>
          )}
          {opportunity.status !== "closed" && (
            <button type="button" onClick={handleClose}>Close Opportunity</button>
          )}
          <Link to="/my-investment-opportunities"><button type="button">Back to My Opportunities</button></Link>
        </div>
      </form>
    </section>
  );
}

export default EditInvestmentOpportunity;
