import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { createStartup } from "../services/startupsService";
import { listMyRegistrations } from "../services/businessRegistryService";
import { STARTUP_STAGES } from "../services/startupTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

const EMPTY_FIELDS = {
  name: "",
  tagline: "",
  description: "",
  industry: "",
  province: "",
  city: "",
  stage: STARTUP_STAGES[0].value,
  website: "",
  logoUrl: "",
  teamSize: "",
  foundedYear: "",
  businessRegistrationNumber: "",
};

const MAX_FOUNDERS = 10;
const EMPTY_FOUNDER = { name: "", role: "", linkedinUrl: "" };

function CreateStartup() {
  const navigate = useNavigate();
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [founders, setFounders] = useState([{ ...EMPTY_FOUNDER }]);
  const [myRegistrations, setMyRegistrations] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  const user = auth.currentUser;

  useEffect(() => {
    if (!user) return;
    listMyRegistrations(user.uid)
      .then((regs) => setMyRegistrations(regs.filter((r) => r.status === "active")))
      .catch((err) => console.error("Failed to load your business registrations:", err));
  }, [user]);

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const updateFounder = (index, field, value) => {
    setFounders((prev) => prev.map((f, i) => (i === index ? { ...f, [field]: value } : f)));
  };

  const addFounder = () => {
    if (founders.length >= MAX_FOUNDERS) return;
    setFounders((prev) => [...prev, { ...EMPTY_FOUNDER }]);
  };

  const removeFounder = (index) => {
    setFounders((prev) => prev.filter((_, i) => i !== index));
  };

  const validate = () => {
    if (!fields.name.trim()) return "Startup name is required.";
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
      alert("Please log in to list a startup.");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanedFounders = founders
        .map((f) => ({ name: f.name.trim(), role: f.role.trim(), linkedinUrl: f.linkedinUrl.trim() }))
        .filter((f) => f.name);
      await createStartup(user, { ...fields, founders: cleanedFounders }, { submitForApproval });
      alert(
        submitForApproval
          ? "Startup submitted for admin approval. You'll be notified once it's reviewed."
          : "Draft saved. You can find it under My Startups."
      );
      navigate("/my-startups");
    } catch (err) {
      console.error("Failed to create startup:", err);
      setError(err.message || "Couldn't create this startup. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>List Your Startup</h1>
          <p>Please log in to create a startup profile.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>List Your Startup</h1>
        <p>New listings are reviewed by an admin before appearing in the Startup Hub.</p>
      </div>

      <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
        {error && <p className="register-form__error" role="alert">{error}</p>}

        <label><span>Startup Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>Stage</span>
          <select name="stage" value={fields.stage} onChange={handleChange}>
            {STARTUP_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>

        <label className="crisisform-full"><span>Tagline</span><input name="tagline" value={fields.tagline} onChange={handleChange} placeholder="One sentence about your startup" /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Industry</span><input name="industry" value={fields.industry} onChange={handleChange} placeholder="e.g. Fintech, Agritech" /></label>
        <label><span>Website</span><input name="website" value={fields.website} onChange={handleChange} /></label>

        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>
        <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>

        <label><span>Team Size</span><input type="number" min="0" name="teamSize" value={fields.teamSize} onChange={handleChange} /></label>
        <label><span>Founded Year</span><input type="number" min="0" name="foundedYear" value={fields.foundedYear} onChange={handleChange} /></label>

        {myRegistrations.length > 0 && (
          <label className="crisisform-full">
            <span>Link to a Registered Business (optional)</span>
            <select name="businessRegistrationNumber" value={fields.businessRegistrationNumber} onChange={handleChange}>
              <option value="">None</option>
              {myRegistrations.map((r) => (
                <option key={r.registrationNumber} value={r.registrationNumber}>{r.businessName} ({r.registrationNumber})</option>
              ))}
            </select>
          </label>
        )}

        <div className="crisisform-full">
          <h3>Founders</h3>
          {founders.map((founder, index) => (
            <div className="startup-founder-row" key={index}>
              <input type="text" placeholder="Name" value={founder.name} onChange={(e) => updateFounder(index, "name", e.target.value)} />
              <input type="text" placeholder="Role" value={founder.role} onChange={(e) => updateFounder(index, "role", e.target.value)} />
              <input type="text" placeholder="LinkedIn URL" value={founder.linkedinUrl} onChange={(e) => updateFounder(index, "linkedinUrl", e.target.value)} />
              <button type="button" onClick={() => removeFounder(index)}>Remove</button>
            </div>
          ))}
          <button type="button" onClick={addFounder} disabled={founders.length >= MAX_FOUNDERS}>Add Founder</button>
        </div>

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

export default CreateStartup;
