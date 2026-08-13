import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  assignMinistryStaff,
  getMinistry,
  listMinistryStaff,
  listPendingRequestsForMinistry,
  removeMinistryStaff,
  setStaffProvinceScope,
} from "../services/ministriesService";
import { MINISTRY_ROLE_LABELS } from "../services/ministryTypes";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// The Ministry Portal's landing page — a ministry staffer always lands on
// THEIR OWN assigned ministry (no arbitrary ministryId route param to
// guard against). Deliberately READ-ONLY on the "Pending Requests" queue:
// reviewing/approving a serviceApplications document stays exclusively the
// Embassy Portal's job (see firestore.rules' comment on the ministry-scoped
// serviceApplications read branch) — no click-through into
// /admin/service-applications/:id here, since that route is gated to gov
// staff, not ministry staff, and granting it would blur who has final say
// on an application.
function MinistryDashboard() {
  const { ministryCode, ministryRole, isMinistryAdmin, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [ministry, setMinistry] = useState(null);
  const [pending, setPending] = useState([]);
  const [staff, setStaff] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [assigning, setAssigning] = useState(false);
  const [scopingId, setScopingId] = useState(null);

  const load = async (code) => {
    setLoading(true);
    setError("");
    try {
      const m = await getMinistry(code);
      setMinistry(m);
      const [pendingList, staffList] = await Promise.all([
        listPendingRequestsForMinistry(m?.serviceTypes || []),
        listMinistryStaff(code),
      ]);
      setPending(pendingList);
      setStaff(staffList);
    } catch (err) {
      console.error("Failed to load ministry dashboard:", err);
      setError("Couldn't load this ministry's data. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ministryLoading) return;
    (async () => {
      if (ministryCode) await load(ministryCode);
      else setLoading(false);
    })();
  }, [ministryLoading, ministryCode]);

  const searchCitizens = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;
    setSearching(true);
    setMatches([]);
    setError("");
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = term.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 20);
      setMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const assign = async (profile, role) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !ministryCode) return;
    setAssigning(true);
    setError("");
    try {
      await assignMinistryStaff(staffUser, profile, ministryCode, role);
      setMatches([]);
      setTerm("");
      await load(ministryCode);
    } catch (err) {
      console.error("Failed to assign ministry staff:", err);
      setError("Couldn't assign this person. Please try again.");
    } finally {
      setAssigning(false);
    }
  };

  const remove = async (profile) => {
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    if (!window.confirm(`Remove ${profile.firstName || profile.email} from this ministry's staff?`)) return;
    try {
      await removeMinistryStaff(staffUser, profile);
      await load(ministryCode);
    } catch (err) {
      console.error("Failed to remove ministry staff:", err);
      setError("Couldn't remove this person. Please try again.");
    }
  };

  // V9.0 Phase 23 — province is either a DRC_PROVINCES value ("scope this
  // staffer to one province") or "" ("restore national scope"). Firestore
  // rules independently enforce that a ministry_admin can never touch
  // their OWN provinceScope this way; this client-side guard just gives
  // an immediate, clear reason instead of a raw permission-denied error.
  const setScope = async (profile, province) => {
    const staffUser = auth.currentUser;
    if (!staffUser || !ministryCode) return;
    if (profile.id === staffUser.uid) {
      setError("You cannot change your own provincial scope. Ask another Ministry Administrator or Super Admin.");
      return;
    }
    setScopingId(profile.id);
    setError("");
    try {
      await setStaffProvinceScope(staffUser, profile, ministryCode, province || null);
      await load(ministryCode);
    } catch (err) {
      console.error("Failed to update provincial scope:", err);
      setError("Couldn't update this person's provincial scope. Please try again.");
    } finally {
      setScopingId(null);
    }
  };

  if (!ministryLoading && !ministryCode && !isAdmin) {
    return (
      <div className="admapp-page">
        <div className="admapp-header">
          <h1>Ministry Portal</h1>
          <p>You aren't currently assigned to a ministry. Contact a Ministry Administrator or Super Admin.</p>
        </div>
      </div>
    );
  }

  if (!ministryLoading && !ministryCode && isAdmin) {
    return (
      <div className="admapp-page">
        <div className="admapp-header">
          <h1>Ministry Portal</h1>
          <p>You're a Super Admin with no ministry assignment of your own. Visit Ministry Administration to manage ministries.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>{ministry?.name || "Ministry Portal"}</h1>
        <p>{ministry?.description}</p>
        {ministryRole && <p className="admapp-row-meta">Signed in as {MINISTRY_ROLE_LABELS[ministryRole]}</p>}
        <Link to="/ministry/procurement"><button type="button">Procurement Opportunities</button></Link>
        {ministryCode === "justice" && (
          <Link to="/admin/justice/dashboard"><button type="button">Justice Ministry Dashboard</button></Link>
        )}
        {ministryCode === "agriculture" && (
          <Link to="/admin/agriculture/dashboard"><button type="button">Agriculture Ministry Dashboard</button></Link>
        )}
        {ministryCode === "environment" && (
          <Link to="/admin/environment/dashboard"><button type="button">Environment Ministry Dashboard</button></Link>
        )}
        {ministryCode === "infrastructure" && (
          <Link to="/admin/infrastructure/dashboard"><button type="button">Infrastructure Ministry Dashboard</button></Link>
        )}
        {ministryCode === "transport" && (
          <Link to="/admin/transport/dashboard"><button type="button">Transport Ministry Dashboard</button></Link>
        )}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-card" style={{ marginBottom: 24 }}>
        <h4>Pending Requests</h4>
        {loading ? (
          <p className="admapp-empty">Loading…</p>
        ) : !ministry?.serviceTypes || ministry.serviceTypes.length === 0 ? (
          <p className="admdet-empty">No services are configured for this ministry yet.</p>
        ) : pending.length === 0 ? (
          <p className="admdet-empty">No pending requests.</p>
        ) : (
          <div className="admapp-list">
            {pending.map((app) => (
              <div className="admapp-row" key={app.id}>
                <div className="admapp-row-title">
                  <strong>{app.applicantFullName}</strong>
                  <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(app.status)}`}>
                    {STATUS_LABELS[app.status] || app.status}
                  </span>
                </div>
                <p className="admapp-row-meta">
                  {SERVICE_TYPES[app.serviceType]?.label || app.serviceType} · Submitted {formatDate(app.submittedAt)}
                </p>
              </div>
            ))}
          </div>
        )}
        <p className="admdet-note-line" style={{ marginTop: 12 }}>
          Read-only — review and processing is handled by Embassy &amp; Government Portal staff.
        </p>
      </div>

      <div className="admdet-card" style={{ marginBottom: 24 }}>
        <h4>Citizen Search</h4>
        <form className="admapp-filters" onSubmit={searchCitizens}>
          <input
            type="text"
            placeholder="Search by name, email, Citizen ID, or member number…"
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            aria-label="Search citizens"
          />
          <button type="submit" disabled={searching} className="admapt-btn-primary">
            {searching ? "Searching…" : "Search"}
          </button>
        </form>

        {matches.length > 0 && (
          <div className="admapp-list" style={{ marginTop: 12 }}>
            {matches.map((p) => (
              <div className="admapp-row" key={p.id}>
                <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                <p className="admapp-row-meta">{p.citizenId || "No Citizen ID yet"} · {p.email} · {p.province || "—"}</p>
                {isMinistryAdmin && (
                  <div className="admapt-row-actions">
                    <button type="button" className="admapt-btn-secondary" disabled={assigning} onClick={() => assign(p, "ministry_staff")}>
                      Add as Staff
                    </button>
                    <button type="button" className="admapt-btn-secondary" disabled={assigning} onClick={() => assign(p, "ministry_admin")}>
                      Add as Administrator
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admdet-card">
        <h4>Staff ({staff.length})</h4>
        {loading ? (
          <p className="admapp-empty">Loading…</p>
        ) : staff.length === 0 ? (
          <p className="admdet-empty">No staff assigned yet.</p>
        ) : (
          <div className="admapp-list">
            {staff.map((p) => (
              <div className="admapp-row" key={p.id}>
                <div className="admapp-row-title">
                  <strong>{p.firstName} {p.lastName}</strong>
                  <span className="admapp-badge admapp-badge-submitted">{MINISTRY_ROLE_LABELS[p.ministryRole] || p.ministryRole}</span>
                  <span className="admapp-badge admapp-badge-review">{p.provinceScope || "National"}</span>
                </div>
                <p className="admapp-row-meta">{p.email}</p>
                {isMinistryAdmin && (
                  <div className="admapt-row-actions">
                    {p.id === auth.currentUser?.uid ? (
                      <p className="admdet-note-line">Ask another Administrator or Super Admin to change your own scope.</p>
                    ) : (
                      <label className="admapt-field" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <span>Provincial scope</span>
                        <select
                          value={p.provinceScope || ""}
                          disabled={scopingId === p.id}
                          onChange={(e) => setScope(p, e.target.value)}
                        >
                          <option value="">National (no restriction)</option>
                          {DRC_PROVINCES.map((prov) => <option key={prov} value={prov}>{prov}</option>)}
                        </select>
                      </label>
                    )}
                    <button type="button" className="admapt-btn-danger" onClick={() => remove(p)}>Remove</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default MinistryDashboard;
