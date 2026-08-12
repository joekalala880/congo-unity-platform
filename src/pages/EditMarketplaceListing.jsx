import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  closeListing,
  getListing,
  setListingAvailabilityStatus,
  submitListingForApproval,
  updateListingContent,
} from "../services/marketplaceListingsService";
import { MARKETPLACE_CATEGORIES, LISTING_STATUS_LABELS } from "../services/marketplaceTypes";
import { AGRICULTURE_MARKETPLACE_CATEGORIES, AVAILABILITY_STATUS_LABELS } from "../services/agricultureV8Types";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

function EditMarketplaceListing() {
  const { listingId } = useParams();
  const [user, setUser] = useState(null);
  const [listing, setListing] = useState(null);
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
        const data = await getListing(listingId);
        setListing(data);
        if (data) {
          setFields({
            title: data.title || "",
            description: data.description || "",
            category: data.category || MARKETPLACE_CATEGORIES[0].value,
            province: data.province || "",
            price: data.price || "",
            unit: data.unit || "",
            quantity: data.quantity || "",
            contactPreference: data.contactPreference || "",
            agricultureCategory: data.agricultureCategory || AGRICULTURE_MARKETPLACE_CATEGORIES[0].value,
            variety: data.variety || "",
            harvestDate: data.harvestDate || "",
            availableFrom: data.availableFrom || "",
            availableUntil: data.availableUntil || "",
          });
        }
      } catch (err) {
        console.error("Failed to load marketplace listing:", err);
        setError("We couldn't load this listing. Please try again.");
      } finally {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, [listingId]);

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
      await updateListingContent(listingId, fields);
      setListing((prev) => ({ ...prev, ...fields }));
      setSuccessMessage("Listing updated.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to update marketplace listing:", err);
      setError(err.message || "Couldn't update this listing. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitForApproval = async () => {
    try {
      await submitListingForApproval(listingId);
      setListing((prev) => ({ ...prev, status: "pending_approval" }));
    } catch (err) {
      console.error("Failed to submit for approval:", err);
      setError("Couldn't submit this listing for approval. Please try again.");
    }
  };

  const handleClose = async () => {
    if (!window.confirm("Close this listing? It will no longer be publicly visible.")) return;
    try {
      await closeListing(listingId);
      setListing((prev) => ({ ...prev, status: "closed" }));
    } catch (err) {
      console.error("Failed to close marketplace listing:", err);
      setError("Couldn't close this listing. Please try again.");
    }
  };

  const handleAvailabilityChange = async (availabilityStatus) => {
    try {
      await setListingAvailabilityStatus(listingId, availabilityStatus);
      setListing((prev) => ({ ...prev, availabilityStatus }));
    } catch (err) {
      console.error("Failed to update availability:", err);
      setError("Couldn't update availability. Please try again.");
    }
  };

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (!user || !listing || listing.ownerUserId !== user.uid) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Listing not found</h3>
          <p>This listing doesn't exist or isn't yours to edit.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Edit Listing</h1>
        <span className="startup-badge">{LISTING_STATUS_LABELS[listing.status] || listing.status}</span>
      </div>

      {listing.status === "rejected" && listing.adminMessage && (
        <p className="register-form__error" role="alert">Rejected: {listing.adminMessage}</p>
      )}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      {listing.status === "approved" && listing.category === "agriculture" && (
        <div className="card">
          <h3>Availability</h3>
          <p>Current: {AVAILABILITY_STATUS_LABELS[listing.availabilityStatus] || listing.availabilityStatus}</p>
          <select value={listing.availabilityStatus || "available"} onChange={(e) => handleAvailabilityChange(e.target.value)}>
            <option value="available">Available</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
            <option value="expired">Expired</option>
          </select>
        </div>
      )}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label className="crisisform-full"><span>Title</span><input name="title" value={fields.title} onChange={handleChange} /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Category</span>
          <select name="category" value={fields.category} onChange={handleChange}>
            {MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>

        <label><span>Price</span><input name="price" value={fields.price} onChange={handleChange} /></label>
        <label><span>Unit</span><input name="unit" value={fields.unit} onChange={handleChange} /></label>
        <label><span>Quantity Available</span><input name="quantity" value={fields.quantity} onChange={handleChange} /></label>
        <label><span>Preferred Contact Method</span><input name="contactPreference" value={fields.contactPreference} onChange={handleChange} /></label>

        {fields.category === "agriculture" && (
          <>
            <label><span>Agriculture Type</span>
              <select name="agricultureCategory" value={fields.agricultureCategory} onChange={handleChange}>
                {AGRICULTURE_MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label><span>Variety (optional)</span><input name="variety" value={fields.variety} onChange={handleChange} /></label>
            <label><span>Harvest Date (optional)</span><input type="date" name="harvestDate" value={fields.harvestDate} onChange={handleChange} /></label>
            <label><span>Available From (optional)</span><input type="date" name="availableFrom" value={fields.availableFrom} onChange={handleChange} /></label>
            <label><span>Available Until (optional)</span><input type="date" name="availableUntil" value={fields.availableUntil} onChange={handleChange} /></label>
          </>
        )}

        <div className="crisisform-actions">
          <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving…" : "Save Changes"}</button>
          {listing.status === "draft" && (
            <button type="button" onClick={handleSubmitForApproval}>Submit for Approval</button>
          )}
          {listing.status !== "closed" && (
            <button type="button" onClick={handleClose}>Close Listing</button>
          )}
          <Link to="/my-marketplace-listings"><button type="button">Back to My Listings</button></Link>
        </div>
      </form>
    </section>
  );
}

export default EditMarketplaceListing;
