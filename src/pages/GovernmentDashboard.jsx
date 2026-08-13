import { useCallback, useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import useUserRole from "../hooks/useUserRole";
import { listApplicationsByServiceTypes } from "../services/serviceApplicationsService";
import { SERVICE_TYPES } from "../services/serviceApplicationTypes";
import { listApprovedBusinesses } from "../services/businessesService";
import { listPublishedJobs } from "../services/jobsService";
import { listAllSchools } from "../services/schoolsService";
import { listAllHospitals } from "../services/hospitalsService";
import { listAllFarmers } from "../services/farmersService";
import { listAllInfrastructureProjects } from "../services/infrastructureProjectsService";
import { listActiveLegalAidResources } from "../services/legalAidService";
import "./AdminCrisis.css";

const ALL_SERVICE_TYPES = Object.keys(SERVICE_TYPES);

// V10.0 Phase 10 (National Analytics) — this page previously fetched the
// ENTIRE congoleseProfiles collection on a route with no auth gate at all
// (Phase 0 audit finding): every visitor's browser, signed in or not,
// downloaded every citizen's profile fields just to render a province
// count. Fixed by gating the whole page behind isAdmin — matching every
// other cross-ministry aggregate page in this app (RegistryAdminDashboard,
// AdminUserReports, etc.) — and expanding it into the actual cross-domain
// aggregate the spec asks for, reusing each domain's own listAllX()/
// listApprovedX() function rather than new queries. Only aggregate counts
// are ever rendered — no individual names, emails, or other citizen PII.
function GovernmentDashboard() {
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [members, setMembers] = useState([]);
  const [issues, setIssues] = useState([]);
  const [applications, setApplications] = useState([]);
  const [businesses, setBusinesses] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [schools, setSchools] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [farmers, setFarmers] = useState([]);
  const [infrastructureProjects, setInfrastructureProjects] = useState([]);
  const [legalAidResources, setLegalAidResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [
        membersSnap, issuesSnap, applicationsData, businessesData, jobsData,
        schoolsData, hospitalsData, farmersData, projectsData, legalAidData,
      ] = await Promise.all([
        getDocs(collection(db, "congoleseProfiles")),
        getDocs(collection(db, "issues")),
        listApplicationsByServiceTypes(ALL_SERVICE_TYPES),
        listApprovedBusinesses(),
        listPublishedJobs(),
        listAllSchools(),
        listAllHospitals(),
        listAllFarmers(),
        listAllInfrastructureProjects(),
        listActiveLegalAidResources(),
      ]);
      setMembers(membersSnap.docs.map((d) => d.data()));
      setIssues(issuesSnap.docs.map((d) => d.data()));
      setApplications(applicationsData);
      setBusinesses(businessesData);
      setJobs(jobsData);
      setSchools(schoolsData);
      setHospitals(hospitalsData);
      setFarmers(farmersData);
      setInfrastructureProjects(projectsData);
      setLegalAidResources(legalAidData);
    } catch (err) {
      console.error("Failed to load National Analytics:", err);
      setError("We couldn't load national analytics right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (roleLoading) return;
      if (isAdmin) {
        await loadAll();
      } else {
        setLoading(false);
      }
    })();
  }, [roleLoading, isAdmin, loadAll]);

  const provinceCounts = members.reduce((acc, member) => {
    const province = member.province || "Unknown";
    acc[province] = (acc[province] || 0) + 1;
    return acc;
  }, {});

  const categoryCounts = issues.reduce((acc, issue) => {
    const category = issue.category || "Unknown";
    acc[category] = (acc[category] || 0) + 1;
    return acc;
  }, {});

  const applicationsByStatus = applications.reduce((acc, app) => {
    acc[app.status] = (acc[app.status] || 0) + 1;
    return acc;
  }, {});

  if (roleLoading) {
    return (
      <section className="register-section">
        <p>Checking permissions…</p>
      </section>
    );
  }

  if (!isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>National analytics are available to Congo Unity Platform administrators.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>National Analytics</h1>
        <p>Aggregate platform activity across citizen registration, government services, business, jobs, education, health, agriculture, justice, and infrastructure.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{members.length}</span>Registered Citizens</div>
            <div className="admcrisis-stat"><span>{applications.length}</span>Government Service Requests</div>
            <div className="admcrisis-stat"><span>{applicationsByStatus.approved || 0}</span>Approved Requests</div>
            <div className="admcrisis-stat"><span>{businesses.length}</span>Approved Businesses</div>
            <div className="admcrisis-stat"><span>{jobs.length}</span>Published Jobs</div>
            <div className="admcrisis-stat"><span>{schools.length}</span>Registered Schools</div>
            <div className="admcrisis-stat"><span>{hospitals.length}</span>Registered Hospitals</div>
            <div className="admcrisis-stat"><span>{farmers.length}</span>Registered Farmers</div>
            <div className="admcrisis-stat"><span>{infrastructureProjects.length}</span>Infrastructure Projects</div>
            <div className="admcrisis-stat"><span>{legalAidResources.length}</span>Legal Aid Resources</div>
          </div>

          <div className="admcrisis-section">
            <h2>Citizens by Province</h2>
            <div className="admcrisis-list">
              {Object.entries(provinceCounts).map(([province, count]) => (
                <div className="admcrisis-row-inline" key={province}>
                  <span>{province}</span>
                  <span>{count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="admcrisis-section">
            <h2>Civic Issues by Category</h2>
            {issues.length === 0 ? (
              <p className="admcrisis-empty">No reported issues.</p>
            ) : (
              <div className="admcrisis-list">
                {Object.entries(categoryCounts).map(([category, count]) => (
                  <div className="admcrisis-row-inline" key={category}>
                    <span>{category}</span>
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

export default GovernmentDashboard;
