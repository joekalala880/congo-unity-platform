import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyListings } from "../services/marketplaceListingsService";
import {
  listInquiriesForListing,
  updateInquiryStatus,
} from "../services/marketplaceInquiriesService";
import { LISTING_STATUS_LABELS, INQUIRY_STATUS_LABELS } from "../services/marketplaceTypes";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function MyMarketplaceListings() {
  const [user, setUser] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openInquiriesFor, setOpenInquiriesFor] = useState(null);
  const [inquiries, setInquiries] = useState([]);

  const loadListings = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const data = await listMyListings(uid);
      setListings(data);
    } catch (err) {
      console.error("Failed to load your marketplace listings:", err);
      setError("We couldn't load your listings right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }
      await loadListings(currentUser.uid);
    });
    return () => unsubscribe();
  }, [loadListings]);

  const toggleInquiries = async (listingId) => {
    if (openInquiriesFor === listingId) {
      setOpenInquiriesFor(null);
      return;
    }
    setOpenInquiriesFor(listingId);
    try {
      const data = await listInquiriesForListing(listingId);
      setInquiries(data);
    } catch (err) {
      console.error("Failed to load inquiries:", err);
      setError("Couldn't load inquiries for this listing.");
    }
  };

  const markInquiry = async (inquiryId, status) => {
    try {
      await updateInquiryStatus(inquiryId, status);
      setInquiries((prev) => prev.map((i) => (i.id === inquiryId ? { ...i, status } : i)));
    } catch (err) {
      console.error("Failed to update inquiry:", err);
      setError("Couldn't update this inquiry. Please try again.");
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Marketplace Listings</h1>
        <p>Manage the items and services you've listed and review buyer inquiries.</p>
      </div>

      <div className="startup-actions">
        <Link to="/marketplace/create"><button>List an Item or Service</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : !user ? (
        <p>Please log in to manage your listings.</p>
      ) : listings.length === 0 ? (
        <div className="card">
          <h3>No listings yet</h3>
          <p>List your first item or service for the Congo Unity Marketplace.</p>
        </div>
      ) : (
        <div className="cards">
          {listings.map((listing) => (
            <div className="card" key={listing.id}>
              <span className="startup-badge">{LISTING_STATUS_LABELS[listing.status] || listing.status}</span>
              <h3>{listing.title}</h3>
              <p>{listing.description?.slice(0, 140)}{listing.description?.length > 140 ? "…" : ""}</p>
              {listing.status === "rejected" && listing.adminMessage && (
                <p><strong>Rejected:</strong> {listing.adminMessage}</p>
              )}
              <div className="startup-actions">
                {listing.status === "approved" && (
                  <Link to={`/marketplace/${listing.id}`}><button type="button">View</button></Link>
                )}
                <Link to={`/marketplace/${listing.id}/edit`}><button type="button">Edit</button></Link>
                <button type="button" onClick={() => toggleInquiries(listing.id)}>
                  {openInquiriesFor === listing.id ? "Hide Inquiries" : "View Inquiries"}
                </button>
              </div>

              {openInquiriesFor === listing.id && (
                <div>
                  <h4>Buyer Inquiries</h4>
                  {inquiries.length === 0 ? (
                    <p className="startup-empty">No inquiries received yet.</p>
                  ) : (
                    inquiries.map((inquiry) => (
                      <div className="investment-interest-row" key={inquiry.id}>
                        <p><strong>{inquiry.buyerEmail}</strong> — {INQUIRY_STATUS_LABELS[inquiry.status] || inquiry.status}</p>
                        <p>{inquiry.message}</p>
                        {inquiry.status === "new" && (
                          <div className="startup-actions">
                            <button type="button" onClick={() => markInquiry(inquiry.id, "responded")}>Mark Responded</button>
                            <button type="button" onClick={() => markInquiry(inquiry.id, "declined")}>Decline</button>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyMarketplaceListings;
