import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getListing } from "../services/marketplaceListingsService";
import { sendInquiry } from "../services/marketplaceInquiriesService";
import { createNotification } from "../services/notificationService";
import { marketplaceCategoryLabel } from "../services/marketplaceTypes";
import { AVAILABILITY_STATUS_LABELS, agricultureMarketplaceCategoryLabel } from "../services/agricultureV8Types";
import ReportContentButton from "../components/ReportContentButton";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function MarketplaceListingDetails() {
  const { id } = useParams();
  const [user, setUser] = useState(null);
  const [listing, setListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getListing(id);
        setListing(data);
      } catch (err) {
        console.error("Failed to load marketplace listing:", err);
        setError("We couldn't load this listing. It may not exist or isn't public.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const submitInquiry = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please include a short message before sending.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await sendInquiry(user, listing, message.trim());
      if (listing.ownerEmail) {
        try {
          await createNotification({
            to: listing.ownerEmail, from: "Congo Unity Marketplace", fromUserId: user.uid,
            type: "New Marketplace Inquiry", message: `You have a new inquiry on "${listing.title}".`,
            relatedRoute: "/my-marketplace-listings",
          });
        } catch (notifyErr) {
          console.error("Failed to notify listing owner of inquiry:", notifyErr);
        }
      }
      setSent(true);
    } catch (err) {
      console.error("Failed to send inquiry:", err);
      setError("Couldn't send your inquiry. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (error && !listing) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Listing not found</h3>
          <p>{error}</p>
          <Link to="/marketplace"><button type="button">Back to Marketplace</button></Link>
        </div>
      </section>
    );
  }

  const isOwner = user && listing.ownerUserId === user.uid;

  return (
    <section className="register-section">
      <div className="register-header">
        <span className="startup-badge">{marketplaceCategoryLabel(listing.category)}</span>
        <h1>{listing.title}</h1>
      </div>

      <div className="card">
        <p>{listing.description}</p>
        {listing.price && <p><strong>Price:</strong> {listing.price}{listing.unit && ` / ${listing.unit}`}</p>}
        {listing.quantity && <p><strong>Quantity Available:</strong> {listing.quantity}</p>}
        {listing.province && <p><strong>Province:</strong> {listing.province}</p>}
        {listing.contactPreference && <p><strong>Preferred Contact:</strong> {listing.contactPreference}</p>}
        {listing.category === "agriculture" && (
          <>
            {listing.agricultureCategory && <p><strong>Type:</strong> {agricultureMarketplaceCategoryLabel(listing.agricultureCategory)}</p>}
            {listing.variety && <p><strong>Variety:</strong> {listing.variety}</p>}
            {listing.harvestDate && <p><strong>Harvest Date:</strong> {listing.harvestDate}</p>}
            {(listing.availableFrom || listing.availableUntil) && (
              <p><strong>Available:</strong> {listing.availableFrom || "—"} to {listing.availableUntil || "—"}</p>
            )}
            {listing.availabilityStatus && <p><strong>Status:</strong> {AVAILABILITY_STATUS_LABELS[listing.availabilityStatus]}</p>}
          </>
        )}
      </div>

      {!isOwner && (
        <div className="card">
          <h3>Send an Inquiry</h3>
          {!user ? (
            <p><Link to="/login">Log in</Link> to contact this seller.</p>
          ) : sent ? (
            <p>Your inquiry has been sent. The seller can now reach out to you directly.</p>
          ) : (
            <form className="register-form crisisform" onSubmit={submitInquiry}>
              {error && <p className="register-form__error" role="alert">{error}</p>}
              <label className="crisisform-full">
                <span>Message</span>
                <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ask about pricing, availability, or delivery…" />
              </label>
              <div className="crisisform-actions">
                <button type="submit" disabled={sending}>{sending ? "Sending…" : "Send Inquiry"}</button>
              </div>
            </form>
          )}
        </div>
      )}

      <ReportContentButton targetType="marketplaceListing" targetId={id} targetTitle={listing.title} />

      <Link to="/marketplace"><button type="button">Back to Marketplace</button></Link>
    </section>
  );
}

export default MarketplaceListingDetails;
