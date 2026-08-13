import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  getFarmerOwnerEmail,
  listAllFarmers,
  rejectFarmer,
  setFarmerStatus,
  verifyFarmer,
} from "../services/farmersService";
import { FARM_STATUS_LABELS, VERIFICATION_STATUS_LABELS, farmTypeLabel } from "../services/agricultureV8Types";
import { createNotification } from "../services/notificationService";
import { logAgricultureMinistryAction } from "../services/agricultureAuditLogService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function AdminFarmerRegistry() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [farmers, setFarmers] = useState([]);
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
      setFarmers(await listAllFarmers());
    } catch (err) {
      console.error("Failed to load farmers:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => { await loadAll(); })();
  }, [loadAll]);

  const notifyOwner = async (farmer, message) => {
    try {
      const email = await getFarmerOwnerEmail(farmer.userId);
      if (!email) return;
      await createNotification({
        to: email, from: "Congo Unity Agriculture Ministry",
        type: "Farmer Registry Update", message, relatedRoute: "/agriculture/my-farms",
      });
    } catch (err) {
      console.error("Failed to notify farmer:", err);
    }
  };

  const approve = async (farmer) => {
    setBusyId(farmer.id);
    try {
      await verifyFarmer(farmer.id);
      await notifyOwner(farmer, `Your farm record (${farmer.farmerId}) was verified and is now listed in the public Farmer Directory.`);
      await logAgricultureMinistryAction(staff, { action: "farmer_verified", targetType: "farmer", targetId: farmer.id, details: farmer.farmerId });
      await loadAll();
    } catch (err) {
      console.error("Failed to verify farmer:", err);
      setError("Couldn't verify this farmer. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (farmer) => {
    const note = (rejectNoteById[farmer.id] || "").trim();
    setBusyId(farmer.id);
    try {
      await rejectFarmer(farmer.id, note);
      await notifyOwner(farmer, `Your farm record (${farmer.farmerId}) was not verified.${note ? ` Reason: ${note}` : ""}`);
      await logAgricultureMinistryAction(staff, { action: "farmer_rejected", targetType: "farmer", targetId: farmer.id, details: note });
      setRejectNoteById((prev) => ({ ...prev, [farmer.id]: "" }));
      await loadAll();
    } catch (err) {
      console.error("Failed to reject farmer:", err);
      setError("Couldn't reject this farmer. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleStatus = async (farmer) => {
    setBusyId(farmer.id);
    try {
      const nextStatus = farmer.status === "active" ? "suspended" : "active";
      await setFarmerStatus(farmer.id, nextStatus);
      await logAgricultureMinistryAction(staff, { action: `farmer_status_${nextStatus}`, targetType: "farmer", targetId: farmer.id });
      await loadAll();
    } catch (err) {
      console.error("Failed to update farmer status:", err);
      setError("Couldn't update this farmer's status. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const pending = farmers.filter((f) => f.verificationStatus === "pending");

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
        <h1>Farmer Registry Administration</h1>
        <p>Review farm registrations and manage verification/suspension status.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>Pending Verification ({pending.length})</h2>
        {pending.length === 0 ? (
          <p className="admcrisis-empty">No farm records awaiting review.</p>
        ) : (
          <div className="admcrisis-list">
            {pending.map((f) => (
              <div className="admcrisis-row" key={f.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{f.farmerId}</strong>
                    <span>{farmTypeLabel(f.farmType)} · {[f.cityOrVillage, f.territory, f.province].filter(Boolean).join(", ")}</span>
                  </div>
                </div>
                {f.crops?.length > 0 && <p>Crops: {f.crops.join(", ")}</p>}
                {f.livestock?.length > 0 && <p>Livestock: {f.livestock.join(", ")}</p>}
                <input
                  type="text"
                  placeholder="Rejection reason (optional)"
                  value={rejectNoteById[f.id] || ""}
                  onChange={(e) => setRejectNoteById((prev) => ({ ...prev, [f.id]: e.target.value }))}
                />
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => approve(f)} disabled={busyId === f.id}>Verify</button>
                  <button type="button" className="admcrisis-reject" onClick={() => reject(f)} disabled={busyId === f.id}>Reject</button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="admcrisis-section">
        <h2>All Farmers ({farmers.length})</h2>
        {loading ? (
          <p>Loading…</p>
        ) : (
          <div className="admcrisis-list">
            {farmers.map((f) => (
              <div className="admcrisis-row" key={f.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{f.farmerId}</strong>
                    <span>{farmTypeLabel(f.farmType)} · {f.province} · {VERIFICATION_STATUS_LABELS[f.verificationStatus]} · {FARM_STATUS_LABELS[f.status]}</span>
                  </div>
                  <button type="button" onClick={() => toggleStatus(f)} disabled={busyId === f.id}>
                    {f.status === "active" ? "Suspend" : "Reactivate"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminFarmerRegistry;
