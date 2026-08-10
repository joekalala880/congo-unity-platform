import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listAllOpportunities } from "../services/investmentOpportunitiesService";
import { OPPORTUNITY_STATUS_LABELS, opportunityStatusBadgeSuffix, fundingTypeLabel } from "../services/investmentTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function AdminInvestmentPortal() {
  const [admin, setAdmin] = useState(null);
  const [opportunities, setOpportunities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listAllOpportunities();
      setOpportunities(data);
    } catch (err) {
      console.error("Failed to load Investment Portal admin data:", err);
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

  const pending = opportunities.filter((o) => o.status === "pending_approval");
  const decided = opportunities.filter((o) => o.status !== "pending_approval" && o.status !== "draft");

  const approve = async (opportunity) => {
    setBusyId(opportunity.id);
    try {
      await updateDoc(doc(db, "investmentOpportunities", opportunity.id), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() });
      await loadAll();
    } catch (err) {
      console.error("Failed to approve opportunity:", err);
      setError("Couldn't approve this opportunity. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (opportunity) => {
    const reason = window.prompt("Reason for rejecting this opportunity? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    setBusyId(opportunity.id);
    try {
      await updateDoc(doc(db, "investmentOpportunities", opportunity.id), { status: "rejected", adminMessage: reason.trim(), updatedAt: serverTimestamp() });
      await loadAll();
    } catch (err) {
      console.error("Failed to reject opportunity:", err);
      setError("Couldn't reject this opportunity. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleFeatured = async (opportunity) => {
    setBusyId(opportunity.id);
    try {
      await updateDoc(doc(db, "investmentOpportunities", opportunity.id), { featured: !opportunity.featured, updatedAt: serverTimestamp() });
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle featured:", err);
      setError("Couldn't update this opportunity. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (!admin) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Investment Portal Administration</h1>
        <p>Review investment opportunity listings before they go public.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Opportunities</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No pending opportunity listings.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((opportunity) => (
                  <div className="admcrisis-row" key={opportunity.id}>
                    <div className="admcrisis-row-title">
                      <strong>{opportunity.title}</strong>
                      <span>{fundingTypeLabel(opportunity.fundingType)} · {opportunity.industry}</span>
                    </div>
                    <p>{opportunity.description}</p>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === opportunity.id} onClick={() => approve(opportunity)}>Approve</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === opportunity.id} onClick={() => reject(opportunity)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Approved / Rejected / Closed</h2>
            {decided.length === 0 ? (
              <p className="admcrisis-empty">No decided opportunities yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decided.map((opportunity) => (
                  <div className="admcrisis-row" key={opportunity.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{opportunity.title}</strong>
                        <span>{fundingTypeLabel(opportunity.fundingType)}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${opportunityStatusBadgeSuffix(opportunity.status)}`}>
                        {OPPORTUNITY_STATUS_LABELS[opportunity.status] || opportunity.status}
                      </span>
                    </div>
                    {opportunity.status === "approved" && (
                      <div className="admcrisis-row-actions">
                        <button type="button" disabled={busyId === opportunity.id} onClick={() => toggleFeatured(opportunity)}>
                          {opportunity.featured ? "Unfeature" : "Feature"}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default AdminInvestmentPortal;
