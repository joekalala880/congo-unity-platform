import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  createInfrastructureRecord,
  listAllInfrastructureRecords,
  rejectInfrastructureRecord,
  updateInfrastructureRecord,
  verifyInfrastructureRecord,
} from "../services/infrastructureRecordsService";
import { logInfrastructureMinistryAction } from "../services/infrastructureAuditLogService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import {
  INFRASTRUCTURE_TYPES, INFRASTRUCTURE_STATUS_LABELS, VERIFICATION_STATUS_LABELS,
  infrastructureTypeLabel,
} from "../services/infrastructureV9Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  infrastructureType: "road", name: "", province: DRC_PROVINCES[0], territory: "", city: "",
  coordinates: "", sensitiveLocation: false, description: "", operationalStatus: "operational",
  constructionDate: "", responsibleAuthority: "", photos: [],
};

function AdminInfrastructureRegistry() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rejectNoteById, setRejectNoteById] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const authorized = isAdmin || ministryCode === "infrastructure";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setRecords(await listAllInfrastructureRecords());
    } catch (err) {
      console.error("Failed to load infrastructure records:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const handleFieldChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFields((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const submitCreate = async (e) => {
    e.preventDefault();
    if (!fields.name.trim()) {
      setError("Name is required.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const id = await createInfrastructureRecord(staff, fields);
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_record_created", targetType: "infrastructureRecord", targetId: id, details: fields.name });
      setFields(EMPTY_FIELDS);
      setShowForm(false);
      await loadAll();
    } catch (err) {
      console.error("Failed to create infrastructure record:", err);
      setError("Couldn't create this record. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const approve = async (record) => {
    setBusyId(record.id);
    try {
      await verifyInfrastructureRecord(record.id);
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: record.id, details: record.name });
      await loadAll();
    } catch (err) {
      console.error("Failed to verify record:", err);
      setError("Couldn't verify this record. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (record) => {
    const note = (rejectNoteById[record.id] || "").trim();
    setBusyId(record.id);
    try {
      await rejectInfrastructureRecord(record.id, note);
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_rejected", targetType: "infrastructureRecord", targetId: record.id, details: note });
      setRejectNoteById((prev) => ({ ...prev, [record.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject record:", err);
      setError("Couldn't reject this record. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const changeStatus = async (record, operationalStatus) => {
    setBusyId(record.id);
    try {
      await updateInfrastructureRecord(record.id, { ...record, operationalStatus });
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_status_changed", targetType: "infrastructureRecord", targetId: record.id, details: operationalStatus });
      await loadAll();
    } catch (err) {
      console.error("Failed to update status:", err);
      setError("Couldn't update this record's status. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = records.filter((r) => r.verificationStatus === "pending");

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Infrastructure ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Infrastructure Registry Administration</h1>
        <p>Add and verify infrastructure records, and update operational status.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <button type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Cancel" : "Add Infrastructure Record"}</button>
        {showForm && (
          <form className="register-form crisisform" onSubmit={submitCreate}>
            <label><span>Type</span>
              <select name="infrastructureType" value={fields.infrastructureType} onChange={handleFieldChange}>
                {INFRASTRUCTURE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label><span>Name</span><input name="name" value={fields.name} onChange={handleFieldChange} required /></label>
            <label><span>Province</span>
              <select name="province" value={fields.province} onChange={handleFieldChange}>
                {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label><span>Territory</span><input name="territory" value={fields.territory} onChange={handleFieldChange} /></label>
            <label><span>City</span><input name="city" value={fields.city} onChange={handleFieldChange} /></label>
            <label><span>Operational Status</span>
              <select name="operationalStatus" value={fields.operationalStatus} onChange={handleFieldChange}>
                {Object.entries(INFRASTRUCTURE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label><span>Construction Date</span><input name="constructionDate" value={fields.constructionDate} onChange={handleFieldChange} placeholder="e.g. 2019" /></label>
            <label><span>Responsible Authority</span><input name="responsibleAuthority" value={fields.responsibleAuthority} onChange={handleFieldChange} /></label>
            <label>
              <span>Sensitive Location (never publish exact coordinates)</span>
              <input type="checkbox" name="sensitiveLocation" checked={fields.sensitiveLocation} onChange={handleFieldChange} />
            </label>
            {!fields.sensitiveLocation && (
              <label><span>Coordinates (optional, free text)</span><input name="coordinates" value={fields.coordinates} onChange={handleFieldChange} placeholder="e.g. -4.325, 15.322" /></label>
            )}
            <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleFieldChange} /></label>
            <div className="crisisform-actions"><button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create Record"}</button></div>
          </form>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>Pending Verification ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="admcrisis-empty">No records awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pending.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.name}</strong>
                    <span>{infrastructureTypeLabel(r.infrastructureType)} · {[r.city, r.territory, r.province].filter(Boolean).join(", ")}</span>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectNoteById[r.id] || ""}
                  onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => approve(r)} disabled={busyId === r.id}>Verify</button>
                  <button type="button" className="admcrisis-reject" onClick={() => reject(r)} disabled={busyId === r.id}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>All Infrastructure Records ({records.length})</h2>
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="admcrisis-list">
            {records.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.name}</strong>
                    <span>{infrastructureTypeLabel(r.infrastructureType)} · {VERIFICATION_STATUS_LABELS[r.verificationStatus]} · {INFRASTRUCTURE_STATUS_LABELS[r.operationalStatus]}</span>
                  </div>
                  <select value={r.operationalStatus} onChange={(e) => changeStatus(r, e.target.value)} disabled={busyId === r.id}>
                    {Object.entries(INFRASTRUCTURE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminInfrastructureRegistry;
