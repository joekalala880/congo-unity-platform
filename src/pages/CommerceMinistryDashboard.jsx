import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listRegistrations } from "../services/businessRegistryService";
import { listApprovedBusinesses } from "../services/businessesService";
import { listPublishedJobs } from "../services/jobsService";
import { listAllLicenses } from "../services/businessLicensesService";
import { listAllStartups } from "../services/startupsService";
import { listAllPrograms } from "../services/startupProgramsService";
import { listAllOpportunities } from "../services/startupOpportunitiesService";
import { listAllMentorshipRequests } from "../services/startupMentorshipService";
import { BUSINESS_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
import { stageLabel } from "../services/startupTypes";
import "./AdminCrisis.css";

function CommerceMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [registrations, setRegistrations] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [startups, setStartups] = useState([]);
  const [startupPrograms, setStartupPrograms] = useState([]);
  const [startupOpportunities, setStartupOpportunities] = useState([]);
  const [mentorshipRequests, setMentorshipRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        registrationsData, businessesData, jobsData, licensesData,
        startupsData, programsData, opportunitiesData, mentorshipData,
      ] = await Promise.all([
        listRegistrations(),
        listApprovedBusinesses(),
        listPublishedJobs(),
        listAllLicenses(),
        listAllStartups(),
        listAllPrograms(),
        listAllOpportunities(),
        listAllMentorshipRequests(),
      ]);
      setRegistrations(registrationsData);
      setBusinesses(businessesData);
      setJobs(jobsData);
      setLicenses(licensesData);
      setStartups(startupsData);
      setStartupPrograms(programsData);
      setStartupOpportunities(opportunitiesData);
      setMentorshipRequests(mentorshipData);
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

  // Startup Hub (Phase 5) — same breakdown shape as the registrations
  // stats above.
  const startupsByStatus = useMemo(() => {
    const counts = {};
    startups.forEach((s) => { counts[s.status] = (counts[s.status] || 0) + 1; });
    return counts;
  }, [startups]);

  const startupsByIndustry = useMemo(() => {
    const counts = {};
    startups.filter((s) => s.status === "approved").forEach((s) => {
      const key = s.industry || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [startups]);

  const startupsByProvince = useMemo(() => {
    const counts = {};
    startups.filter((s) => s.status === "approved").forEach((s) => {
      const key = s.province || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [startups]);

  const startupsByStage = useMemo(() => {
    const counts = {};
    startups.filter((s) => s.status === "approved").forEach((s) => {
      const key = s.stage || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [startups]);

  const mentorshipByStatus = useMemo(() => {
    const counts = {};
    mentorshipRequests.forEach((r) => { counts[r.status] = (counts[r.status] || 0) + 1; });
    return counts;
  }, [mentorshipRequests]);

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

          <div className="admcrisis-section">
            <h2>Startup Hub</h2>
            <div className="admcrisis-stats">
              <div className="admcrisis-stat"><span>{startupsByStatus.pending_approval || 0}</span>Pending Verification</div>
              <div className="admcrisis-stat"><span>{startupsByStatus.approved || 0}</span>Verified Startups</div>
              <div className="admcrisis-stat"><span>{startupsByStatus.suspended || 0}</span>Suspended</div>
              <div className="admcrisis-stat"><span>{startupPrograms.filter((p) => p.status === "active").length}</span>Active Incubators/Accelerators</div>
              <div className="admcrisis-stat"><span>{startupOpportunities.filter((o) => o.status === "active").length}</span>Active Grants/Competitions</div>
              <div className="admcrisis-stat"><span>{mentorshipByStatus.pending || 0}</span>Pending Mentorship Requests</div>
              <div className="admcrisis-stat"><span>{mentorshipByStatus.accepted || 0}</span>Accepted Mentorships</div>
            </div>
            <div className="admcrisis-row-actions">
              <Link to="/admin/startup-hub"><button type="button">Startup Verification Queue</button></Link>
            </div>

            <h3>Verified Startups by Industry</h3>
            {startupsByIndustry.length === 0 ? (
              <p className="admcrisis-empty">No verified startups yet.</p>
            ) : (
              <div className="admcrisis-list">
                {startupsByIndustry.map(([industry, count]) => (
                  <div className="admcrisis-row-inline" key={industry}>
                    <span>{industry}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}

            <h3>Verified Startups by Province</h3>
            {startupsByProvince.length === 0 ? (
              <p className="admcrisis-empty">No verified startups yet.</p>
            ) : (
              <div className="admcrisis-list">
                {startupsByProvince.map(([province, count]) => (
                  <div className="admcrisis-row-inline" key={province}>
                    <span>{province}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}

            <h3>Verified Startups by Stage</h3>
            {startupsByStage.length === 0 ? (
              <p className="admcrisis-empty">No verified startups yet.</p>
            ) : (
              <div className="admcrisis-list">
                {startupsByStage.map(([stage, count]) => (
                  <div className="admcrisis-row-inline" key={stage}>
                    <span>{stageLabel(stage)}</span>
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
