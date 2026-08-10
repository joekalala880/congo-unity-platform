import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { BUSINESS_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
// Same "vfy-" public lookup card layout as VerifyDriverLicense.jsx/
// VerifyCitizenId.jsx — no near-duplicate stylesheet.
import "./VerifyCitizenId.css";

// Public page — reads ONLY publicBusinessRegistryVerifications/
// {registrationNumber}, a minimal mirror with just registrationNumber/
// businessName/status. No owner identity, address, phone, or email —
// that stays on the Business Directory listing and businessRegistry
// itself, neither of which this page ever touches.
function VerifyBusinessRegistration() {
  const { registrationNumber } = useParams();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [checkedAt, setCheckedAt] = useState(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const snap = await getDoc(doc(db, "publicBusinessRegistryVerifications", registrationNumber));
        if (cancelled) return;
        if (snap.exists()) {
          setRecord(snap.data());
          setCheckedAt(new Date());
        } else {
          setNotFound(true);
        }
      } catch (err) {
        console.error("Failed to load business verification record:", err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [registrationNumber]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Business Registration Verification</h1>
        <p>Congo Unity Platform registration lookup — not an official DRC government record.</p>
      </div>

      {loading && <p className="vfy-loading">Checking {registrationNumber}…</p>}

      {!loading && notFound && (
        <div className="vfy-card vfy-not-found">
          <h3>Registration not found</h3>
          <p>"{registrationNumber}" isn't a recognized Congo Unity business registration number.</p>
        </div>
      )}

      {!loading && record && (
        <div className="vfy-card">
          <h3>{record.businessName}</h3>
          <div className="vfy-grid">
            <div>
              <span className="vfy-label">Registration Number</span>
              <span className="vfy-value">{record.registrationNumber}</span>
            </div>
            <div>
              <span className="vfy-label">Status</span>
              <span className="vfy-value">{BUSINESS_REGISTRY_STATUS_LABELS[record.status] || record.status}</span>
            </div>
          </div>

          {record.status === "active" && <p className="vfy-statement">✓ Valid, active Congo Unity business registration</p>}
          {record.status !== "active" && (
            <p className="vfy-statement vfy-statement-warning">This registration is not currently active ({record.status}).</p>
          )}

          <p className="vfy-statement">
            Congo Unity is not currently an official DRC business registration authority. This confirms
            the registration record within the Congo Unity Platform only.
          </p>

          {checkedAt && (
            <p className="vfy-timestamp">
              Checked {checkedAt.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default VerifyBusinessRegistration;
