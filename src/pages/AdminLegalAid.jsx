import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  LEGAL_AID_TYPES,
  approveLegalAidResourceSubmission,
  createLegalAidResource,
  deleteLegalAidResource,
  legalAidTypeLabel,
  listAllLegalAidResources,
  rejectLegalAidResourceSubmission,
  setLegalAidResourceActive,
  updateLegalAidResource,
} from "../services/legalAidService";
import {
  approveLegalAidResourceClaim,
  listPendingLegalAidResourceClaims,
  rejectLegalAidResourceClaim,
} from "../services/legalAidClaimsService";
import { createNotification } from "../services/notificationService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  resourceType: LEGAL_AID_TYPES[0].value, name: "", description: "", province: "", city: "",
  address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
};

function AdminLegalAid() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [resources, setResources] = useState([]);
  const [claims, setClaims] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);
  const [rejectNoteById, setRejectNoteById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const authorized = isAdmin || ministryCode === "justice";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [allResources, pendingClaims] = await Promise.all([
        listAllLegalAidResources(),
        listPendingLegalAidResourceClaims(),
      ]);
      setResources(allResources);
      setClaims(pendingClaims);
    } catch (err) {
      console.error("Failed to load legal aid resources:", err);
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
        await updateLegalAidResource(editingId, fields);
      } else {
        await createLegalAidResource(staff, fields);
      }
      setFields(EMPTY_FIELDS);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      console.error("Failed to save legal aid resource:", err);
      setError("Couldn't save this resource. Please try again.");
    }
  };

  const startEdit = (resource) => {
    setEditingId(resource.id);
    setFields({
      resourceType: resource.resourceType, name: resource.name, description: resource.description || "",
      province: resource.province || "", city: resource.city || "", address: resource.address || "",
      phone: resource.phone || "", email: resource.email || "", website: resource.website || "",
      servicesOffered: resource.servicesOffered || "", feesInfo: resource.feesInfo || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const toggleActive = async (resource) => {
    try {
      await setLegalAidResourceActive(resource.id, !resource.isActive);
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle resource:", err);
      setError("Couldn't update this resource. Please try again.");
    }
  };

  const remove = async (resource) => {
    if (!window.confirm(`Delete "${resource.name}"? This cannot be undone.`)) return;
    try {
      await deleteLegalAidResource(resource.id);
      await loadAll();
    } catch (err) {
      console.error("Failed to delete resource:", err);
      setError("Couldn't delete this resource. Please try again.");
    }
  };

  const notifyOwner = async (ownerEmail, message) => {
    if (!ownerEmail) return;
    try {
      await createNotification({
        to: ownerEmail,
        from: "Congo Unity Justice Ministry",
        type: "Legal Aid Listing Update",
        message,
        relatedRoute: "/legal-aid/my-listings",
      });
    } catch (err) {
      console.error("Failed to notify owner:", err);
    }
  };

  const approveSubmission = async (resource) => {
    setBusyId(resource.id);
    try {
      await approveLegalAidResourceSubmission(resource.id);
      await notifyOwner(resource.ownerEmail, `Your listing "${resource.name}" was approved and is now live in the Legal Aid Directory.`);
      await loadAll();
    } catch (err) {
      console.error("Failed to approve submission:", err);
      setError("Couldn't approve this submission. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const rejectSubmission = async (resource) => {
    const note = (rejectNoteById[resource.id] || "").trim();
    setBusyId(resource.id);
    try {
      await rejectLegalAidResourceSubmission(resource.id, note);
      await notifyOwner(resource.ownerEmail, `Your listing "${resource.name}" was not approved.${note ? ` Reason: ${note}` : ""}`);
      setRejectNoteById((prev) => ({ ...prev, [resource.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject submission:", err);
      setError("Couldn't reject this submission. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const approveClaim = async (claim) => {
    setBusyId(claim.id);
    try {
      await approveLegalAidResourceClaim(staff, claim);
      await notifyOwner(claim.requestedByEmail, "Your claim request was approved — you can now manage this listing under My Legal Aid Listings.");
      await loadAll();
    } catch (err) {
      console.error("Failed to approve claim:", err);
      setError("Couldn't approve this claim. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const rejectClaim = async (claim) => {
    const note = (rejectNoteById[claim.id] || "").trim();
    setBusyId(claim.id);
    try {
      await rejectLegalAidResourceClaim(staff, claim, note);
      await notifyOwner(claim.requestedByEmail, `Your claim request was not approved.${note ? ` Reason: ${note}` : ""}`);
      setRejectNoteById((prev) => ({ ...prev, [claim.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject claim:", err);
      setError("Couldn't reject this claim. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const pendingSubmissions = resources.filter((r) => r.submissionStatus === "pending_review");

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
        <h1>Legal Aid Directory Administration</h1>
        <p>Manage lawyers, legal clinics, NGOs, and public legal-aid resources.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>Pending Submissions ({pendingSubmissions.length})</h2>
        {pendingSubmissions.length === 0 ? (
          <p className="admcrisis-empty">No self-submitted listings awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pendingSubmissions.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.name}</strong>
                    <span>{legalAidTypeLabel(r.resourceType)} · {r.city}, {r.province} · {r.ownerEmail}</span>
                  </div>
                </div>
                {r.description && <p>{r.description}</p>}
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectNoteById[r.id] || ""}
                  onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => approveSubmission(r)} disabled={busyId === r.id}>Approve</button>
                  <button type="button" className="admcrisis-reject" onClick={() => rejectSubmission(r)} disabled={busyId === r.id}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>Pending Claims ({claims.length})</h2>
        {claims.length === 0 ? (
          <p className="admcrisis-empty">No claim requests awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {claims.map((c) => {
              const target = resources.find((r) => r.id === c.resourceId);
              return (
                <div className="admcrisis-row" key={c.id}>
                  <div className="admcrisis-row-inline">
                    <div className="admcrisis-row-title">
                      <strong>{target?.name || c.resourceId}</strong>
                      <span>Requested by {c.requestedByEmail}</span>
                    </div>
                  </div>
                  {c.note && <p>Note: {c.note}</p>}
                  <input
                    type="text"
                    placeholder="Rejection reason (optional)"
                    value={rejectNoteById[c.id] || ""}
                    onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  />
                  <div className="admcrisis-row-actions">
                    <button type="button" onClick={() => approveClaim(c)} disabled={busyId === c.id}>Approve</button>
                    <button type="button" className="admcrisis-reject" onClick={() => rejectClaim(c)} disabled={busyId === c.id}>Reject</button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>{editingId ? "Edit Resource" : "Add Resource"}</h2>
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Type</span>
            <select value={fields.resourceType} onChange={(e) => setFields((f) => ({ ...f, resourceType: e.target.value }))}>
              {LEGAL_AID_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input value={fields.name} onChange={(e) => setFields((f) => ({ ...f, name: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Description</span><textarea value={fields.description} onChange={(e) => setFields((f) => ({ ...f, description: e.target.value }))} /></label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>City</span><input value={fields.city} onChange={(e) => setFields((f) => ({ ...f, city: e.target.value }))} /></label>
          <label><span>Address</span><input value={fields.address} onChange={(e) => setFields((f) => ({ ...f, address: e.target.value }))} /></label>
          <label><span>Phone</span><input value={fields.phone} onChange={(e) => setFields((f) => ({ ...f, phone: e.target.value }))} /></label>
          <label><span>Email</span><input value={fields.email} onChange={(e) => setFields((f) => ({ ...f, email: e.target.value }))} /></label>
          <label><span>Website</span><input value={fields.website} onChange={(e) => setFields((f) => ({ ...f, website: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Services Offered</span><input value={fields.servicesOffered} onChange={(e) => setFields((f) => ({ ...f, servicesOffered: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Fees Info</span><input value={fields.feesInfo} onChange={(e) => setFields((f) => ({ ...f, feesInfo: e.target.value }))} placeholder="e.g. Free, sliding scale, consultation fee" /></label>
          <div className="crisisform-actions">
            <button type="submit">{editingId ? "Save Changes" : "Add Resource"}</button>
            {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="admcrisis-section">
        <h2>All Resources</h2>
        {loading ? (
          <p>Loading…</p>
        ) : resources.length === 0 ? (
          <p className="admcrisis-empty">No resources yet.</p>
        ) : (
          <div className="admcrisis-list">
            {resources.map((r) => (
              <div className="admcrisis-row" key={r.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{r.name}</strong>
                    <span>{legalAidTypeLabel(r.resourceType)} · {r.city}, {r.province} · {r.ownerUserId ? `Self-managed (${r.ownerEmail})` : "Admin-managed"}</span>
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

export default AdminLegalAid;
