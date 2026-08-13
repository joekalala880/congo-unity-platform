import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  addProjectPublicUpdate,
  createInfrastructureProject,
  listAllInfrastructureProjects,
  updateInfrastructureProject,
} from "../services/infrastructureProjectsService";
import { logInfrastructureMinistryAction } from "../services/infrastructureAuditLogService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { INFRASTRUCTURE_TYPES, PROJECT_STAGE_LABELS } from "../services/infrastructureV9Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  name: "", description: "", province: DRC_PROVINCES[0], territory: "", infrastructureType: "road",
  responsibleAuthority: "", contractorName: "", startDate: "", expectedCompletionDate: "",
  actualCompletionDate: "", stage: "proposed", budgetAmount: "", budgetAuthorized: false,
  progressPercentage: 0, photos: [], publicUpdates: [], isPrototype: true, published: false,
};

function AdminInfrastructureProjects() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [updateDraftById, setUpdateDraftById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const authorized = isAdmin || ministryCode === "infrastructure";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setProjects(await listAllInfrastructureProjects());
    } catch (err) {
      console.error("Failed to load infrastructure projects:", err);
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
      setError("Project name is required.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    try {
      const id = await createInfrastructureProject(staff, {
        ...fields, progressPercentage: Number(fields.progressPercentage) || 0,
      });
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_project_created", targetType: "infrastructureProject", targetId: id, details: fields.name });
      setFields(EMPTY_FIELDS);
      setShowForm(false);
      await loadAll();
    } catch (err) {
      console.error("Failed to create project:", err);
      setError("Couldn't create this project. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const changeStage = async (project, stage) => {
    setBusyId(project.id);
    try {
      await updateInfrastructureProject(project.id, { ...project, stage });
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_project_stage_changed", targetType: "infrastructureProject", targetId: project.id, details: stage });
      await loadAll();
    } catch (err) {
      console.error("Failed to update project stage:", err);
      setError("Couldn't update this project's stage. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const togglePublished = async (project) => {
    setBusyId(project.id);
    try {
      await updateInfrastructureProject(project.id, { ...project, published: !project.published });
      await logInfrastructureMinistryAction(staff, { action: project.published ? "infrastructure_project_unpublished" : "infrastructure_project_published", targetType: "infrastructureProject", targetId: project.id, details: project.name });
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle published status:", err);
      setError("Couldn't update this project. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const postUpdate = async (project) => {
    const message = (updateDraftById[project.id] || "").trim();
    if (!message) return;
    setBusyId(project.id);
    try {
      await addProjectPublicUpdate(project.id, project.publicUpdates, message);
      await logInfrastructureMinistryAction(staff, { action: "infrastructure_project_update_posted", targetType: "infrastructureProject", targetId: project.id, details: message });
      setUpdateDraftById((prev) => ({ ...prev, [project.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to post update:", err);
      setError("Couldn't post this update. Please try again.");
    } finally {
      setBusyId(null);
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
          <p>This page is for Infrastructure ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Infrastructure Project Administration</h1>
        <p>Track and publish infrastructure project status. Do not fabricate official projects, contractors, budgets, or completion dates — mark prototype/demo records as such.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <button type="button" onClick={() => setShowForm((v) => !v)}>{showForm ? "Cancel" : "Add Project"}</button>
        {showForm && (
          <form className="register-form crisisform" onSubmit={submitCreate}>
            <label><span>Project Name</span><input name="name" value={fields.name} onChange={handleFieldChange} required /></label>
            <label><span>Type</span>
              <select name="infrastructureType" value={fields.infrastructureType} onChange={handleFieldChange}>
                {INFRASTRUCTURE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </label>
            <label><span>Province</span>
              <select name="province" value={fields.province} onChange={handleFieldChange}>
                {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label><span>Territory</span><input name="territory" value={fields.territory} onChange={handleFieldChange} /></label>
            <label><span>Stage</span>
              <select name="stage" value={fields.stage} onChange={handleFieldChange}>
                {Object.entries(PROJECT_STAGE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label><span>Responsible Authority</span><input name="responsibleAuthority" value={fields.responsibleAuthority} onChange={handleFieldChange} /></label>
            <label><span>Contractor (public only if authorized)</span><input name="contractorName" value={fields.contractorName} onChange={handleFieldChange} /></label>
            <label><span>Start Date</span><input type="date" name="startDate" value={fields.startDate} onChange={handleFieldChange} /></label>
            <label><span>Expected Completion</span><input type="date" name="expectedCompletionDate" value={fields.expectedCompletionDate} onChange={handleFieldChange} /></label>
            <label><span>Progress %</span><input type="number" min="0" max="100" name="progressPercentage" value={fields.progressPercentage} onChange={handleFieldChange} /></label>
            <label>
              <span>Budget Authorized/Verified for Public Display</span>
              <input type="checkbox" name="budgetAuthorized" checked={fields.budgetAuthorized} onChange={handleFieldChange} />
            </label>
            {fields.budgetAuthorized && (
              <label><span>Budget Amount</span><input name="budgetAmount" value={fields.budgetAmount} onChange={handleFieldChange} /></label>
            )}
            <label>
              <span>This is a Prototype/Demo Record</span>
              <input type="checkbox" name="isPrototype" checked={fields.isPrototype} onChange={handleFieldChange} />
            </label>
            <label>
              <span>Published (visible to citizens)</span>
              <input type="checkbox" name="published" checked={fields.published} onChange={handleFieldChange} />
            </label>
            <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleFieldChange} /></label>
            <div className="crisisform-actions"><button type="submit" disabled={isSubmitting}>{isSubmitting ? "Creating…" : "Create Project"}</button></div>
          </form>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>All Projects ({projects.length})</h2>
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="admcrisis-list">
            {projects.map((p) => (
              <div className="admcrisis-row" key={p.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{p.name}</strong>
                    <span>{p.province} · {PROJECT_STAGE_LABELS[p.stage]} · {p.progressPercentage}% · {p.published ? "Published" : "Not Published"}</span>
                  </div>
                  <div className="admcrisis-row-actions">
                    <select value={p.stage} onChange={(e) => changeStage(p, e.target.value)} disabled={busyId === p.id}>
                      {Object.entries(PROJECT_STAGE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                    <button type="button" onClick={() => togglePublished(p)} disabled={busyId === p.id}>
                      {p.published ? "Unpublish" : "Publish"}
                    </button>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Post a public update…"
                  value={updateDraftById[p.id] || ""}
                  onChange={(e) => setUpdateDraftById((prev) => ({ ...prev, [p.id]: e.target.value }))}
                />
                <button type="button" onClick={() => postUpdate(p)} disabled={busyId === p.id}>Post Update</button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminInfrastructureProjects;
