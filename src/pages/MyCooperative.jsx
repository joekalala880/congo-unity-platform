import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  closeCooperative,
  createCooperative,
  listMyCooperatives,
  listPublicCooperatives,
  updateMyCooperative,
} from "../services/cooperativesService";
import {
  acceptMember,
  declineMember,
  listMembersForCooperative,
  listMyCooperativeMemberships,
  removeMember,
  requestToJoinCooperative,
  setMemberRole,
  withdrawMyRequest,
} from "../services/cooperativeMembersService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { VERIFICATION_STATUS_LABELS } from "../services/agricultureV8Types";
import { createNotification } from "../services/notificationService";
import { logCooperativeMembershipChange } from "../services/agricultureAuditLogService";
import "./Crisis.css";
import "./CreateBusiness.css";
import "./MyBusinesses.css";

const EMPTY_FIELDS = {
  name: "", registrationNumber: "", province: DRC_PROVINCES[0], territory: "", city: "",
  description: "", mainProducts: "", leadership: "", contactPhone: "", contactEmail: "",
};

function MyCooperative() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [myCoops, setMyCoops] = useState([]);
  const [myMemberships, setMyMemberships] = useState([]);
  const [browseCoops, setBrowseCoops] = useState([]);
  const [rosterByCoopId, setRosterByCoopId] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [joinMessageByCoopId, setJoinMessageByCoopId] = useState({});
  const [busyId, setBusyId] = useState(null);
  const [rosterOpenId, setRosterOpenId] = useState(null);

  const load = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [coops, memberships, publicCoops] = await Promise.all([
        listMyCooperatives(uid),
        listMyCooperativeMemberships(uid),
        listPublicCooperatives(),
      ]);
      setMyCoops(coops);
      setMyMemberships(memberships);
      setBrowseCoops(publicCoops);
    } catch (err) {
      console.error("Failed to load cooperative data:", err);
      setError("We couldn't load your cooperative data right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
      if (currentUser) await load(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [load]);

  const openCreateForm = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (coop) => {
    setEditingId(coop.id);
    setFields({
      name: coop.name || "", registrationNumber: coop.registrationNumber || "",
      province: coop.province || DRC_PROVINCES[0], territory: coop.territory || "", city: coop.city || "",
      description: coop.description || "", mainProducts: (coop.mainProducts || []).join(", "),
      leadership: coop.leadership || "", contactPhone: coop.contactPhone || "", contactEmail: coop.contactEmail || "",
    });
    setFormError("");
    setShowForm(true);
  };

  const handleChange = (e) => setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submitForm = async () => {
    if (!fields.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    if (!user) return;

    const payload = { ...fields, mainProducts: fields.mainProducts.split(",").map((p) => p.trim()).filter(Boolean) };

    setIsSubmitting(true);
    setFormError("");
    try {
      if (editingId) {
        await updateMyCooperative(editingId, payload);
      } else {
        await createCooperative(user, payload);
      }
      setShowForm(false);
      await load(user.uid);
    } catch (err) {
      console.error("Failed to save cooperative:", err);
      setFormError(err.message || "Couldn't save this cooperative. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = async (coop) => {
    if (!window.confirm(`Close "${coop.name}"? This cannot be undone.`)) return;
    setBusyId(coop.id);
    try {
      await closeCooperative(coop.id);
      await load(user.uid);
    } catch (err) {
      console.error("Failed to close cooperative:", err);
      setError("Couldn't close this cooperative. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const openRoster = async (coopId) => {
    setRosterOpenId(rosterOpenId === coopId ? null : coopId);
    if (rosterOpenId === coopId) return;
    try {
      const roster = await listMembersForCooperative(coopId);
      setRosterByCoopId((prev) => ({ ...prev, [coopId]: roster }));
    } catch (err) {
      console.error("Failed to load roster:", err);
      setError("Couldn't load the member roster. Please try again.");
    }
  };

  const refreshRoster = async (coopId) => {
    const roster = await listMembersForCooperative(coopId);
    setRosterByCoopId((prev) => ({ ...prev, [coopId]: roster }));
    await load(user.uid);
  };

  const notifyMember = async (coopId, memberUserId, message) => {
    const entry = (rosterByCoopId[coopId] || []).find((m) => m.userId === memberUserId);
    if (!entry?.userEmail) return;
    try {
      await createNotification({
        to: entry.userEmail, from: "Congo Unity Cooperative", fromUserId: user.uid, type: "Cooperative Membership Update",
        message, relatedRoute: "/agriculture/cooperatives/mine",
      });
    } catch (err) {
      console.error("Failed to notify member:", err);
    }
  };

  const handleAccept = async (coopId, memberUserId) => {
    setBusyId(memberUserId);
    try {
      const coopName = myCoops.find((c) => c.id === coopId)?.name || "the cooperative";
      await acceptMember(coopId, memberUserId);
      await notifyMember(coopId, memberUserId, `Your request to join "${coopName}" was accepted.`);
      await logCooperativeMembershipChange(user, { targetId: coopId, details: `Member ${memberUserId} accepted.` });
      await refreshRoster(coopId);
    } catch (err) {
      console.error("Failed to accept member:", err);
      setError("Couldn't accept this member. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleDecline = async (coopId, memberUserId) => {
    setBusyId(memberUserId);
    try {
      const coopName = myCoops.find((c) => c.id === coopId)?.name || "the cooperative";
      await declineMember(coopId, memberUserId);
      await notifyMember(coopId, memberUserId, `Your request to join "${coopName}" was declined.`);
      await logCooperativeMembershipChange(user, { targetId: coopId, details: `Member ${memberUserId} declined.` });
      await refreshRoster(coopId);
    } catch (err) {
      console.error("Failed to decline member:", err);
      setError("Couldn't decline this request. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (coopId, memberUserId) => {
    if (!window.confirm("Remove this member?")) return;
    setBusyId(memberUserId);
    try {
      const coopName = myCoops.find((c) => c.id === coopId)?.name || "the cooperative";
      await removeMember(coopId, memberUserId);
      await notifyMember(coopId, memberUserId, `You have been removed from "${coopName}".`);
      await logCooperativeMembershipChange(user, { targetId: coopId, details: `Member ${memberUserId} removed.` });
      await refreshRoster(coopId);
    } catch (err) {
      console.error("Failed to remove member:", err);
      setError("Couldn't remove this member. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRoleChange = async (coopId, memberUserId, role) => {
    setBusyId(memberUserId);
    try {
      await setMemberRole(coopId, memberUserId, role);
      await refreshRoster(coopId);
    } catch (err) {
      console.error("Failed to update member role:", err);
      setError("Couldn't update this member's role. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const submitJoinRequest = async (coopId) => {
    if (!user) return;
    setBusyId(coopId);
    try {
      await requestToJoinCooperative(user, coopId, joinMessageByCoopId[coopId] || "");
      setJoinMessageByCoopId((prev) => ({ ...prev, [coopId]: "" }));
      await load(user.uid);
    } catch (err) {
      console.error("Failed to request to join:", err);
      setError("Couldn't submit your join request. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const handleWithdraw = async (membership) => {
    setBusyId(membership.id);
    try {
      await withdrawMyRequest(membership.cooperativeId, membership.userId);
      await load(user.uid);
    } catch (err) {
      console.error("Failed to withdraw request:", err);
      setError("Couldn't withdraw this request. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const membershipStatusByCoopId = myMemberships.reduce((acc, m) => {
    acc[m.cooperativeId] = m.status;
    return acc;
  }, {});
  const myCoopIds = new Set(myCoops.map((c) => c.id));

  if (!authChecked || loading) {
    return <section className="register-section"><div className="register-header"><h1>My Cooperatives</h1></div><p>Loading…</p></section>;
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Cooperatives</h1>
          <p>Please log in to found or join a cooperative.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Cooperatives</h1>
        <p>Found and manage a cooperative, or join one that's already registered.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="mybiz-actions">
        <button type="button" onClick={openCreateForm}>Found a Cooperative</button>
      </div>

      {showForm && (
        <form className="register-form" onSubmit={(e) => e.preventDefault()}>
          <h3>{editingId ? "Edit Cooperative" : "New Cooperative"}</h3>
          {formError && <p className="register-form__error" role="alert">{formError}</p>}

          <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
          <label><span>Registration Number (if any)</span><input name="registrationNumber" value={fields.registrationNumber} onChange={handleChange} /></label>
          <label>
            <span>Province</span>
            <select name="province" value={fields.province} onChange={handleChange}>
              {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label><span>Territory</span><input name="territory" value={fields.territory} onChange={handleChange} /></label>
          <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>
          <label><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
          <label><span>Main Products (comma-separated)</span><input name="mainProducts" value={fields.mainProducts} onChange={handleChange} /></label>
          <label><span>Leadership</span><input name="leadership" value={fields.leadership} onChange={handleChange} placeholder="e.g. President: Jean Mputu" /></label>
          <label><span>Contact Phone</span><input name="contactPhone" value={fields.contactPhone} onChange={handleChange} /></label>
          <label><span>Contact Email</span><input name="contactEmail" value={fields.contactEmail} onChange={handleChange} /></label>

          <div className="mybiz-row-actions">
            <button type="button" onClick={submitForm} disabled={isSubmitting}>
              {isSubmitting ? "Saving…" : editingId ? "Save Changes" : "Found Cooperative"}
            </button>
            <button type="button" onClick={() => setShowForm(false)} disabled={isSubmitting}>Cancel</button>
          </div>
        </form>
      )}

      <h2>Cooperatives I Manage</h2>
      {myCoops.length === 0 ? (
        <div className="card"><p>You haven't founded a cooperative yet.</p></div>
      ) : (
        <div className="mybiz-list">
          {myCoops.map((coop) => (
            <div className="card mybiz-row" key={coop.id}>
              <div className="mybiz-row-title">
                <strong>{coop.name}</strong>
                <span>{VERIFICATION_STATUS_LABELS[coop.verificationStatus] || coop.verificationStatus} · {coop.status}</span>
              </div>
              <p>Members: {coop.memberCount} · {[coop.city, coop.province].filter(Boolean).join(", ")}</p>
              {coop.verificationStatus === "rejected" && coop.reviewNotes && <p className="mybiz-rejection">Rejected: {coop.reviewNotes}</p>}
              <div className="mybiz-row-actions">
                <button type="button" onClick={() => openEditForm(coop)}>Edit</button>
                <button type="button" onClick={() => openRoster(coop.id)}>{rosterOpenId === coop.id ? "Hide Members" : "Manage Members"}</button>
                {coop.status === "active" && (
                  <button type="button" onClick={() => handleClose(coop)} disabled={busyId === coop.id}>Close Cooperative</button>
                )}
              </div>

              {rosterOpenId === coop.id && (
                <div className="admcrisis-list">
                  {(rosterByCoopId[coop.id] || []).map((m) => (
                    <div className="admcrisis-row-inline" key={m.id}>
                      <span>{m.userId} · {m.role} · {m.status}</span>
                      {m.status === "pending" && (
                        <>
                          <button type="button" onClick={() => handleAccept(coop.id, m.userId)} disabled={busyId === m.userId}>Accept</button>
                          <button type="button" onClick={() => handleDecline(coop.id, m.userId)} disabled={busyId === m.userId}>Decline</button>
                        </>
                      )}
                      {m.status === "active" && m.role !== "admin" && (
                        <>
                          <button type="button" onClick={() => handleRoleChange(coop.id, m.userId, m.role === "staff" ? "member" : "staff")} disabled={busyId === m.userId}>
                            {m.role === "staff" ? "Demote to Member" : "Promote to Staff"}
                          </button>
                          <button type="button" onClick={() => handleRemove(coop.id, m.userId)} disabled={busyId === m.userId}>Remove</button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>My Memberships</h2>
      {myMemberships.length === 0 ? (
        <div className="card"><p>You haven't joined or requested to join a cooperative.</p></div>
      ) : (
        <div className="mybiz-list">
          {myMemberships.map((m) => (
            <div className="card mybiz-row" key={m.id}>
              <div className="mybiz-row-title">
                <strong>{m.cooperativeId}</strong>
                <span>{m.role} · {m.status}</span>
              </div>
              {m.status === "pending" && (
                <div className="mybiz-row-actions">
                  <button type="button" onClick={() => handleWithdraw(m)} disabled={busyId === m.id}>Withdraw Request</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>Browse Cooperatives</h2>
      <div className="mybiz-list">
        {browseCoops.filter((c) => !myCoopIds.has(c.id)).map((c) => {
          const status = membershipStatusByCoopId[c.id];
          return (
            <div className="card mybiz-row" key={c.id}>
              <div className="mybiz-row-title"><strong>{c.name}</strong><span>{[c.city, c.province].filter(Boolean).join(", ")}</span></div>
              {status ? (
                <p>Your status: {status}</p>
              ) : (
                <>
                  <input
                    type="text"
                    placeholder="Optional message to the cooperative admin"
                    value={joinMessageByCoopId[c.id] || ""}
                    onChange={(e) => setJoinMessageByCoopId((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  />
                  <button type="button" onClick={() => submitJoinRequest(c.id)} disabled={busyId === c.id}>
                    {busyId === c.id ? "Requesting…" : "Request to Join"}
                  </button>
                </>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default MyCooperative;
