import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  getCooperativeCreatorEmail,
  listAllCooperatives,
  rejectCooperative,
  setCooperativeStatus,
  verifyCooperative,
} from "../services/cooperativesService";
import { createNotification } from "../services/notificationService";
import { logAgricultureMinistryAction } from "../services/agricultureAuditLogService";
import { VERIFICATION_STATUS_LABELS } from "../services/agricultureV8Types";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function AdminCooperativeRegistry() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [cooperatives, setCooperatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [rejectNoteById, setRejectNoteById] = useState({});
  const [busyId, setBusyId] = useState(null);

  const authorized = isAdmin || ministryCode === "agriculture";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setCooperatives(await listAllCooperatives());
    } catch (err) {
      console.error("Failed to load cooperatives:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { (async () => { await loadAll(); })(); }, [loadAll]);

  const notifyFounder = async (coop, message) => {
    try {
      const email = await getCooperativeCreatorEmail(coop.createdBy);
      if (!email) return;
      await createNotification({
        to: email, from: "Congo Unity Agriculture Ministry",
        type: "Cooperative Registry Update", message, relatedRoute: "/agriculture/cooperatives/mine",
      });
    } catch (err) {
      console.error("Failed to notify cooperative founder:", err);
    }
  };

  const approve = async (coop) => {
    setBusyId(coop.id);
    try {
      await verifyCooperative(coop.id);
      await notifyFounder(coop, `Your cooperative "${coop.name}" was verified and is now listed publicly.`);
      await logAgricultureMinistryAction(staff, { action: "cooperative_verified", targetType: "cooperative", targetId: coop.id, details: coop.name });
      await loadAll();
    } catch (err) {
      console.error("Failed to verify cooperative:", err);
      setError("Couldn't verify this cooperative. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (coop) => {
    const note = (rejectNoteById[coop.id] || "").trim();
    setBusyId(coop.id);
    try {
      await rejectCooperative(coop.id, note);
      await notifyFounder(coop, `Your cooperative "${coop.name}" was not verified.${note ? ` Reason: ${note}` : ""}`);
      await logAgricultureMinistryAction(staff, { action: "cooperative_rejected", targetType: "cooperative", targetId: coop.id, details: note });
      setRejectNoteById((prev) => ({ ...prev, [coop.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject cooperative:", err);
      setError("Couldn't reject this cooperative. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = async (coop) => {
    setBusyId(coop.id);
    try {
      const nextStatus = coop.status === "active" ? "suspended" : "active";
      await setCooperativeStatus(coop.id, nextStatus);
      await logAgricultureMinistryAction(staff, { action: `cooperative_status_${nextStatus}`, targetType: "cooperative", targetId: coop.id, details: coop.name });
      await loadAll();
    } catch (err) {
      console.error("Failed to update cooperative status:", err);
      setError("Couldn't update this cooperative's status. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = cooperatives.filter((c) => c.verificationStatus === "pending");

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Agriculture ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Cooperative Registry Administration</h1>
        <p>Review cooperative registrations and manage verification/suspension status.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>Pending Verification ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="admcrisis-empty">No cooperatives awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pending.map((c) => (
              <div className="admcrisis-row" key={c.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{c.name}</strong>
                    <span>{[c.city, c.territory, c.province].filter(Boolean).join(", ")} · {c.memberCount} member(s)</span>
                  </div>
                </div>
                {c.description && <p>{c.description}</p>}
                {c.mainProducts?.length > 0 && <p>Products: {c.mainProducts.join(", ")}</p>}
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectNoteById[c.id] || ""}
                  onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [c.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => approve(c)} disabled={busyId === c.id}>Verify</button>
                  <button type="button" className="admcrisis-reject" onClick={() => reject(c)} disabled={busyId === c.id}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>All Cooperatives ({cooperatives.length})</h2>
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="admcrisis-list">
            {cooperatives.map((c) => (
              <div className="admcrisis-row" key={c.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{c.name}</strong>
                    <span>{c.province} · {VERIFICATION_STATUS_LABELS[c.verificationStatus]} · {c.status}</span>
                  </div>
                  {c.status !== "closed" && (
                    <button type="button" onClick={() => toggleStatus(c)} disabled={busyId === c.id}>
                      {c.status === "active" ? "Suspend" : "Reactivate"}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminCooperativeRegistry;
