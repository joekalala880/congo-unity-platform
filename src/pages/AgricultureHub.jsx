import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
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
import { DRC_PROVINCES } from "../services/drcProvinces";
import ReportContentButton from "../components/ReportContentButton";
import { usePageMeta } from "../seo/pageMeta";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

function AgricultureHub() {
  usePageMeta({
    title: "Agriculture Hub",
    description: "Farmer profiles, cooperatives, opportunities, and marketplace listings across the DRC's agriculture sector.",
    path: "/agriculture",
  });
  const [user, setUser] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [myProfile, setMyProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [roleFilter, setRoleFilter] = useState("all");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [productFilter, setProductFilter] = useState("");
  const [savedOpportunityIds, setSavedOpportunityIds] = useState(new Set());

  const [form, setForm] = useState({ name: "", role: AGRICULTURE_ROLES[0].value, description: "", produceOrServices: "", province: "", contactMethod: "" });
  const [showForm, setShowForm] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async (currentUser) => {
    setLoading(true);
    setError("");
    try {
      const [profileData, opportunityData] = await Promise.all([
        listActiveAgricultureProfiles(),
        listActiveAgriculturalOpportunities(),
      ]);
      setProfiles(profileData);
      setOpportunities(opportunityData);

      if (currentUser) {
        const mine = await getMyAgricultureProfile(currentUser.uid);
        if (mine) {
          setMyProfile(mine);
          setForm({
            name: mine.name || "", role: mine.role || AGRICULTURE_ROLES[0].value,
            description: mine.description || "", produceOrServices: mine.produceOrServices || "",
            province: mine.province || "", contactMethod: mine.contactMethod || "",
          });
        }

        const savedSnap = await getDocs(
          query(collection(db, "savedItems"), where("userEmail", "==", currentUser.email), where("type", "==", "agriculturalOpportunity"))
        );
        setSavedOpportunityIds(new Set(
          savedSnap.docs.filter((d) => d.data().removed !== true).map((d) => d.data().opportunityId)
        ));
      } else {
        setSavedOpportunityIds(new Set());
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
      loadAll(currentUser);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const filteredProfiles = useMemo(() => {
    return profiles.filter((p) => {
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (provinceFilter.trim() && !(p.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      if (productFilter.trim()) {
        const haystack = `${p.produceOrServices || ""} ${p.name}`.toLowerCase();
        if (!haystack.includes(productFilter.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [profiles, roleFilter, provinceFilter, productFilter]);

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
      await loadAll(user);
    } catch (err) {
      console.error("Failed to save agriculture profile:", err);
      setError("Couldn't save your listing. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleSaveOpportunity = async (opportunity) => {
    if (!user) {
      alert("Please log in to save opportunities.");
      return;
    }
    try {
      if (savedOpportunityIds.has(opportunity.id)) {
        const existing = await getDocs(
          query(collection(db, "savedItems"), where("userEmail", "==", user.email), where("type", "==", "agriculturalOpportunity"), where("opportunityId", "==", opportunity.id))
        );
        await Promise.all(existing.docs.map((d) => updateDoc(doc(db, "savedItems", d.id), { removed: true })));
        setSavedOpportunityIds((prev) => { const next = new Set(prev); next.delete(opportunity.id); return next; });
      } else {
        await addDoc(collection(db, "savedItems"), {
          userEmail: user.email, type: "agriculturalOpportunity", opportunityId: opportunity.id,
          title: opportunity.name, description: agriculturalOpportunityTypeLabel(opportunity.opportunityType),
          link: "/agriculture", removed: false, createdAt: serverTimestamp(),
        });
        setSavedOpportunityIds((prev) => new Set(prev).add(opportunity.id));
      }
    } catch (err) {
      console.error("Failed to save/unsave opportunity:", err);
      setError("Couldn't update your saved opportunities. Please try again.");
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
        <Link to="/agriculture/marketplace"><button type="button">Agriculture Marketplace</button></Link>
        <Link to="/agriculture/farmers"><button type="button">Farmer Directory</button></Link>
        <Link to="/agriculture/cooperatives"><button type="button">Cooperatives</button></Link>
        <Link to="/businesses"><button type="button">Registered Trade Businesses</button></Link>
        <Link to="/jobs?category=Agriculture"><button type="button">Agriculture Jobs &amp; Internships</button></Link>
        <Link to="/events?category=Agriculture%20Event"><button type="button">Agriculture Events</button></Link>
        <Link to="/agriculture/alerts"><button type="button">Agriculture Alerts</button></Link>
        {user && <Link to="/agriculture/report-crop-disease"><button type="button">Report a Crop Disease</button></Link>}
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

      <h2>Browse by Province</h2>
      <div className="startup-filters">
        {DRC_PROVINCES.map((p) => (
          <Link key={p} to={`/agriculture/province/${encodeURIComponent(p)}`}><button type="button">{p}</button></Link>
        ))}
      </div>

      <h2>Directory</h2>
      <p>Buyers and suppliers listed here are individuals/informal traders. Registered businesses (wholesalers, exporters, equipment companies, transport, processors, storage providers) are in the <Link to="/businesses">Business Directory</Link>.</p>
      <div className="startup-filters">
        <select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
          <option value="all">All Roles</option>
          {AGRICULTURE_ROLES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
        <input type="text" placeholder="Product or service…" value={productFilter} onChange={(e) => setProductFilter(e.target.value)} aria-label="Filter by product or service" />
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
              {p.verified && <span className="startup-badge">Verified</span>}
              <h3>{p.name}</h3>
              {p.description && <p>{p.description}</p>}
              {p.produceOrServices && <p><strong>Produce/Services:</strong> {p.produceOrServices}</p>}
              <p><strong>Province:</strong> {p.province || "—"}</p>
              <p><strong>Contact:</strong> {p.contactMethod}</p>
              <ReportContentButton targetType="agricultureProfile" targetId={p.id} targetTitle={p.name} />
            </div>
          ))}
        </div>
      )}

      <h2>Agricultural Opportunities</h2>
      <p className="startup-empty">Listings here are as submitted by the organization or ministry staff who posted them — they are not automatically verified as official government programs.</p>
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
              {o.province && <p><strong>Province:</strong> {o.province}</p>}
              {o.eligibility && <p><strong>Eligibility:</strong> {o.eligibility}</p>}
              {o.deadline && <p><strong>Deadline:</strong> {o.deadline}</p>}
              {o.amount && <p><strong>Amount:</strong> {o.amount}</p>}
              {o.applicationUrl && <p><a href={o.applicationUrl} target="_blank" rel="noopener noreferrer">Apply / Learn More</a></p>}
              <button type="button" onClick={() => toggleSaveOpportunity(o)}>
                {savedOpportunityIds.has(o.id) ? "Unsave" : "Save"}
              </button>
              <ReportContentButton targetType="agriculturalOpportunity" targetId={o.id} targetTitle={o.name} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AgricultureHub;
