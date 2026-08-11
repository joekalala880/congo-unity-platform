import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  LEGAL_AID_TYPES,
  legalAidTypeLabel,
  createMyLegalAidResource,
  updateMyLegalAidResource,
  listMyLegalAidResources,
  listUnclaimedLegalAidResources,
} from "../services/legalAidService";
import {
  requestLegalAidResourceClaim,
  listMyLegalAidResourceClaims,
} from "../services/legalAidClaimsService";
import "./Crisis.css";
import "./CreateBusiness.css";
import "./MyBusinesses.css";

const EMPTY_FIELDS = {
  resourceType: "lawyer",
  name: "",
  description: "",
  province: "",
  city: "",
  address: "",
  phone: "",
  email: "",
  website: "",
  servicesOffered: "",
  feesInfo: "",
};

const SUBMISSION_STATUS_LABELS = {
  pending_review: "Pending Review",
  approved: "Live",
  rejected: "Rejected",
};

function submissionBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  return "pending";
}

function MyLegalAidListings() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [myListings, setMyListings] = useState([]);
  const [myClaims, setMyClaims] = useState([]);
  const [unclaimed, setUnclaimed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  const [claimSearch, setClaimSearch] = useState("");
  const [claimNoteById, setClaimNoteById] = useState({});
  const [claimBusyId, setClaimBusyId] = useState(null);

  const load = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [listings, claims, unclaimedResources] = await Promise.all([
        listMyLegalAidResources(uid),
        listMyLegalAidResourceClaims(uid),
        listUnclaimedLegalAidResources(),
      ]);
      setMyListings(listings);
      setMyClaims(claims);
      setUnclaimed(unclaimedResources);
    } catch (err) {
      console.error("Failed to load your legal aid listings:", err);
      setError("We couldn't load your legal aid listings right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
      if (currentUser) await load(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [load]);

  const openCreateForm = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (listing) => {
    setEditingId(listing.id);
    setFields({
      resourceType: listing.resourceType || "lawyer",
      name: listing.name || "",
      description: listing.description || "",
      province: listing.province || "",
      city: listing.city || "",
      address: listing.address || "",
      phone: listing.phone || "",
      email: listing.email || "",
      website: listing.website || "",
      servicesOffered: listing.servicesOffered || "",
      feesInfo: listing.feesInfo || "",
    });
    setFormError("");
    setShowForm(true);
  };

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const submitForm = async () => {
    if (!fields.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    if (!user) return;

    setIsSubmitting(true);
    setFormError("");
    try {
      if (editingId) {
        await updateMyLegalAidResource(editingId, fields);
      } else {
        await createMyLegalAidResource(user, fields);
      }
      setShowForm(false);
      await load(user.uid);
    } catch (err) {
      console.error("Failed to save legal aid listing:", err);
      setFormError(err.message || "Couldn't save this listing. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitClaim = async (resourceId) => {
    if (!user) return;
    const note = (claimNoteById[resourceId] || "").trim();
    if (!note) {
      setError("Add a short note explaining your connection to this listing before requesting a claim.");
      return;
    }
    setClaimBusyId(resourceId);
    setError("");
    try {
      await requestLegalAidResourceClaim(user, resourceId, note);
      setClaimNoteById((prev) => ({ ...prev, [resourceId]: "" }));
      await load(user.uid);
    } catch (err) {
      console.error("Failed to request claim:", err);
      setError("Couldn't submit this claim request. Please try again.");
    } finally {
      setClaimBusyId(null);
    }
  };

  const filteredUnclaimed = unclaimed.filter((r) => {
    if (!claimSearch.trim()) return true;
    return `${r.name} ${r.city} ${r.province}`.toLowerCase().includes(claimSearch.trim().toLowerCase());
  });

  const claimStatusByResourceId = myClaims.reduce((acc, c) => {
    acc[c.resourceId] = c.status;
    return acc;
  }, {});

  if (!authChecked || loading) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Legal Aid Listings</h1>
        </div>
        <p>Loading…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Legal Aid Listings</h1>
          <p>Please log in to list your practice or manage an existing listing.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Legal Aid Listings</h1>
        <p>List your practice or clinic in the public Legal Aid Directory, or claim an existing entry.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="mybiz-actions">
        <button type="button" onClick={openCreateForm}>List Your Practice</button>
      </div>

      {showForm && (
        <form className="register-form" onSubmit={(e) => e.preventDefault()}>
          <h3>{editingId ? "Edit Listing" : "New Listing"}</h3>
          {formError && <p className="register-form__error" role="alert">{formError}</p>}

          <label>
            <span>Type</span>
            <select name="resourceType" value={fields.resourceType} onChange={handleChange}>
              {LEGAL_AID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
          <label><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
          <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>
          <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>
          <label><span>Address</span><input name="address" value={fields.address} onChange={handleChange} /></label>
          <label><span>Phone</span><input name="phone" value={fields.phone} onChange={handleChange} /></label>
          <label><span>Email</span><input name="email" value={fields.email} onChange={handleChange} /></label>
          <label><span>Website</span><input name="website" value={fields.website} onChange={handleChange} /></label>
          <label><span>Services Offered</span><input name="servicesOffered" value={fields.servicesOffered} onChange={handleChange} /></label>
          <label><span>Fees Info</span><input name="feesInfo" value={fields.feesInfo} onChange={handleChange} /></label>

          <div className="mybiz-row-actions">
            <button type="button" onClick={submitForm} disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : editingId ? "Resubmit for Review" : "Submit for Review"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} disabled={isSubmitting}>Cancel</button>
          </div>
        </form>
      )}

      <h2>My Listings</h2>
      {myListings.length === 0 ? (
        <div className="card"><p>You haven't listed a practice yet.</p></div>
      ) : (
        <div className="mybiz-list">
          {myListings.map((listing) => (
            <div className="card mybiz-row" key={listing.id}>
              <div className="mybiz-row-title">
                <strong>{listing.name}</strong>
                <span className={`bizowner-badge bizowner-badge-${submissionBadgeSuffix(listing.submissionStatus)}`}>
                  {SUBMISSION_STATUS_LABELS[listing.submissionStatus] || listing.submissionStatus}
                </span>
              </div>
              <p>{legalAidTypeLabel(listing.resourceType)} · {[listing.city, listing.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {listing.submissionStatus === "rejected" && listing.reviewNotes && (
                <p className="mybiz-rejection">Rejected: {listing.reviewNotes}</p>
              )}
              <div className="mybiz-row-actions">
                <button type="button" onClick={() => openEditForm(listing)}>Edit</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <h2>My Claim Requests</h2>
      {myClaims.length === 0 ? (
        <div className="card"><p>You haven't requested to claim any listings.</p></div>
      ) : (
        <div className="mybiz-list">
          {myClaims.map((claim) => (
            <div className="card mybiz-row" key={claim.id}>
              <div className="mybiz-row-title">
                <strong>{unclaimed.find((r) => r.id === claim.resourceId)?.name || claim.resourceId}</strong>
                <span className={`bizowner-badge bizowner-badge-${submissionBadgeSuffix(claim.status === "approved" ? "approved" : claim.status)}`}>
                  {claim.status === "pending" ? "Pending Review" : claim.status === "approved" ? "Approved" : "Rejected"}
                </span>
              </div>
              {claim.status === "rejected" && claim.reviewNotes && <p className="mybiz-rejection">Rejected: {claim.reviewNotes}</p>}
            </div>
          ))}
        </div>
      )}

      <h2>Claim an Existing Listing</h2>
      <input
        type="text"
        placeholder="Search unclaimed listings by name…"
        value={claimSearch}
        onChange={(e) => setClaimSearch(e.target.value)}
        aria-label="Search unclaimed legal aid listings"
      />
      {filteredUnclaimed.length === 0 ? (
        <div className="card"><p>No unclaimed listings match your search.</p></div>
      ) : (
        <div className="mybiz-list">
          {filteredUnclaimed.map((r) => {
            const existingClaimStatus = claimStatusByResourceId[r.id];
            return (
              <div className="card mybiz-row" key={r.id}>
                <div className="mybiz-row-title">
                  <strong>{r.name}</strong>
                  <span>{legalAidTypeLabel(r.resourceType)}</span>
                </div>
                <p>{[r.city, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
                {existingClaimStatus ? (
                  <p>Claim status: {existingClaimStatus}</p>
                ) : (
                  <>
                    <input
                      type="text"
                      placeholder="How are you connected to this listing?"
                      value={claimNoteById[r.id] || ""}
                      onChange={(e) => setClaimNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                      aria-label={`Note for claiming ${r.name}`}
                    />
                    <button type="button" onClick={() => submitClaim(r.id)} disabled={claimBusyId === r.id}>
                      {claimBusyId === r.id ? "Submitting…" : "Request to Claim"}
                    </button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default MyLegalAidListings;
