import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listAllStartups } from "../services/startupsService";
import { logStartupAdminAction } from "../services/startupAuditLogService";
import { createNotification } from "../services/notificationService";
import {
  createProgram,
  listAllPrograms,
  setProgramActive,
} from "../services/startupProgramsService";
import {
  createOpportunity,
  listAllOpportunities,
  setOpportunityActive,
} from "../services/startupOpportunitiesService";
import {
  PROGRAM_TYPES,
  OPPORTUNITY_TYPES,
  STARTUP_STATUS_LABELS,
  startupStatusBadgeSuffix,
  programTypeLabel,
  opportunityTypeLabel,
} from "../services/startupTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_PROGRAM = { programType: PROGRAM_TYPES[0].value, name: "", description: "", organization: "", province: "", website: "", applicationUrl: "" };
const EMPTY_OPPORTUNITY = { opportunityType: OPPORTUNITY_TYPES[0].value, name: "", description: "", organization: "", province: "", deadline: "", applicationUrl: "" };

// Startup verification is reviewable by Commerce ministry staff or admin
// (same combined-role guard shape as AdminBusinessLicenses.jsx) — but
// Incubators/Grants reference-data CRUD stays admin-only underneath (see
// firestore.rules), so those forms are hidden from Commerce-only staff
// rather than shown and then silently permission-denied.
function AdminStartupHub() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [startups, setStartups] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [programFields, setProgramFields] = useState(EMPTY_PROGRAM);
  const [opportunityFields, setOpportunityFields] = useState(EMPTY_OPPORTUNITY);

  const authorized = isAdmin || ministryCode === "commerce";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [startupsData, programsData, opportunitiesData] = await Promise.all([
        listAllStartups(),
        listAllPrograms(),
        listAllOpportunities(),
      ]);
      setStartups(startupsData);
      setPrograms(programsData);
      setOpportunities(opportunitiesData);
    } catch (err) {
      console.error("Failed to load Startup Hub admin data:", err);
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

  const pendingStartups = startups.filter((s) => s.status === "pending_approval");
  const decidedStartups = startups.filter((s) => s.status !== "pending_approval" && s.status !== "draft");

  const notifyOwner = async (startup, message) => {
    try {
      await createNotification({
        to: startup.ownerEmail,
        from: staff.displayName || staff.email,
        fromUserId: staff.uid,
        type: "Startup Verification Update",
        message,
        relatedRoute: "/my-startups",
      });
    } catch (err) {
      console.error("Failed to notify startup owner:", err);
    }
  };

  const changeStatus = async (startup, status, { reason, action } = {}) => {
    setBusyId(startup.id);
    try {
      await updateDoc(doc(db, "startups", startup.id), {
        status,
        adminMessage: reason || "",
        updatedAt: serverTimestamp(),
      });
      await logStartupAdminAction(staff, {
        action,
        targetType: "startup",
        targetId: startup.id,
        details: reason || "",
      });
      await notifyOwner(startup, `${startup.name} is now ${STARTUP_STATUS_LABELS[status] || status}${reason ? `: ${reason}` : "."}`);
      await loadAll();
    } catch (err) {
      console.error(`Failed to set startup status to ${status}:`, err);
      setError("Couldn't update this startup. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const approveStartup = (startup) => changeStatus(startup, "approved", { action: "startup_verified" });

  const rejectStartup = (startup) => {
    const reason = window.prompt("Reason for rejecting this startup? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    changeStatus(startup, "rejected", { reason: reason.trim(), action: "startup_rejected" });
  };

  const suspendStartup = (startup) => {
    const reason = window.prompt("Reason for suspending this startup? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A suspension reason is required.");
      return;
    }
    changeStatus(startup, "suspended", { reason: reason.trim(), action: "startup_suspended" });
  };

  const reinstateStartup = (startup) => changeStatus(startup, "approved", { action: "startup_reinstated" });

  const toggleFeatured = async (startup) => {
    setBusyId(startup.id);
    try {
      await updateDoc(doc(db, "startups", startup.id), { featured: !startup.featured, updatedAt: serverTimestamp() });
      await logStartupAdminAction(staff, {
        action: startup.featured ? "startup_unfeatured" : "startup_featured",
        targetType: "startup",
        targetId: startup.id,
      });
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle featured:", err);
      setError("Couldn't update this startup. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const submitProgram = async (e) => {
    e.preventDefault();
    if (!programFields.name.trim()) {
      setError("Program name is required.");
      return;
    }
    try {
      await createProgram(staff, programFields);
      setProgramFields(EMPTY_PROGRAM);
      await loadAll();
    } catch (err) {
      console.error("Failed to create program:", err);
      setError("Couldn't save this program. Please try again.");
    }
  };

  const toggleProgram = async (program) => {
    try {
      await setProgramActive(program.id, program.status !== "active");
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle program:", err);
      setError("Couldn't update this program. Please try again.");
    }
  };

  const submitOpportunity = async (e) => {
    e.preventDefault();
    if (!opportunityFields.name.trim()) {
      setError("Opportunity name is required.");
      return;
    }
    try {
      await createOpportunity(staff, opportunityFields);
      setOpportunityFields(EMPTY_OPPORTUNITY);
      await loadAll();
    } catch (err) {
      console.error("Failed to create opportunity:", err);
      setError("Couldn't save this opportunity. Please try again.");
    }
  };

  const toggleOpportunity = async (opportunity) => {
    try {
      await setOpportunityActive(opportunity.id, opportunity.status !== "active");
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle opportunity:", err);
      setError("Couldn't update this opportunity. Please try again.");
    }
  };

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Commerce ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Startup Hub Administration</h1>
        <p>Review startup verification requests, and manage incubators/accelerators and grants/competitions.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Verification</h2>
            {pendingStartups.length === 0 ? (
              <p className="admcrisis-empty">No pending startup listings.</p>
            ) : (
              <div className="admcrisis-list">
                {pendingStartups.map((startup) => (
                  <div className="admcrisis-row" key={startup.id}>
                    <div className="admcrisis-row-title">
                      <strong>{startup.name}</strong>
                      <span>{startup.industry} · {startup.city}, {startup.province}</span>
                    </div>
                    <p>{startup.tagline}</p>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === startup.id} onClick={() => approveStartup(startup)}>Verify</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === startup.id} onClick={() => rejectStartup(startup)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Verified / Rejected / Suspended / Closed</h2>
            {decidedStartups.length === 0 ? (
              <p className="admcrisis-empty">No decided startups yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decidedStartups.map((startup) => (
                  <div className="admcrisis-row" key={startup.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{startup.name}</strong>
                        <span>{startup.industry}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${startupStatusBadgeSuffix(startup.status)}`}>
                        {STARTUP_STATUS_LABELS[startup.status] || startup.status}
                      </span>
                    </div>
                    <div className="admcrisis-row-actions">
                      {startup.status === "approved" && (
                        <>
                          <button type="button" disabled={busyId === startup.id} onClick={() => toggleFeatured(startup)}>
                            {startup.featured ? "Unfeature" : "Feature"}
                          </button>
                          <button type="button" className="admcrisis-reject" disabled={busyId === startup.id} onClick={() => suspendStartup(startup)}>Suspend</button>
                        </>
                      )}
                      {startup.status === "suspended" && (
                        <button type="button" disabled={busyId === startup.id} onClick={() => reinstateStartup(startup)}>Reinstate</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {isAdmin && (
            <>
              <div className="admcrisis-section">
                <h2>Incubators &amp; Accelerators</h2>
                <form className="register-form crisisform" onSubmit={submitProgram}>
                  <label><span>Type</span>
                    <select value={programFields.programType} onChange={(e) => setProgramFields((p) => ({ ...p, programType: e.target.value }))}>
                      {PROGRAM_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </label>
                  <label><span>Name</span><input value={programFields.name} onChange={(e) => setProgramFields((p) => ({ ...p, name: e.target.value }))} /></label>
                  <label className="crisisform-full"><span>Description</span><textarea value={programFields.description} onChange={(e) => setProgramFields((p) => ({ ...p, description: e.target.value }))} /></label>
                  <label><span>Organization</span><input value={programFields.organization} onChange={(e) => setProgramFields((p) => ({ ...p, organization: e.target.value }))} /></label>
                  <label><span>Province</span><input value={programFields.province} onChange={(e) => setProgramFields((p) => ({ ...p, province: e.target.value }))} /></label>
                  <label><span>Website</span><input value={programFields.website} onChange={(e) => setProgramFields((p) => ({ ...p, website: e.target.value }))} /></label>
                  <label><span>Application URL</span><input value={programFields.applicationUrl} onChange={(e) => setProgramFields((p) => ({ ...p, applicationUrl: e.target.value }))} /></label>
                  <div className="crisisform-actions"><button type="submit">Add Program</button></div>
                </form>
                {programs.length === 0 ? (
                  <p className="admcrisis-empty">No programs yet.</p>
                ) : (
                  <div className="admcrisis-list">
                    {programs.map((program) => (
                      <div className="admcrisis-row-inline" key={program.id}>
                        <span>{programTypeLabel(program.programType)} — {program.name}</span>
                        <button type="button" onClick={() => toggleProgram(program)}>
                          {program.status === "active" ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="admcrisis-section">
                <h2>Grants &amp; Competitions</h2>
                <form className="register-form crisisform" onSubmit={submitOpportunity}>
                  <label><span>Type</span>
                    <select value={opportunityFields.opportunityType} onChange={(e) => setOpportunityFields((p) => ({ ...p, opportunityType: e.target.value }))}>
                      {OPPORTUNITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                  </label>
                  <label><span>Name</span><input value={opportunityFields.name} onChange={(e) => setOpportunityFields((p) => ({ ...p, name: e.target.value }))} /></label>
                  <label className="crisisform-full"><span>Description</span><textarea value={opportunityFields.description} onChange={(e) => setOpportunityFields((p) => ({ ...p, description: e.target.value }))} /></label>
                  <label><span>Organization</span><input value={opportunityFields.organization} onChange={(e) => setOpportunityFields((p) => ({ ...p, organization: e.target.value }))} /></label>
                  <label><span>Deadline</span><input type="date" value={opportunityFields.deadline} onChange={(e) => setOpportunityFields((p) => ({ ...p, deadline: e.target.value }))} /></label>
                  <label><span>Province</span><input value={opportunityFields.province} onChange={(e) => setOpportunityFields((p) => ({ ...p, province: e.target.value }))} /></label>
                  <label><span>Application URL</span><input value={opportunityFields.applicationUrl} onChange={(e) => setOpportunityFields((p) => ({ ...p, applicationUrl: e.target.value }))} /></label>
                  <div className="crisisform-actions"><button type="submit">Add Opportunity</button></div>
                </form>
                {opportunities.length === 0 ? (
                  <p className="admcrisis-empty">No opportunities yet.</p>
                ) : (
                  <div className="admcrisis-list">
                    {opportunities.map((opportunity) => (
                      <div className="admcrisis-row-inline" key={opportunity.id}>
                        <span>{opportunityTypeLabel(opportunity.opportunityType)} — {opportunity.name}</span>
                        <button type="button" onClick={() => toggleOpportunity(opportunity)}>
                          {opportunity.status === "active" ? "Deactivate" : "Activate"}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

export default AdminStartupHub;
