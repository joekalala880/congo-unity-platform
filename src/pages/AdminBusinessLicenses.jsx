import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useRegistryRole from "../hooks/useRegistryRole";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { issueLicense, listAllLicenses, setLicenseStatus } from "../services/businessLicensesService";
import { logBusinessAdminAction } from "../services/businessAuditLogService";
import { LICENSE_STATUS_LABELS, licenseStatusBadgeSuffix } from "../services/businessLicenseTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function AdminBusinessLicenses() {
  const [staff, setStaff] = useState(null);
  const { canStaffBusinessRegistry, loading: registryLoading } = useRegistryRole();
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await listAllLicenses();
      setLicenses(data);
    } catch (err) {
      console.error("Failed to load licenses:", err);
      setError("We couldn't load licenses right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const approve = async (license) => {
    setBusyId(license.licenseNumber);
    try {
      await issueLicense(license.licenseNumber);
      await logBusinessAdminAction(staff, { action: "license_issued", targetType: "businessLicense", targetId: license.licenseNumber });
      await loadAll();
    } catch (err) {
      console.error("Failed to issue license:", err);
      setError("Couldn't issue this license. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (license) => {
    const reason = window.prompt("Reason for rejecting this license request? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setBusyId(license.licenseNumber);
    try {
      await setLicenseStatus(license.licenseNumber, "rejected", reason.trim());
      await logBusinessAdminAction(staff, { action: "license_rejected", targetType: "businessLicense", targetId: license.licenseNumber, details: reason.trim() });
      await loadAll();
    } catch (err) {
      console.error("Failed to reject license:", err);
      setError("Couldn't reject this license. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const suspendOrRevoke = async (license, status) => {
    const reason = window.prompt(`Reason for marking this license "${status}"? (required)`);
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A reason is required.");
      return;
    }
    setBusyId(license.licenseNumber);
    try {
      await setLicenseStatus(license.licenseNumber, status, reason.trim());
      await logBusinessAdminAction(staff, { action: `license_${status}`, targetType: "businessLicense", targetId: license.licenseNumber, details: reason.trim() });
      await loadAll();
    } catch (err) {
      console.error(`Failed to ${status} license:`, err);
      setError("Couldn't update this license. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const loading_ = registryLoading || ministryLoading || roleLoading;
  const authorized = canStaffBusinessRegistry || ministryCode === "commerce" || isAdmin;

  if (loading_) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for National Registry business officers or Ministry of Commerce staff.</p>
        </div>
      </section>
    );
  }

  const pending = licenses.filter((l) => l.status === "pending");
  const decided = licenses.filter((l) => l.status !== "pending");

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Business Licenses Administration</h1>
        <p>Review license/permit requests. Prototype workflow — not official DRC licensing requirements or fees.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Requests</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No pending license requests.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((license) => (
                  <div className="admcrisis-row" key={license.licenseNumber}>
                    <div className="admcrisis-row-title">
                      <strong>{license.businessName}</strong>
                      <span>{license.licenseType} · {license.licenseNumber} {license.issuingAuthority && `· ${license.issuingAuthority}`}</span>
                    </div>
                    <div className="admcrisis-row-actions">
                      <button type="button" disabled={busyId === license.licenseNumber} onClick={() => approve(license)}>Approve &amp; Issue</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === license.licenseNumber} onClick={() => reject(license)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Decided / Issued</h2>
            {decided.length === 0 ? (
              <p className="admcrisis-empty">No decided licenses yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decided.map((license) => (
                  <div className="admcrisis-row" key={license.licenseNumber}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{license.businessName}</strong>
                        <span>{license.licenseType} · {license.licenseNumber}</span>
                      </div>
                      <span className={`crisis-status-badge crisis-status-${licenseStatusBadgeSuffix(license.status)}`}>
                        {LICENSE_STATUS_LABELS[license.status] || license.status}
                      </span>
                    </div>
                    {license.status === "active" && (
                      <div className="admcrisis-row-actions">
                        <button type="button" disabled={busyId === license.licenseNumber} onClick={() => suspendOrRevoke(license, "suspended")}>Suspend</button>
                        <button type="button" className="admcrisis-reject" disabled={busyId === license.licenseNumber} onClick={() => suspendOrRevoke(license, "revoked")}>Revoke</button>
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

export default AdminBusinessLicenses;
