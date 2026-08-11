import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  PUBLIC_SAFETY_TYPES,
  createPublicSafetyResource,
  deletePublicSafetyResource,
  listAllPublicSafetyResources,
  publicSafetyTypeLabel,
  setPublicSafetyResourceActive,
  updatePublicSafetyResource,
} from "../services/publicSafetyService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  facilityType: PUBLIC_SAFETY_TYPES[0].value, name: "", province: "", city: "",
  address: "", phone: "", emergencyPhone: "",
};

function AdminPublicSafety() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [resources, setResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  const authorized = isAdmin || ministryCode === "justice";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setResources(await listAllPublicSafetyResources());
    } catch (err) {
      console.error("Failed to load public safety resources:", err);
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

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim()) {
      setError("Name is required.");
      return;
    }
    try {
      if (editingId) {
        await updatePublicSafetyResource(editingId, fields);
      } else {
        await createPublicSafetyResource(staff, fields);
      }
      setFields(EMPTY_FIELDS);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      console.error("Failed to save resource:", err);
      setError("Couldn't save this resource. Please try again.");
    }
  };

  const startEdit = (resource) => {
    setEditingId(resource.id);
    setFields({
      facilityType: resource.facilityType, name: resource.name, province: resource.province || "",
      city: resource.city || "", address: resource.address || "", phone: resource.phone || "",
      emergencyPhone: resource.emergencyPhone || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const toggleActive = async (resource) => {
    try {
      await setPublicSafetyResourceActive(resource.id, !resource.isActive);
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle resource:", err);
      setError("Couldn't update this resource. Please try again.");
    }
  };

  const remove = async (resource) => {
    if (!window.confirm(`Delete "${resource.name}"? This cannot be undone.`)) return;
    try {
      await deletePublicSafetyResource(resource.id);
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
          <p>This page is for Justice ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Public Safety Directory Administration</h1>
        <p>Manage police stations, fire departments, and civil protection offices.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>{editingId ? "Edit Facility" : "Add Facility"}</h2>
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Facility Type</span>
            <select value={fields.facilityType} onChange={(e) => setFields((f) => ({ ...f, facilityType: e.target.value }))}>
              {PUBLIC_SAFETY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input value={fields.name} onChange={(e) => setFields((f) => ({ ...f, name: e.target.value }))} /></label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>City</span><input value={fields.city} onChange={(e) => setFields((f) => ({ ...f, city: e.target.value }))} /></label>
          <label><span>Address</span><input value={fields.address} onChange={(e) => setFields((f) => ({ ...f, address: e.target.value }))} /></label>
          <label><span>Phone</span><input value={fields.phone} onChange={(e) => setFields((f) => ({ ...f, phone: e.target.value }))} /></label>
          <label><span>Emergency Line</span><input value={fields.emergencyPhone} onChange={(e) => setFields((f) => ({ ...f, emergencyPhone: e.target.value }))} /></label>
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
                    <span>{publicSafetyTypeLabel(r.facilityType)} · {r.city}, {r.province}</span>
                  </div>
                  <span className="startup-badge">{r.isActive ? "Active" : "Inactive"}</span>
                </div>
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => startEdit(r)}>Edit</button>
                  <button type="button" onClick={() => toggleActive(r)}>{r.isActive ? "Deactivate" : "Activate"}</button>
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

export default AdminPublicSafety;
