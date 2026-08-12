import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { auth } from "../firebase";
import { createListing } from "../services/marketplaceListingsService";
import { MARKETPLACE_CATEGORIES } from "../services/marketplaceTypes";
import { AGRICULTURE_MARKETPLACE_CATEGORIES } from "../services/agricultureV8Types";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

const EMPTY_FIELDS = {
  title: "",
  description: "",
  category: MARKETPLACE_CATEGORIES[0].value,
  province: "",
  price: "",
  unit: "",
  quantity: "",
  contactPreference: "",
  agricultureCategory: AGRICULTURE_MARKETPLACE_CATEGORIES[0].value,
  variety: "",
  harvestDate: "",
  availableFrom: "",
  availableUntil: "",
};

function CreateMarketplaceListing() {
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
      alert("Please log in to list an item or service.");
      return;
    }

    setIsSubmitting(true);
    try {
      await createListing(user, fields, { submitForApproval });
      alert(
        submitForApproval
          ? "Listing submitted for admin approval. You'll be notified once it's reviewed."
          : "Draft saved. You can find it under My Listings."
      );
      navigate("/my-marketplace-listings");
    } catch (err) {
      console.error("Failed to create marketplace listing:", err);
      setError(err.message || "Couldn't create this listing. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>List an Item or Service</h1>
          <p>Please log in to create a listing.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>List an Item or Service</h1>
        <p>New listings are reviewed by an admin before appearing in the Marketplace.</p>
      </div>

      <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
        {error && <p className="register-form__error" role="alert">{error}</p>}

        <label className="crisisform-full"><span>Title</span><input name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Fresh cassava flour, bulk supply" /></label>
        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>

        <label><span>Category</span>
          <select name="category" value={fields.category} onChange={handleChange}>
            {MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>

        <label><span>Price</span><input name="price" value={fields.price} onChange={handleChange} placeholder="e.g. $20" /></label>
        <label><span>Unit</span><input name="unit" value={fields.unit} onChange={handleChange} placeholder="e.g. per kg, per hour" /></label>
        <label><span>Quantity Available</span><input name="quantity" value={fields.quantity} onChange={handleChange} /></label>
        <label><span>Preferred Contact Method</span><input name="contactPreference" value={fields.contactPreference} onChange={handleChange} placeholder="e.g. phone, email" /></label>

        {fields.category === "agriculture" && (
          <>
            <label><span>Agriculture Type</span>
              <select name="agricultureCategory" value={fields.agricultureCategory} onChange={handleChange}>
                {AGRICULTURE_MARKETPLACE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label><span>Variety (optional)</span><input name="variety" value={fields.variety} onChange={handleChange} placeholder="e.g. Yellow cassava" /></label>
            <label><span>Harvest Date (optional)</span><input type="date" name="harvestDate" value={fields.harvestDate} onChange={handleChange} /></label>
            <label><span>Available From (optional)</span><input type="date" name="availableFrom" value={fields.availableFrom} onChange={handleChange} /></label>
            <label><span>Available Until (optional)</span><input type="date" name="availableUntil" value={fields.availableUntil} onChange={handleChange} /></label>
          </>
        )}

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

export default CreateMarketplaceListing;
