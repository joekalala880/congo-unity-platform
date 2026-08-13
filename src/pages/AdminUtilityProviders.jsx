import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  createUtilityProvider,
  deleteUtilityProvider,
  listAllUtilityProviders,
  setUtilityProviderActive,
  updateUtilityProvider,
} from "../services/utilityProvidersService";
import { UTILITY_PROVIDER_TYPES, utilityProviderTypeLabel } from "../services/infrastructureV9Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  providerType: UTILITY_PROVIDER_TYPES[0].value, name: "", description: "", province: "", city: "",
  serviceArea: "", phone: "", email: "", website: "",
};

function AdminUtilityProviders() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  const authorized = isAdmin || ministryCode === "infrastructure";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setProviders(await listAllUtilityProviders());
    } catch (err) {
      console.error("Failed to load utility providers:", err);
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
        await updateUtilityProvider(editingId, fields);
      } else {
        await createUtilityProvider(staff, fields);
      }
      setFields(EMPTY_FIELDS);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      console.error("Failed to save utility provider:", err);
      setError("Couldn't save this provider. Please try again.");
    }
  };

  const startEdit = (provider) => {
    setEditingId(provider.id);
    setFields({
      providerType: provider.providerType, name: provider.name, description: provider.description || "",
      province: provider.province || "", city: provider.city || "", serviceArea: provider.serviceArea || "",
      phone: provider.phone || "", email: provider.email || "", website: provider.website || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const toggleActive = async (provider) => {
    try {
      await setUtilityProviderActive(provider.id, !provider.isActive);
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle provider:", err);
      setError("Couldn't update this provider. Please try again.");
    }
  };

  const remove = async (provider) => {
    if (!window.confirm(`Delete "${provider.name}"? This cannot be undone.`)) return;
    try {
      await deleteUtilityProvider(provider.id);
      await loadAll();
    } catch (err) {
      console.error("Failed to delete provider:", err);
      setError("Couldn't delete this provider. Please try again.");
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
        <h1>Utility Providers Administration</h1>
        <p>Manage electricity, telecom, and public utility office listings.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>{editingId ? "Edit Provider" : "Add Provider"}</h2>
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Type</span>
            <select value={fields.providerType} onChange={(e) => setFields((f) => ({ ...f, providerType: e.target.value }))}>
              {UTILITY_PROVIDER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input value={fields.name} onChange={(e) => setFields((f) => ({ ...f, name: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Description</span><textarea value={fields.description} onChange={(e) => setFields((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>City</span><input value={fields.city} onChange={(e) => setFields((f) => ({ ...f, city: e.target.value }))} /></label>
          <label><span>Service Area</span><input value={fields.serviceArea} onChange={(e) => setFields((f) => ({ ...f, serviceArea: e.target.value }))} /></label>
          <label><span>Phone</span><input value={fields.phone} onChange={(e) => setFields((f) => ({ ...f, phone: e.target.value }))} /></label>
          <label><span>Email</span><input value={fields.email} onChange={(e) => setFields((f) => ({ ...f, email: e.target.value }))} /></label>
          <label><span>Website</span><input value={fields.website} onChange={(e) => setFields((f) => ({ ...f, website: e.target.value }))} /></label>
          <div className="crisisform-actions">
            <button type="submit">{editingId ? "Save Changes" : "Add Provider"}</button>
            {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="admcrisis-section">
        <h2>All Providers</h2>
        {loading ? (
          <p>Loading…</p>
        ) : providers.length === 0 ? (
          <p className="admcrisis-empty">No providers yet.</p>
        ) : (
          <div className="admcrisis-list">
            {providers.map((p) => (
              <div className="admcrisis-row" key={p.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{p.name}</strong>
                    <span>{utilityProviderTypeLabel(p.providerType)} · {p.city}, {p.province}</span>
                  </div>
                  <span className="startup-badge">{p.isActive ? "Active" : "Inactive"}</span>
                </div>
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => startEdit(p)}>Edit</button>
                  <button type="button" onClick={() => toggleActive(p)}>{p.isActive ? "Deactivate" : "Activate"}</button>
                  <button type="button" className="admcrisis-reject" onClick={() => remove(p)}>Delete</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminUtilityProviders;
