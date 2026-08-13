import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db, auth } from "../firebase";
import {
  assignMinistryStaff,
  createMinistry,
  listAllMinistryAuditLogs,
  listMinistries,
  updateMinistry,
} from "../services/ministriesService";
import { MINISTRY_ROLE_LABELS, MINISTRY_SEED_LIST } from "../services/ministryTypes";
import { SERVICE_TYPES } from "../services/serviceApplicationTypes";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

const AUDIT_TYPE_LABELS = {
  ministry_created: "Ministry created",
  staff_assigned: "Staff assigned",
  staff_removed: "Staff removed",
  provincial_scope_assigned: "Provincial scope assigned",
  provincial_scope_removed: "Provincial scope removed",
};

const EMPTY_FORM = { code: "", name: "", description: "", serviceTypes: [] };

// Super Admin's Ministry Admin Dashboard — the National Digital Government
// Platform's "Super Admin can create ministries, assign ministry
// administrators, manage permissions, monitor statistics, audit activity"
// goal. isAdmin()-only both by route (ProtectedAdmin, same as
// AdminDashboard) and by firestore.rules on every write here.
function AdminMinistries() {
  const [ministries, setMinistries] = useState([]);
  const [profiles, setProfiles] = useState([]);
  const [applications, setApplications] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingCode, setEditingCode] = useState(null);
  const [saving, setSaving] = useState(false);

  const [assignTerm, setAssignTerm] = useState("");
  const [assignMatches, setAssignMatches] = useState([]);
  const [assignMinistryCode, setAssignMinistryCode] = useState("");
  const [assigning, setAssigning] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [ministryList, profilesSnap, appsSnap, logs] = await Promise.all([
        listMinistries(),
        getDocs(collection(db, "congoleseProfiles")),
        getDocs(collection(db, "serviceApplications")),
        listAllMinistryAuditLogs(),
      ]);
      setMinistries(ministryList);
      setProfiles(profilesSnap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setApplications(appsSnap.docs.map((d) => d.data()));
      setAuditLogs(logs);
    } catch (err) {
      console.error("Failed to load Ministry Administration:", err);
      setError("Couldn't load ministries. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, []);

  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const staffCount = (code) => profiles.filter((p) => p.ministryCode === code).length;
  const pendingCount = (ministry) =>
    applications.filter(
      (a) =>
        (ministry.serviceTypes || []).includes(a.serviceType) &&
        ["submitted", "under_review", "more_information_required"].includes(a.status)
    ).length;

  const startEdit = (m) => {
    setEditingCode(m.code);
    setForm({ code: m.code, name: m.name, description: m.description, serviceTypes: m.serviceTypes || [] });
  };

  const startCreateFromSeed = (seed) => {
    setEditingCode(null);
    setForm(seed);
  };

  const cancelForm = () => {
    setEditingCode(null);
    setForm(EMPTY_FORM);
  };

  const toggleServiceType = (value) => {
    setForm((f) => ({
      ...f,
      serviceTypes: f.serviceTypes.includes(value)
        ? f.serviceTypes.filter((t) => t !== value)
        : [...f.serviceTypes, value],
    }));
  };

  const submitForm = async (e) => {
    e.preventDefault();
    const adminUser = auth.currentUser;
    if (!adminUser) return;
    setSaving(true);
    setError("");
    try {
      if (editingCode) {
        await updateMinistry(editingCode, form);
        showSuccess(`${form.name} updated.`);
      } else {
        if (ministries.some((m) => m.code === form.code.trim().toLowerCase())) {
          throw new Error(`A ministry with code "${form.code.trim().toLowerCase()}" already exists.`);
        }
        await createMinistry(adminUser, form);
        showSuccess(`${form.name} created.`);
      }
      cancelForm();
      await load();
    } catch (err) {
      console.error("Failed to save ministry:", err);
      setError(err.message || "Couldn't save this ministry. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const searchForAssign = async (e) => {
    e.preventDefault();
    if (!assignTerm.trim()) return;
    setAssignMatches([]);
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = assignTerm.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 20);
      setAssignMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
      else setError("");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    }
  };

  const assignAdmin = async (profile) => {
    const adminUser = auth.currentUser;
    if (!adminUser || !assignMinistryCode) {
      setError("Choose a ministry before assigning an administrator.");
      return;
    }
    setAssigning(true);
    setError("");
    try {
      // The Super Admin path — uses the SAME assignMinistryStaff() function
      // the ministry_admin-facing MinistryDashboard.jsx calls, but succeeds
      // for a DIFFERENT reason server-side: isAdmin() passes through
      // congoleseProfiles' original unrestricted admin-update branch, not
      // the ministry_admin-scoped branch (which only lets a ministry_admin
      // touch their OWN ministry). This is how a Super Admin "jump-starts"
      // a brand-new ministry that has no administrator yet.
      await assignMinistryStaff(adminUser, profile, assignMinistryCode, "ministry_admin");
      showSuccess(`${profile.firstName || profile.email} assigned as Ministry Administrator.`);
      setAssignMatches([]);
      setAssignTerm("");
      await load();
    } catch (err) {
      console.error("Failed to assign ministry administrator:", err);
      setError("Couldn't assign this administrator. Please try again.");
    } finally {
      setAssigning(false);
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Ministry Administration</h1>
        <p>Create ministries, assign administrators, and monitor Ministry Portal activity.</p>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-card admapt-form-card">
        <h4>{editingCode ? `Edit ${form.name}` : "New Ministry"}</h4>

        {!editingCode && (
          <p className="admapp-row-meta" style={{ marginBottom: 10 }}>
            Quick-fill from the standard 7 ministries:{" "}
            {MINISTRY_SEED_LIST.filter((s) => !ministries.some((m) => m.code === s.code)).map((s) => (
              <button
                key={s.code}
                type="button"
                className="admapt-btn-secondary"
                style={{ marginRight: 6, marginBottom: 6 }}
                onClick={() => startCreateFromSeed(s)}
              >
                {s.name}
              </button>
            ))}
            {MINISTRY_SEED_LIST.every((s) => ministries.some((m) => m.code === s.code)) && "All 7 already created."}
          </p>
        )}

        <form className="admapt-form" onSubmit={submitForm}>
          <label className="admapt-field">
            <span>Code (lowercase, e.g. "interior")</span>
            <input
              type="text"
              value={form.code}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              disabled={!!editingCode}
              required
            />
          </label>
          <label className="admapt-field">
            <span>Name</span>
            <input type="text" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          </label>
          <label className="admapt-field">
            <span>Description</span>
            <textarea value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} rows={2} required />
          </label>
          <div className="admapt-field">
            <span>Services this ministry owns</span>
            {Object.entries(SERVICE_TYPES).map(([key, meta]) => (
              <label key={key} style={{ display: "flex", alignItems: "center", gap: 8, color: "#cfcfcf", fontSize: 14, marginTop: 4 }}>
                <input type="checkbox" style={{ width: "auto" }} checked={form.serviceTypes.includes(key)} onChange={() => toggleServiceType(key)} />
                {meta.label}
              </label>
            ))}
          </div>
          <div className="admapt-form-actions">
            <button type="submit" disabled={saving} className="admapt-btn-primary">
              {saving ? "Saving…" : editingCode ? "Save Changes" : "Create Ministry"}
            </button>
            {editingCode && <button type="button" className="admapt-btn-secondary" onClick={cancelForm}>Cancel</button>}
          </div>
        </form>
      </div>

      <h3 className="admapt-section-title">Ministries</h3>
      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : ministries.length === 0 ? (
        <p className="admapp-empty">No ministries created yet.</p>
      ) : (
        <div className="admapp-list" style={{ marginBottom: 32 }}>
          {ministries.map((m) => (
            <div className="admapp-row" key={m.code}>
              <div className="admapp-row-title">
                <strong>{m.name}</strong>
                <span className="admapp-badge admapp-badge-submitted">{staffCount(m.code)} staff</span>
                <span className="admapp-badge admapp-badge-review">{pendingCount(m)} pending</span>
              </div>
              <p className="admapp-row-meta">{m.description}</p>
              <p className="admapp-row-meta">
                Services: {(m.serviceTypes || []).length === 0 ? "none configured" : m.serviceTypes.map((t) => SERVICE_TYPES[t]?.label || t).join(", ")}
              </p>
              <div className="admapt-row-actions">
                <button type="button" className="admapt-btn-secondary" onClick={() => startEdit(m)}>Edit</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="admdet-card admapt-form-card">
        <h4>Assign a Ministry Administrator</h4>
        <p className="admapp-row-meta" style={{ marginBottom: 10 }}>
          Jump-starts a ministry that has no administrator yet — a ministry, once it has an administrator, can manage its own staff from the Ministry Portal.
        </p>
        <div className="admapt-field" style={{ marginBottom: 10 }}>
          <span>Ministry</span>
          <select value={assignMinistryCode} onChange={(e) => setAssignMinistryCode(e.target.value)}>
            <option value="">Choose a ministry…</option>
            {ministries.map((m) => (
              <option key={m.code} value={m.code}>{m.name}</option>
            ))}
          </select>
        </div>
        <form className="admapp-filters" onSubmit={searchForAssign}>
          <input
            type="text"
            placeholder="Search by name, email, Citizen ID, or member number…"
            value={assignTerm}
            onChange={(e) => setAssignTerm(e.target.value)}
            aria-label="Search citizens to assign"
          />
          <button type="submit" className="admapt-btn-primary">Search</button>
        </form>
        {assignMatches.length > 0 && (
          <div className="admapp-list" style={{ marginTop: 12 }}>
            {assignMatches.map((p) => (
              <div className="admapp-row" key={p.id}>
                <div className="admapp-row-title"><strong>{p.firstName} {p.lastName}</strong></div>
                <p className="admapp-row-meta">{p.citizenId || "No Citizen ID yet"} · {p.email}</p>
                {p.ministryCode && (
                  <p className="admapp-row-meta">Currently: {MINISTRY_ROLE_LABELS[p.ministryRole]} at {ministries.find((m) => m.code === p.ministryCode)?.name || p.ministryCode}</p>
                )}
                <div className="admapt-row-actions">
                  <button type="button" className="admapt-btn-secondary" disabled={assigning} onClick={() => assignAdmin(p)}>
                    Assign as Administrator
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <h3 className="admapt-section-title" style={{ marginTop: 32 }}>Ministry Activity</h3>
      {auditLogs.length === 0 ? (
        <p className="admapp-empty">No ministry activity yet.</p>
      ) : (
        <div className="admdet-card">
          {auditLogs.slice(0, 50).map((log) => (
            <p key={log.id} className="admdet-note-line">
              {formatDateTime(log.createdAt)} — [{log.ministryCode}] {AUDIT_TYPE_LABELS[log.type] || log.type}: {log.message}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

export default AdminMinistries;
