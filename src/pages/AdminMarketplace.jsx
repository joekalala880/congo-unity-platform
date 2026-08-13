import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listAllListings } from "../services/marketplaceListingsService";
import { LISTING_STATUS_LABELS, listingStatusBadgeSuffix, marketplaceCategoryLabel } from "../services/marketplaceTypes";
import { createNotification } from "../services/notificationService";
import { logAgricultureMinistryAction } from "../services/agricultureAuditLogService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function AdminMarketplace() {
  const [admin, setAdmin] = useState(null);
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listAllListings();
      setListings(data);
    } catch (err) {
      console.error("Failed to load Marketplace admin data:", err);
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

  const pending = listings.filter((l) => l.status === "pending_approval");
  const decided = listings.filter((l) => l.status !== "pending_approval" && l.status !== "draft");

  const notifySeller = async (listing, message) => {
    if (!listing.ownerEmail) return;
    try {
      await createNotification({
        to: listing.ownerEmail, from: "Congo Unity Marketplace",
        type: "Marketplace Listing Update", message, relatedRoute: "/my-marketplace-listings",
      });
    } catch (err) {
      console.error("Failed to notify listing owner:", err);
    }
  };

  const approve = async (listing) => {
    setBusyId(listing.id);
    try {
      await updateDoc(doc(db, "marketplaceListings", listing.id), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() });
      await notifySeller(listing, `Your listing "${listing.title}" was approved and is now live.`);
      if (listing.category === "agriculture" && admin) {
        await logAgricultureMinistryAction(admin, { action: "marketplace_listing_approved", targetType: "marketplaceListing", targetId: listing.id, details: listing.title });
      }
      await loadAll();
    } catch (err) {
      console.error("Failed to approve listing:", err);
      setError("Couldn't approve this listing. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (listing) => {
    const reason = window.prompt("Reason for rejecting this listing? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setBusyId(listing.id);
    try {
      await updateDoc(doc(db, "marketplaceListings", listing.id), { status: "rejected", adminMessage: reason.trim(), updatedAt: serverTimestamp() });
      await notifySeller(listing, `Your listing "${listing.title}" was rejected. Reason: ${reason.trim()}`);
      if (listing.category === "agriculture" && admin) {
        await logAgricultureMinistryAction(admin, { action: "marketplace_listing_rejected", targetType: "marketplaceListing", targetId: listing.id, details: reason.trim() });
      }
      await loadAll();
    } catch (err) {
      console.error("Failed to reject listing:", err);
      setError("Couldn't reject this listing. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleFeatured = async (listing) => {
    setBusyId(listing.id);
    try {
      await updateDoc(doc(db, "marketplaceListings", listing.id), { featured: !listing.featured, updatedAt: serverTimestamp() });
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle featured:", err);
      setError("Couldn't update this listing. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (!admin) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Marketplace Administration</h1>
        <p>Review marketplace listings before they go public.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Listings</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No pending listings.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((listing) => (
                  <div className="admcrisis-row" key={listing.id}>
                    <div className="admcrisis-row-title">
                      <strong>{listing.title}</strong>
                      <span>{marketplaceCategoryLabel(listing.category)} · {listing.province}</span>
                    </div>
                    <p>{listing.description}</p>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === listing.id} onClick={() => approve(listing)}>Approve</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === listing.id} onClick={() => reject(listing)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Approved / Rejected / Closed</h2>
            {decided.length === 0 ? (
              <p className="admcrisis-empty">No decided listings yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decided.map((listing) => (
                  <div className="admcrisis-row" key={listing.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{listing.title}</strong>
                        <span>{marketplaceCategoryLabel(listing.category)}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${listingStatusBadgeSuffix(listing.status)}`}>
                        {LISTING_STATUS_LABELS[listing.status] || listing.status}
                      </span>
                    </div>
                    {listing.status === "approved" && (
                      <div className="admcrisis-row-actions">
                        <button type="button" disabled={busyId === listing.id} onClick={() => toggleFeatured(listing)}>
                          {listing.featured ? "Unfeature" : "Feature"}
                        </button>
                      </div>
                    )}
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

export default AdminMarketplace;
