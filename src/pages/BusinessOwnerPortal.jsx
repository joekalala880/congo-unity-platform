import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listMyRegistrations } from "../services/businessRegistryService";
import { listMyBusinesses } from "../services/businessesService";
import { listMyPostedJobs } from "../services/jobsService";
import { listLicensesForRegistration, requestLicense } from "../services/businessLicensesService";
import { addStaffMember, listStaffForRegistration, setStaffStatus } from "../services/businessStaffService";
import { BUSINESS_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
import { businessStatusBadgeSuffix, BUSINESS_STATUS_LABELS } from "../services/businessTypes";
import { LICENSE_STATUS_LABELS, LICENSE_TYPE_SUGGESTIONS, licenseStatusBadgeSuffix } from "../services/businessLicenseTypes";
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

  const [expandedRegNumber, setExpandedRegNumber] = useState(null);
  const [licenses, setLicenses] = useState([]);
  const [staff, setStaff] = useState([]);
  const [licenseType, setLicenseType] = useState(LICENSE_TYPE_SUGGESTIONS[0]);
  const [issuingAuthority, setIssuingAuthority] = useState("");
  const [isRequestingLicense, setIsRequestingLicense] = useState(false);
  const [staffSearch, setStaffSearch] = useState("");
  const [staffMatches, setStaffMatches] = useState([]);
  const [searchingStaff, setSearchingStaff] = useState(false);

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

  const openRegistration = async (registration) => {
    if (expandedRegNumber === registration.registrationNumber) {
      setExpandedRegNumber(null);
      return;
    }
    setExpandedRegNumber(registration.registrationNumber);
    setStaffSearch("");
    setStaffMatches([]);
    try {
      const [licensesData, staffData] = await Promise.all([
        listLicensesForRegistration(registration.registrationNumber),
        listStaffForRegistration(registration.registrationNumber),
      ]);
      setLicenses(licensesData);
      setStaff(staffData);
    } catch (err) {
      console.error("Failed to load registration details:", err);
      setError("Couldn't load licenses/staff for this business.");
    }
  };

  const submitLicenseRequest = async (registration, e) => {
    e.preventDefault();
    setIsRequestingLicense(true);
    try {
      await requestLicense(user, registration, { licenseType, issuingAuthority: issuingAuthority.trim() });
      setIssuingAuthority("");
      const licensesData = await listLicensesForRegistration(registration.registrationNumber);
      setLicenses(licensesData);
    } catch (err) {
      console.error("Failed to request license:", err);
      setError("Couldn't submit this license request. Please try again.");
    } finally {
      setIsRequestingLicense(false);
    }
  };

  const searchStaffCandidates = async (e) => {
    e.preventDefault();
    if (!staffSearch.trim()) return;
    setSearchingStaff(true);
    setStaffMatches([]);
    try {
      // V12.0 "Public Internet Launch" fix — an unfiltered read here
      // returns every profile regardless of visibility to any signed-in
      // business owner (see Directory.jsx). Non-public citizens won't
      // surface in this search, an accepted trade-off for this feature.
      const snap = await getDocs(
        query(collection(db, "congoleseProfiles"), where("visibility", "==", "public"))
      );
      const needle = staffSearch.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.email, p.firstName, p.lastName, p.citizenId]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 10);
      setStaffMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearchingStaff(false);
    }
  };

  const assignStaff = async (registration, profile) => {
    try {
      const staffName = profile.preferredName || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email;
      await addStaffMember(user, registration, { staffUserId: profile.id, staffName, role: "recruiter" });
      setStaffMatches([]);
      setStaffSearch("");
      const staffData = await listStaffForRegistration(registration.registrationNumber);
      setStaff(staffData);
    } catch (err) {
      console.error("Failed to add staff member:", err);
      setError("Couldn't add this staff member. Please try again.");
    }
  };

  const toggleStaffStatus = async (registration, member) => {
    try {
      const newStatus = member.status === "active" ? "inactive" : "active";
      await setStaffStatus(registration.registrationNumber, member.staffUserId, newStatus);
      const staffData = await listStaffForRegistration(registration.registrationNumber);
      setStaff(staffData);
    } catch (err) {
      console.error("Failed to update staff member:", err);
      setError("Couldn't update this staff member. Please try again.");
    }
  };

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
        <Link to="/business-portal/analytics"><button type="button">Analytics</button></Link>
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
                      <div className="admcrisis-row-actions">
                        <Link to={`/verify/business/${reg.registrationNumber}`}><button type="button">View Public Verification</button></Link>
                        {listing && <Link to={`/businesses/${listing.id}/edit`}><button type="button">Edit Listing</button></Link>}
                        <button type="button" onClick={() => openRegistration(reg)}>
                          {expandedRegNumber === reg.registrationNumber ? "Hide Licenses & Staff" : "Manage Licenses & Staff"}
                        </button>
                      </div>

                      {expandedRegNumber === reg.registrationNumber && (
                        <div>
                          <h3>Licenses &amp; Permits</h3>
                          {licenses.length === 0 ? (
                            <p className="admcrisis-empty">No licenses requested yet.</p>
                          ) : (
                            licenses.map((license) => (
                              <div className="admcrisis-row-inline" key={license.licenseNumber}>
                                <span>{license.licenseType} ({license.licenseNumber})</span>
                                <span className={`crisis-status-badge crisis-status-${licenseStatusBadgeSuffix(license.status)}`}>
                                  {LICENSE_STATUS_LABELS[license.status] || license.status}
                                </span>
                              </div>
                            ))
                          )}
                          <form className="admcrisis-row-actions" onSubmit={(e) => submitLicenseRequest(reg, e)}>
                            <select value={licenseType} onChange={(e) => setLicenseType(e.target.value)}>
                              {LICENSE_TYPE_SUGGESTIONS.map((t) => <option key={t} value={t}>{t}</option>)}
                            </select>
                            <input
                              type="text"
                              placeholder="Issuing authority (optional)"
                              value={issuingAuthority}
                              onChange={(e) => setIssuingAuthority(e.target.value)}
                            />
                            <button type="submit" disabled={isRequestingLicense}>
                              {isRequestingLicense ? "Requesting…" : "Request License"}
                            </button>
                          </form>

                          <h3>Business Staff</h3>
                          {staff.length === 0 ? (
                            <p className="admcrisis-empty">No staff added yet.</p>
                          ) : (
                            staff.map((member) => (
                              <div className="admcrisis-row-inline" key={member.id}>
                                <span>{member.staffName} — {member.role} ({member.status === "active" ? "Active" : "Inactive"})</span>
                                <button type="button" onClick={() => toggleStaffStatus(reg, member)}>
                                  {member.status === "active" ? "Remove" : "Reactivate"}
                                </button>
                              </div>
                            ))
                          )}
                          <form className="admcrisis-row-actions" onSubmit={searchStaffCandidates}>
                            <input
                              type="text"
                              placeholder="Search by name, email, or citizen ID…"
                              value={staffSearch}
                              onChange={(e) => setStaffSearch(e.target.value)}
                            />
                            <button type="submit" disabled={searchingStaff}>{searchingStaff ? "Searching…" : "Search"}</button>
                          </form>
                          {staffMatches.map((profile) => (
                            <div className="admcrisis-row-inline" key={profile.id}>
                              <span>{[profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email}</span>
                              <button type="button" onClick={() => assignStaff(reg, profile)}>Add as Staff</button>
                            </div>
                          ))}
                        </div>
                      )}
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
