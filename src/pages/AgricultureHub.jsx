import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  getMyAgricultureProfile,
  listActiveAgricultureProfiles,
  saveMyAgricultureProfile,
} from "../services/agricultureProfilesService";
import { listActiveAgriculturalOpportunities } from "../services/agriculturalOpportunitiesService";
import {
  AGRICULTURE_ROLES,
  agricultureRoleLabel,
  agriculturalOpportunityTypeLabel,
} from "../services/agricultureTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

function AgricultureHub() {
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [roleFilter, setRoleFilter] = useState("all");
  const [provinceFilter, setProvinceFilter] = useState("");

  const [form, setForm] = useState({ name: "", role: AGRICULTURE_ROLES[0].value, description: "", produceOrServices: "", province: "", contactMethod: "" });
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [profileData, opportunityData] = await Promise.all([
        listActiveAgricultureProfiles(),
        listActiveAgriculturalOpportunities(),
      ]);
      setProfiles(profileData);
      setOpportunities(opportunityData);

      if (uid) {
        const mine = await getMyAgricultureProfile(uid);
        if (mine) {
          setMyProfile(mine);
          setForm({
            name: mine.name || "", role: mine.role || AGRICULTURE_ROLES[0].value,
            description: mine.description || "", produceOrServices: mine.produceOrServices || "",
            province: mine.province || "", contactMethod: mine.contactMethod || "",
          });
        }
      }
    } catch (err) {
      console.error("Failed to load Agriculture Business Hub:", err);
      setError("We couldn't load the Agriculture Business Hub right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      loadAll(currentUser?.uid);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (provinceFilter.trim() && !(p.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      return true;
    });
  }, [profiles, roleFilter, provinceFilter]);

  const submitProfile = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.contactMethod.trim()) {
      setError("Name and a contact method are required.");
      return;
    }
    setSaving(true);
    try {
      await saveMyAgricultureProfile(user.uid, form);
      setShowForm(false);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to save agriculture profile:", err);
      setError("Couldn't save your listing. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Agriculture Business Hub</h1>
        <p>Find farmers, cooperatives, buyers, and suppliers, plus agricultural opportunities.</p>
      </div>

      <div className="startup-actions">
        {user ? (
          <button type="button" onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : myProfile ? "Edit My Listing" : "Join the Directory"}
          </button>
        ) : (
          <Link to="/login"><button>Log In to Join the Directory</button></Link>
        )}
        <Link to="/marketplace?category=agriculture"><button type="button">Browse Produce &amp; Equipment Listings</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {showForm && (
        <form className="register-form crisisform" onSubmit={submitProfile}>
          <label><span>Name</span><input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></label>
          <label><span>Role</span>
            <select value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
              {AGRICULTURE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
          <label className="crisisform-full"><span>Description</span><textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Produce / Services</span><input value={form.produceOrServices} onChange={(e) => setForm((f) => ({ ...f, produceOrServices: e.target.value }))} placeholder="e.g. Maize, cassava, tractors" /></label>
          <label><span>Province</span><input value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Contact Method</span><input value={form.contactMethod} onChange={(e) => setForm((f) => ({ ...f, contactMethod: e.target.value }))} placeholder="e.g. phone or email" /></label>
          <div className="crisisform-actions">
            <button type="submit" disabled={saving}>{saving ? "Saving…" : "Save Listing"}</button>
          </div>
        </form>
      )}

      <h2>Directory</h2>
      <div className="startup-filters">
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
          <option value="all">All Roles</option>
          {AGRICULTURE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filteredProfiles.length === 0 ? (
        <p className="startup-empty">No directory entries match your search.</p>
      ) : (
        <div className="cards">
          {filteredProfiles.map((p) => (
            <div className="card" key={p.id}>
              <span className="startup-badge">{agricultureRoleLabel(p.role)}</span>
              <h3>{p.name}</h3>
              {p.description && <p>{p.description}</p>}
              {p.produceOrServices && <p><strong>Produce/Services:</strong> {p.produceOrServices}</p>}
              <p><strong>Province:</strong> {p.province || "—"}</p>
              <p><strong>Contact:</strong> {p.contactMethod}</p>
            </div>
          ))}
        </div>
      )}

      <h2>Agricultural Opportunities</h2>
      {opportunities.length === 0 ? (
        <p className="startup-empty">No opportunities listed yet.</p>
      ) : (
        <div className="cards">
          {opportunities.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{agriculturalOpportunityTypeLabel(o.opportunityType)}</span>
              <h3>{o.name}</h3>
              <p>{o.description}</p>
              {o.organization && <p><strong>Organization:</strong> {o.organization}</p>}
              {o.applicationUrl && <p><a href={o.applicationUrl} target="_blank" rel="noopener noreferrer">Apply / Learn More</a></p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AgricultureHub;
