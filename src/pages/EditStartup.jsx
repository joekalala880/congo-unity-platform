import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { closeStartup, getStartup, submitStartupForApproval, updateStartupContent } from "../services/startupsService";
import { STARTUP_STAGES, STARTUP_STATUS_LABELS } from "../services/startupTypes";
import StartupFounderManager from "../components/StartupFounderManager";
import StartupStaffManager from "../components/StartupStaffManager";
import StartupMentorshipPanel from "../components/StartupMentorshipPanel";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

const MAX_FOUNDERS = 10;
const EMPTY_FOUNDER = { name: "", role: "", linkedinUrl: "" };

function EditStartup() {
  const { startupId } = useParams();
  const [user, setUser] = useState(null);
  const [startup, setStartup] = useState(null);
  const [fields, setFields] = useState(null);
  const [founders, setFounders] = useState([]);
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
        const data = await getStartup(startupId);
        setStartup(data);
        if (data) {
          setFields({
            name: data.name || "",
            tagline: data.tagline || "",
            description: data.description || "",
            industry: data.industry || "",
            province: data.province || "",
            city: data.city || "",
            stage: data.stage || STARTUP_STAGES[0].value,
            website: data.website || "",
            logoUrl: data.logoUrl || "",
            teamSize: data.teamSize || "",
            foundedYear: data.foundedYear || "",
          });
          setFounders(data.founders?.length ? data.founders : [{ ...EMPTY_FOUNDER }]);
        }
      } catch (err) {
        console.error("Failed to load startup:", err);
        setError("We couldn't load this startup. Please try again.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [startupId]);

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

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    if (!fields.name.trim() || !fields.description.trim()) {
      setError("Name and description are required.");
      return;
    }

    setIsSubmitting(true);
    try {
      const cleanedFounders = founders
        .map((f) => ({ name: f.name.trim(), role: f.role.trim(), linkedinUrl: f.linkedinUrl.trim() }))
        .filter((f) => f.name);
      await updateStartupContent(startupId, { ...fields, founders: cleanedFounders });
      setStartup((prev) => ({ ...prev, ...fields, founders: cleanedFounders }));
      setSuccessMessage("Startup updated.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to update startup:", err);
      setError(err.message || "Couldn't update this startup. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForApproval = async () => {
    try {
      await submitStartupForApproval(startupId);
      setStartup((prev) => ({ ...prev, status: "pending_approval" }));
    } catch (err) {
      console.error("Failed to submit for approval:", err);
      setError("Couldn't submit this startup for approval. Please try again.");
    }
  };

  const handleClose = async () => {
    if (!window.confirm("Close this startup listing? It will no longer be publicly visible.")) return;
    try {
      await closeStartup(startupId);
      setStartup((prev) => ({ ...prev, status: "closed" }));
    } catch (err) {
      console.error("Failed to close startup:", err);
      setError("Couldn't close this startup. Please try again.");
    }
  };

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (!user || !startup || startup.ownerUserId !== user.uid) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Startup not found</h3>
          <p>This startup doesn't exist or isn't yours to edit.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Edit Startup</h1>
        <span className="startup-badge">{STARTUP_STATUS_LABELS[startup.status] || startup.status}</span>
      </div>

      {startup.status === "rejected" && startup.adminMessage && (
        <p className="register-form__error" role="alert">Rejected: {startup.adminMessage}</p>
      )}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label><span>Startup Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>Stage</span>
          <select name="stage" value={fields.stage} onChange={handleChange}>
            {STARTUP_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </label>

        <label className="crisisform-full"><span>Tagline</span><input name="tagline" value={fields.tagline} onChange={handleChange} /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Industry</span><input name="industry" value={fields.industry} onChange={handleChange} /></label>
        <label><span>Website</span><input name="website" value={fields.website} onChange={handleChange} /></label>

        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>
        <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>

        <label><span>Team Size</span><input type="number" min="0" name="teamSize" value={fields.teamSize} onChange={handleChange} /></label>
        <label><span>Founded Year</span><input type="number" min="0" name="foundedYear" value={fields.foundedYear} onChange={handleChange} /></label>

        {startup.businessRegistrationNumber && (
          <label><span>Linked Business Registration</span><input value={startup.businessRegistrationNumber} disabled /></label>
        )}

        <div className="crisisform-full">
          <h3>Founders (display info)</h3>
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
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save Changes"}</button>
          {startup.status === "draft" && (
            <button type="button" onClick={handleSubmitForApproval}>Submit for Approval</button>
          )}
          {startup.status !== "closed" && (
            <button type="button" onClick={handleClose}>Close Startup</button>
          )}
          <Link to="/my-startups"><button type="button">Back to My Startups</button></Link>
        </div>
      </form>

      <StartupFounderManager startup={startup} owner={user} />
      <StartupStaffManager startup={startup} owner={user} />
      <StartupMentorshipPanel startup={startup} owner={user} />
    </section>
  );
}

export default EditStartup;
