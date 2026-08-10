import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listRegistrations } from "../services/businessRegistryService";
import { listApprovedBusinesses } from "../services/businessesService";
import { listPublishedJobs } from "../services/jobsService";
import { listAllLicenses } from "../services/businessLicensesService";
import { BUSINESS_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
import "./AdminCrisis.css";

function CommerceMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [registrations, setRegistrations] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [registrationsData, businessesData, jobsData, licensesData] = await Promise.all([
        listRegistrations(),
        listApprovedBusinesses(),
        listPublishedJobs(),
        listAllLicenses(),
      ]);
      setRegistrations(registrationsData);
      setBusinesses(businessesData);
      setJobs(jobsData);
      setLicenses(licensesData);
    } catch (err) {
      console.error("Failed to load Ministry of Commerce Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const businessById = useMemo(() => {
    const map = {};
    businesses.forEach((b) => { map[b.id] = b; });
    return map;
  }, [businesses]);

  const registrationsByStatus = useMemo(() => {
    const counts = {};
    registrations.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    return counts;
  }, [registrations]);

  const registrationsByProvince = useMemo(() => {
    const counts = {};
    registrations.forEach((r) => {
      const listing = businessById[r.directoryListingId];
      const key = listing?.provinceOrState || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [registrations, businessById]);

  // Business/Economy Platform V6.0 Phase 14 — industry breakdown, same
  // shape as the existing province breakdown just above.
  const registrationsByIndustry = useMemo(() => {
    const counts = {};
    registrations.forEach((r) => {
      const listing = businessById[r.directoryListingId];
      const key = listing?.category || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [registrations, businessById]);

  // Aggregate only — jobs.applicationCount (Phase 14), never individual
  // jobApplications documents, which stay employer/applicant/admin-only
  // for candidate privacy.
  const totalApplications = useMemo(
    () => jobs.reduce((sum, j) => sum + (j.applicationCount || 0), 0),
    [jobs]
  );

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "commerce" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Ministry of Commerce staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Ministry of Commerce Dashboard</h1>
        <p>National overview of business registrations, active listings, and job postings.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{registrations.length}</span>Registered Businesses</div>
            <div className="admcrisis-stat"><span>{registrationsByStatus.active || 0}</span>Verified</div>
            <div className="admcrisis-stat"><span>{registrationsByStatus.suspended || 0}</span>Suspended</div>
            <div className="admcrisis-stat"><span>{registrationsByStatus.pending || 0}</span>Pending Verification</div>
            <div className="admcrisis-stat"><span>{licenses.filter((l) => l.status === "pending").length}</span>Pending Licenses</div>
            <div className="admcrisis-stat"><span>{jobs.length}</span>Published Jobs</div>
            <div className="admcrisis-stat"><span>{totalApplications}</span>Applications Received (Employment Activity)</div>
          </div>

          <div className="admcrisis-section">
            <h2>Quick Actions</h2>
            <p>
              Registration verification itself is handled by National Registry business
              officers (a separate role from Commerce ministry staff) — shown below for
              oversight. License decisions are shared with Commerce staff.
            </p>
            <div className="admcrisis-row-actions">
              <Link to="/admin/business-licenses"><button type="button">License Queue</button></Link>
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Pending Verification (Read-Only)</h2>
            {registrations.filter((r) => r.status === "pending").length === 0 ? (
              <p className="admcrisis-empty">No registrations pending verification.</p>
            ) : (
              <div className="admcrisis-list">
                {registrations.filter((r) => r.status === "pending").map((r) => (
                  <div className="admcrisis-row-inline" key={r.registrationNumber}>
                    <span>{r.businessName}</span>
                    <span>{r.registrationNumber}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Registrations by Status</h2>
            <div className="admcrisis-list">
              {Object.entries(registrationsByStatus).map(([status, count]) => (
                <div className="admcrisis-row-inline" key={status}>
                  <span>{BUSINESS_REGISTRY_STATUS_LABELS[status] || status}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Registrations by Province</h2>
            {registrationsByProvince.length === 0 ? (
              <p className="admcrisis-empty">No registrations yet.</p>
            ) : (
              <div className="admcrisis-list">
                {registrationsByProvince.map(([province, count]) => (
                  <div className="admcrisis-row-inline" key={province}>
                    <span>{province}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Registrations by Industry</h2>
            {registrationsByIndustry.length === 0 ? (
              <p className="admcrisis-empty">No registrations yet.</p>
            ) : (
              <div className="admcrisis-list">
                {registrationsByIndustry.map(([industry, count]) => (
                  <div className="admcrisis-row-inline" key={industry}>
                    <span>{industry}</span>
                    <span>{count}</span>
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

export default CommerceMinistryDashboard;
