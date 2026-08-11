import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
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

function isExpired(expirationDate) {
  if (!expirationDate) return false;
  const exp = new Date(expirationDate);
  return !Number.isNaN(exp.getTime()) && exp.getTime() < Date.now();
}

// Public page — no auth required. Reads ONLY publicPoliceClearanceVerifications/
// {certificateNumber}, a minimal mirror that deliberately never contains date
// of birth, address, reason for request, or uploaded documents — same
// rationale as VerifyDriverLicense.jsx. This confirms a CERTIFICATE exists
// and is active; it is not, and never exposes, a criminal-record lookup.
function VerifyPoliceClearance() {
  const { certificateNumber } = useParams();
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
        const snap = await getDoc(doc(db, "publicPoliceClearanceVerifications", certificateNumber));
        if (cancelled) return;

        if (snap.exists()) {
          setRecord(snap.data());
          setCheckedAt(new Date());
        } else {
          setNotFound(true);
        }
      } catch (err) {
        console.error("Failed to load police clearance verification record:", err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [certificateNumber]);

  const expired = record ? isExpired(record.expirationDate) : false;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Police Clearance Certificate Verification</h1>
        <p>Congo Unity Platform certificate verification lookup — not an official DRC government record, and not a criminal-record check.</p>
      </div>

      {loading && <p className="vfy-loading">Checking {certificateNumber}…</p>}

      {!loading && notFound && (
        <div className="vfy-card vfy-not-found">
          <h3>Certificate not found</h3>
          <p>"{certificateNumber}" isn't a recognized Congo Unity police clearance certificate number.</p>
        </div>
      )}

      {!loading && record && (
        <div className="vfy-card">
          <h3>{record.holderFullName || "—"}</h3>

          <div className="vfy-grid">
            <div>
              <span className="vfy-label">Certificate Number</span>
              <span className="vfy-value">{record.certificateNumber}</span>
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
            <p className="vfy-statement">✓ Valid Congo Unity Platform police clearance certificate</p>
          )}
          {record.status === "active" && expired && (
            <p className="vfy-statement vfy-statement-warning">This certificate has expired.</p>
          )}
          {record.status !== "active" && (
            <p className="vfy-statement vfy-statement-warning">
              This certificate is not currently active ({record.status}).
            </p>
          )}

          <p className="vfy-statement">
            Congo Unity is not currently an official DRC Justice Ministry authority. This confirms
            the certificate record within the Congo Unity Platform only — it does not disclose any
            criminal-record information.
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

export default VerifyPoliceClearance;
