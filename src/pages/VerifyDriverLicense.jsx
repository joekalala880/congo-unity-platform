import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { LICENSE_CLASSES } from "../services/serviceApplicationTypes";
// Reuses VerifyCitizenId's stylesheet — same "vfy-" prefixed public lookup
// card layout, no near-duplicate stylesheet for a second, visually
// identical page.
import "./VerifyCitizenId.css";

function formatDate(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

// Public page — no auth required. Reads ONLY publicLicenseVerifications/
// {licenseNumber}, a minimal mirror that deliberately never contains
// address, date of birth, emergency contact, medical/vision declarations,
// signature, or uploaded documents — same rationale as VerifyCitizenId.jsx's
// read of publicVerifications instead of congoleseProfiles directly. This
// is what a license QR code (see IdentityDashboard/DigitalIdentityCard)
// or a manually-typed license number both resolve to.
//
// Expiration is computed client-side from the stored expirationDate rather
// than a separate stored flag, since the record itself is never rewritten
// just because time has passed.
function isExpired(expirationDate) {
  if (!expirationDate) return false;
  const exp = new Date(expirationDate);
  return !Number.isNaN(exp.getTime()) && exp.getTime() < Date.now();
}

function VerifyDriverLicense() {
  const { licenseNumber } = useParams();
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
        const snap = await getDoc(doc(db, "publicLicenseVerifications", licenseNumber));
        if (cancelled) return;

        if (snap.exists()) {
          setRecord(snap.data());
          setCheckedAt(new Date());
        } else {
          setNotFound(true);
        }
      } catch (err) {
        console.error("Failed to load license verification record:", err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [licenseNumber]);

  const expired = record ? isExpired(record.expirationDate) : false;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Driver's License Verification</h1>
        <p>Congo Unity Platform license verification lookup — not an official DRC government record.</p>
      </div>

      {loading && <p className="vfy-loading">Checking {licenseNumber}…</p>}

      {!loading && notFound && (
        <div className="vfy-card vfy-not-found">
          <h3>License not found</h3>
          <p>"{licenseNumber}" isn't a recognized Congo Unity driver's license number.</p>
        </div>
      )}

      {!loading && record && (
        <div className="vfy-card">
          <h3>{record.holderFullName || "—"}</h3>

          <div className="vfy-grid">
            <div>
              <span className="vfy-label">License Number</span>
              <span className="vfy-value">{record.licenseNumber}</span>
            </div>
            <div>
              <span className="vfy-label">Class</span>
              <span className="vfy-value">
                {LICENSE_CLASSES.find((c) => c.value === record.licenseClass)?.label || record.licenseClass}
              </span>
            </div>
            <div>
              <span className="vfy-label">Issue Date</span>
              <span className="vfy-value">{formatDate(record.issueDate)}</span>
            </div>
            <div>
              <span className="vfy-label">Expiration Date</span>
              <span className="vfy-value">{formatDate(record.expirationDate)}</span>
            </div>
          </div>

          {record.status === "active" && !expired && (
            <p className="vfy-statement">✓ Valid Congo Unity Platform driver's license record</p>
          )}
          {record.status === "active" && expired && (
            <p className="vfy-statement vfy-statement-warning">This license has expired.</p>
          )}
          {record.status !== "active" && (
            <p className="vfy-statement vfy-statement-warning">
              This license is not currently active ({record.status}).
            </p>
          )}

          <p className="vfy-statement">
            Congo Unity is not currently an official DRC licensing authority. This confirms the
            license record within the Congo Unity Platform only.
          </p>

          {checkedAt && (
            <p className="vfy-timestamp">
              Checked {checkedAt.toLocaleString(undefined, {
                year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
              })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default VerifyDriverLicense;
