import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  WATER_FACILITY_TYPES,
  WATER_OPERATIONAL_STATUS_LABELS,
  createWaterResource,
  deleteWaterResource,
  listAllWaterResources,
  updateWaterResource,
  waterFacilityTypeLabel,
} from "../services/waterResourcesService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  facilityType: WATER_FACILITY_TYPES[0].value, name: "", province: "", territory: "",
  coordinates: "", organization: "", phone: "", email: "", operationalStatus: "operational",
};

function AdminWaterResources() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  const authorized = isAdmin || ministryCode === "environment";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setResources(await listAllWaterResources());
    } catch (err) {
      console.error("Failed to load water resources:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim()) {
      setError("Name is required.");
      return;
    }
    try {
      if (editingId) {
        await updateWaterResource(editingId, fields);
      } else {
        await createWaterResource(staff, fields);
      }
      setFields(EMPTY_FIELDS);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      console.error("Failed to save water resource:", err);
      setError("Couldn't save this resource. Please try again.");
    }
  };

  const startEdit = (resource) => {
    setEditingId(resource.id);
    setFields({
      facilityType: resource.facilityType, name: resource.name, province: resource.province || "",
      territory: resource.territory || "", coordinates: resource.coordinates || "",
      organization: resource.organization || "", phone: resource.phone || "", email: resource.email || "",
      operationalStatus: resource.operationalStatus || "operational",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const remove = async (resource) => {
    if (!window.confirm(`Delete "${resource.name}"? This cannot be undone.`)) return;
    try {
      await deleteWaterResource(resource.id);
      await loadAll();
    } catch (err) {
      console.error("Failed to delete resource:", err);
      setError("Couldn't delete this resource. Please try again.");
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
          <p>This page is for Environment ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Water Resources Administration</h1>
        <p>Manage wells, water points, irrigation and treatment facilities, and reservoirs.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>{editingId ? "Edit Facility" : "Add Facility"}</h2>
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Type</span>
            <select value={fields.facilityType} onChange={(e) => setFields((f) => ({ ...f, facilityType: e.target.value }))}>
              {WATER_FACILITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input value={fields.name} onChange={(e) => setFields((f) => ({ ...f, name: e.target.value }))} /></label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>Territory</span><input value={fields.territory} onChange={(e) => setFields((f) => ({ ...f, territory: e.target.value }))} /></label>
          <label><span>Coordinates (optional)</span><input value={fields.coordinates} onChange={(e) => setFields((f) => ({ ...f, coordinates: e.target.value }))} placeholder="e.g. -4.325, 15.322" /></label>
          <label><span>Organization</span><input value={fields.organization} onChange={(e) => setFields((f) => ({ ...f, organization: e.target.value }))} /></label>
          <label><span>Phone</span><input value={fields.phone} onChange={(e) => setFields((f) => ({ ...f, phone: e.target.value }))} /></label>
          <label><span>Email</span><input value={fields.email} onChange={(e) => setFields((f) => ({ ...f, email: e.target.value }))} /></label>
          <label><span>Operational Status</span>
            <select value={fields.operationalStatus} onChange={(e) => setFields((f) => ({ ...f, operationalStatus: e.target.value }))}>
              {Object.entries(WATER_OPERATIONAL_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <div className="crisisform-actions">
            <button type="submit">{editingId ? "Save Changes" : "Add Facility"}</button>
            {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="admcrisis-section">
        <h2>All Facilities</h2>
        {loading ? (
          <p>Loading…</p>
        ) : resources.length === 0 ? (
          <p className="admcrisis-empty">No facilities yet.</p>
        ) : (
          <div className="admcrisis-list">
            {resources.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.name}</strong>
                    <span>{waterFacilityTypeLabel(r.facilityType)} · {r.territory}, {r.province}</span>
                  </div>
                  <span className="startup-badge">{WATER_OPERATIONAL_STATUS_LABELS[r.operationalStatus]}</span>
                </div>
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => startEdit(r)}>Edit</button>
                  <button type="button" className="admcrisis-reject" onClick={() => remove(r)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminWaterResources;
