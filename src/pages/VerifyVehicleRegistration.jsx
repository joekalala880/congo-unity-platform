import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../firebase";
import { VEHICLE_REGISTRY_STATUS_LABELS } from "../services/registryTypes";
import "./VerifyCitizenId.css";

// Public page — reads ONLY publicVehicleVerifications/{plateNumber}: just
// plateNumber + status. No VIN, no owner identity, no make/model — this is
// deliberately narrower than the staff-facing detail page.
function VerifyVehicleRegistration() {
  const { plateNumber } = useParams();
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
        const snap = await getDoc(doc(db, "publicVehicleVerifications", plateNumber));
        if (cancelled) return;
        if (snap.exists()) {
          setRecord(snap.data());
          setCheckedAt(new Date());
        } else {
          setNotFound(true);
        }
      } catch (err) {
        console.error("Failed to load vehicle verification record:", err);
        if (!cancelled) setNotFound(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [plateNumber]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Vehicle Registration Verification</h1>
        <p>Congo Unity Platform registration lookup — not an official DRC government record.</p>
      </div>

      {loading && <p className="vfy-loading">Checking plate {plateNumber}…</p>}

      {!loading && notFound && (
        <div className="vfy-card vfy-not-found">
          <h3>Registration not found</h3>
          <p>Plate "{plateNumber}" isn't a recognized Congo Unity vehicle registration.</p>
        </div>
      )}

      {!loading && record && (
        <div className="vfy-card">
          <h3>Plate {record.plateNumber}</h3>
          <div className="vfy-grid">
            <div>
              <span className="vfy-label">Status</span>
              <span className="vfy-value">{VEHICLE_REGISTRY_STATUS_LABELS[record.status] || record.status}</span>
            </div>
          </div>

          {record.status === "active" && <p className="vfy-statement">✓ Valid, active Congo Unity vehicle registration</p>}
          {record.status !== "active" && (
            <p className="vfy-statement vfy-statement-warning">This registration is not currently active ({record.status}).</p>
          )}

          <p className="vfy-statement">
            Congo Unity is not currently an official DRC vehicle registration authority. This confirms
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

export default VerifyVehicleRegistration;
