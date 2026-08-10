import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  listAllAgricultureProfiles,
  setAgricultureProfileActive,
} from "../services/agricultureProfilesService";
import {
  createAgriculturalOpportunity,
  listAllAgriculturalOpportunities,
  setAgriculturalOpportunityActive,
} from "../services/agriculturalOpportunitiesService";
import {
  AGRICULTURAL_OPPORTUNITY_TYPES,
  agricultureRoleLabel,
  agriculturalOpportunityTypeLabel,
} from "../services/agricultureTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_OPPORTUNITY = { opportunityType: AGRICULTURAL_OPPORTUNITY_TYPES[0].value, name: "", description: "", organization: "", province: "", applicationUrl: "" };

function AdminAgricultureHub() {
  const [admin, setAdmin] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [opportunityFields, setOpportunityFields] = useState(EMPTY_OPPORTUNITY);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [profileData, opportunityData] = await Promise.all([
        listAllAgricultureProfiles(),
        listAllAgriculturalOpportunities(),
      ]);
      setProfiles(profileData);
      setOpportunities(opportunityData);
    } catch (err) {
      console.error("Failed to load Agriculture Hub admin data:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const toggleProfile = async (profile) => {
    try {
      await setAgricultureProfileActive(profile.id, profile.status !== "active");
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle agriculture profile:", err);
      setError("Couldn't update this directory entry. Please try again.");
    }
  };

  const submitOpportunity = async (e) => {
    e.preventDefault();
    if (!opportunityFields.name.trim()) {
      setError("Opportunity name is required.");
      return;
    }
    try {
      await createAgriculturalOpportunity(admin, opportunityFields);
      setOpportunityFields(EMPTY_OPPORTUNITY);
      await loadAll();
    } catch (err) {
      console.error("Failed to create agricultural opportunity:", err);
      setError("Couldn't save this opportunity. Please try again.");
    }
  };

  const toggleOpportunity = async (opportunity) => {
    try {
      await setAgriculturalOpportunityActive(opportunity.id, opportunity.status !== "active");
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle opportunity:", err);
      setError("Couldn't update this opportunity. Please try again.");
    }
  };

  if (!admin) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Agriculture Business Hub Administration</h1>
        <p>Moderate the farmer/cooperative/buyer/supplier directory and manage agricultural opportunities.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Directory Entries</h2>
            {profiles.length === 0 ? (
              <p className="admcrisis-empty">No directory entries yet.</p>
            ) : (
              <div className="admcrisis-list">
                {profiles.map((profile) => (
                  <div className="admcrisis-row-inline" key={profile.id}>
                    <span>{agricultureRoleLabel(profile.role)} — {profile.name} ({profile.status})</span>
                    <button type="button" onClick={() => toggleProfile(profile)}>
                      {profile.status === "active" ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Agricultural Opportunities</h2>
            <form className="register-form crisisform" onSubmit={submitOpportunity}>
              <label><span>Type</span>
                <select value={opportunityFields.opportunityType} onChange={(e) => setOpportunityFields((p) => ({ ...p, opportunityType: e.target.value }))}>
                  {AGRICULTURAL_OPPORTUNITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </label>
              <label><span>Name</span><input value={opportunityFields.name} onChange={(e) => setOpportunityFields((p) => ({ ...p, name: e.target.value }))} /></label>
              <label className="crisisform-full"><span>Description</span><textarea value={opportunityFields.description} onChange={(e) => setOpportunityFields((p) => ({ ...p, description: e.target.value }))} /></label>
              <label><span>Organization</span><input value={opportunityFields.organization} onChange={(e) => setOpportunityFields((p) => ({ ...p, organization: e.target.value }))} /></label>
              <label><span>Province</span><input value={opportunityFields.province} onChange={(e) => setOpportunityFields((p) => ({ ...p, province: e.target.value }))} /></label>
              <label><span>Application URL</span><input value={opportunityFields.applicationUrl} onChange={(e) => setOpportunityFields((p) => ({ ...p, applicationUrl: e.target.value }))} /></label>
              <div className="crisisform-actions"><button type="submit">Add Opportunity</button></div>
            </form>
            {opportunities.length === 0 ? (
              <p className="admcrisis-empty">No opportunities yet.</p>
            ) : (
              <div className="admcrisis-list">
                {opportunities.map((opportunity) => (
                  <div className="admcrisis-row-inline" key={opportunity.id}>
                    <span>{agriculturalOpportunityTypeLabel(opportunity.opportunityType)} — {opportunity.name}</span>
                    <button type="button" onClick={() => toggleOpportunity(opportunity)}>
                      {opportunity.status === "active" ? "Deactivate" : "Activate"}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default AdminAgricultureHub;
