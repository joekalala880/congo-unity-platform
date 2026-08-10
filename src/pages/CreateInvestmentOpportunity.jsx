import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { createOpportunity } from "../services/investmentOpportunitiesService";
import { FUNDING_TYPES } from "../services/investmentTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

const EMPTY_FIELDS = {
  title: "",
  description: "",
  industry: "",
  province: "",
  fundingType: FUNDING_TYPES[0].value,
  amountSought: "",
  useOfFunds: "",
  contactPreference: "",
};

function CreateInvestmentOpportunity() {
  const navigate = useNavigate();
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const user = auth.currentUser;

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const validate = () => {
    if (!fields.title.trim()) return "A title is required.";
    if (!fields.description.trim()) return "A description is required.";
    return "";
  };

  const submit = async (submitForApproval) => {
    setError("");
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }
    if (!user) {
      alert("Please log in to list an opportunity.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createOpportunity(user, fields, { submitForApproval });
      alert(
        submitForApproval
          ? "Opportunity submitted for admin approval. You'll be notified once it's reviewed."
          : "Draft saved. You can find it under My Opportunities."
      );
      navigate("/my-investment-opportunities");
    } catch (err) {
      console.error("Failed to create investment opportunity:", err);
      setError(err.message || "Couldn't create this opportunity. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>List an Investment Opportunity</h1>
          <p>Please log in to create an opportunity listing.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>List an Investment Opportunity</h1>
        <p>New listings are reviewed by an admin before appearing in the Investment Portal.</p>
      </div>

      <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
        {error && <p className="register-form__error" role="alert">{error}</p>}

        <label className="crisisform-full"><span>Title</span><input name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Seed round for a Kinshasa agritech startup" /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Funding Type</span>
          <select name="fundingType" value={fields.fundingType} onChange={handleChange}>
            {FUNDING_TYPES.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </label>
        <label><span>Amount Sought</span><input name="amountSought" value={fields.amountSought} onChange={handleChange} placeholder="e.g. $50,000" /></label>

        <label><span>Industry</span><input name="industry" value={fields.industry} onChange={handleChange} placeholder="e.g. Agritech, Fintech" /></label>
        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Use of Funds</span><textarea name="useOfFunds" value={fields.useOfFunds} onChange={handleChange} /></label>
        <label className="crisisform-full"><span>Preferred Contact Method</span><input name="contactPreference" value={fields.contactPreference} onChange={handleChange} placeholder="e.g. email, phone" /></label>

        <div className="crisisform-actions">
          <button type="button" onClick={() => submit(false)} disabled={isSubmitting}>
            {isSubmitting ? "Saving…" : "Save Draft"}
          </button>
          <button type="button" onClick={() => submit(true)} disabled={isSubmitting}>
            {isSubmitting ? "Submitting…" : "Submit for Approval"}
          </button>
        </div>
      </form>
    </section>
  );
}

export default CreateInvestmentOpportunity;
