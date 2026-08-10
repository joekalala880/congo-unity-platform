import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyRegistrations } from "../services/businessRegistryService";
import { listMyBusinesses } from "../services/businessesService";
import { listMyPostedJobs } from "../services/jobsService";
import { BUSINESS_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
import { businessStatusBadgeSuffix, BUSINESS_STATUS_LABELS } from "../services/businessTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function registrationBadgeSuffix(status) {
  if (status === "active") return "approved";
  if (status === "suspended" || status === "closed") return "rejected";
  return "pending";
}

function BusinessOwnerPortal() {
  const [user, setUser] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [listings, setListings] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [registrationsData, listingsData, jobsData] = await Promise.all([
        listMyRegistrations(uid),
        listMyBusinesses(uid),
        listMyPostedJobs(uid),
      ]);
      setRegistrations(registrationsData);
      setListings(listingsData);
      setJobs(jobsData);
    } catch (err) {
      console.error("Failed to load Business Owner Portal:", err);
      setError("We couldn't load your business portal right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadAll(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const listingById = (id) => listings.find((l) => l.id === id);

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Business Owner Portal</h1>
          <p>Please log in to view your businesses.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Business Owner Portal</h1>
        <p>Your registered businesses, directory listings, and job postings in one place.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-row-actions">
        <Link to="/businesses/create"><button type="button">List a New Business</button></Link>
        <Link to="/create-job"><button type="button">Post a Job</button></Link>
        <Link to="/employer/jobs"><button type="button">Manage Job Postings</button></Link>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Business Registrations</h2>
            {registrations.length === 0 ? (
              <p className="admcrisis-empty">No official registrations yet. A registry officer creates these from your business directory listing.</p>
            ) : (
              <div className="admcrisis-list">
                {registrations.map((reg) => {
                  const listing = listingById(reg.directoryListingId);
                  return (
                    <div className="admcrisis-row" key={reg.registrationNumber}>
                      <div className="admcrisis-row-inline">
                        <div className="admcrisis-row-title">
                          <strong>{reg.businessName}</strong>
                          <span>{reg.registrationNumber}</span>
                        </div>
                        <span className={`crisis-status-badge crisis-status-${registrationBadgeSuffix(reg.status)}`}>
                          {BUSINESS_REGISTRY_STATUS_LABELS[reg.status] || reg.status}
                        </span>
                      </div>
                      {reg.statusReason && <p className="crisisform-mylist-message">{reg.statusReason}</p>}
                      {reg.licenses?.length > 0 && <p>{reg.licenses.length} license(s) on file</p>}
                      <div className="admcrisis-row-actions">
                        <Link to={`/verify/business/${reg.registrationNumber}`}><button type="button">View Public Verification</button></Link>
                        {listing && <Link to={`/businesses/${listing.id}/edit`}><button type="button">Edit Listing</button></Link>}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Directory Listings</h2>
            {listings.length === 0 ? (
              <p className="admcrisis-empty">No business directory listings yet.</p>
            ) : (
              <div className="admcrisis-list">
                {listings.map((listing) => (
                  <div className="admcrisis-row-inline" key={listing.id}>
                    <span>{listing.businessName}</span>
                    <span className={`crisis-status-badge crisis-status-${businessStatusBadgeSuffix(listing.status)}`}>
                      {BUSINESS_STATUS_LABELS[listing.status] || listing.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Job Postings</h2>
            {jobs.length === 0 ? (
              <p className="admcrisis-empty">No job postings yet.</p>
            ) : (
              <div className="admcrisis-list">
                {jobs.map((job) => (
                  <div className="admcrisis-row-inline" key={job.id}>
                    <span>{job.title}</span>
                    <span>{job.status}</span>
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

export default BusinessOwnerPortal;
