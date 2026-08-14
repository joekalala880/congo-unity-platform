import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, getDocs, query, serverTimestamp, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listMyApplications } from "../services/serviceApplicationsService";
import { LICENSE_CLASSES, SERVICE_TYPES } from "../services/serviceApplicationTypes";
import { getVerificationUrl } from "../services/identityService";
import {
  getLicenseDisplayStatus,
  getLicenseVerificationUrl,
  listMyLicenses,
  maskLicenseNumber,
} from "../services/driverLicensesService";
import { listMyCertificates } from "../services/policeClearanceService";
import { listMyLicenses as listMyBusinessLicenses } from "../services/businessLicensesService";
import { LICENSE_STATUS_LABELS } from "../services/businessLicenseTypes";
import { getAppOrigin } from "../mobile/platform";
import QRCodeDisplay from "../components/identity/QRCodeDisplay";
// Reuses the disclaimer + top-links styles already defined for
// GovernmentServices/GovernmentServicesDashboard rather than redefining
// them a third time.
import "./GovernmentServices.css";
import "./GovernmentServicesDashboard.css";
import "./DocumentWallet.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function daysUntil(dateString) {
  if (!dateString) return null;
  const target = new Date(dateString);
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
}

// Same prototype threshold the Identity Dashboard / admin licenses list use
// for driver's licenses, applied here to passports too — not an official
// DRC renewal window, just when this UI starts calling something out.
const EXPIRING_SOON_DAYS = 60;

// Only meaningful for a document that actually HAS an expiration date on
// file (passport, driver's license). Citizen ID and birth certificate
// records don't expire in this system.
function expirationStatus(expirationDate) {
  const remaining = daysUntil(expirationDate);
  if (remaining === null) return null;
  if (remaining < 0) return { key: "expired", label: "Expired" };
  if (remaining <= EXPIRING_SOON_DAYS) return { key: "expiring_soon", label: "Expiring Soon" };
  return { key: "active", label: "Active" };
}

// Police clearance certificates and business licenses can both be
// revoked/suspended/pending independent of their expiration date — that
// override takes priority over the plain expiration-based status.
function issuedDocumentStatus(record) {
  if (!record) return null;
  if (record.status && record.status !== "active" && LICENSE_STATUS_LABELS[record.status]) {
    return { key: record.status, label: LICENSE_STATUS_LABELS[record.status] };
  }
  return expirationStatus(record.expirationDate) || { key: "active", label: "Active" };
}

function maskCitizenId(citizenId) {
  if (!citizenId) return "";
  if (citizenId.length <= 4) return citizenId;
  return `${"•".repeat(citizenId.length - 4)}${citizenId.slice(-4)}`;
}

// Same pattern as IdentityDashboard.jsx's notifyExpiringLicenses() —
// self-addressed, deduped by checking recent notifications of this type
// before writing a new one, since there's no scheduled job in this app to
// do this instead. Kept as its own "Document Expiration Reminder" type
// (rather than reusing "License Expiration Reminder") so the wording and
// dedup logic stay specific to passports.
const EXPIRY_NOTIFICATION_REPEAT_DAYS = 20;

async function notifyExpiringPassport(currentUser, passportApp) {
  if (!passportApp?.issuedExpirationDate) return;
  const status = expirationStatus(passportApp.issuedExpirationDate);
  if (!status || (status.key !== "expiring_soon" && status.key !== "expired")) return;

  try {
    const existingSnap = await getDocs(
      query(
        collection(db, "notifications"),
        where("to", "==", currentUser.email),
        where("type", "==", "Document Expiration Reminder")
      )
    );
    const cutoff = Date.now() - EXPIRY_NOTIFICATION_REPEAT_DAYS * 24 * 60 * 60 * 1000;
    const alreadyNotified = existingSnap.docs.some((d) => {
      const data = d.data();
      const createdMs = data.createdAt?.toMillis?.() || 0;
      return typeof data.message === "string" && data.message.includes(passportApp.id) && createdMs > cutoff;
    });
    if (alreadyNotified) return;

    await addDoc(collection(db, "notifications"), {
      to: currentUser.email,
      from: "Congo Unity",
      fromUserId: currentUser.uid,
      type: "Document Expiration Reminder",
      message: `Your passport (application ${passportApp.id}) is ${status.label.toLowerCase()} (expires ${passportApp.issuedExpirationDate}). You can renew it from your Document Wallet.`,
      relatedRoute: "/government/wallet",
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to check/create passport expiration reminder:", err);
  }
}

const HISTORY_TYPE_LABELS = {
  // serviceApplicationAuditLogs (birth certificate / passport / the
  // application side of driver's license)
  creation: "Application started",
  submission: "Submitted for review",
  review_started: "Marked under review",
  approval: "Approved",
  rejection: "Rejected",
  request_more_info: "More information requested",
  withdrawal: "Withdrawn",
  superseded: "Superseded by a renewal",
  // driverLicenseAuditLogs (the issued-license side of driver's license)
  issued: "License issued",
  suspended: "License suspended",
  revoked: "License revoked",
  reactivated: "License reactivated",
};

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

function DocumentWallet() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [applications, setApplications] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [certificates, setCertificates] = useState([]);
  const [businessLicenses, setBusinessLicenses] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        const [profileSnap, apps, myLicenses, myCertificates, myBusinessLicenses, appAuditSnap, licenseAuditSnap] = await Promise.all([
          getDocs(query(collection(db, "congoleseProfiles"), where("email", "==", currentUser.email))),
          listMyApplications(currentUser.uid),
          listMyLicenses(currentUser.uid),
          listMyCertificates(currentUser.uid),
          listMyBusinessLicenses(currentUser.uid),
          getDocs(query(collection(db, "serviceApplicationAuditLogs"), where("userId", "==", currentUser.uid))),
          getDocs(query(collection(db, "driverLicenseAuditLogs"), where("userId", "==", currentUser.uid))),
        ]);

        if (!profileSnap.empty) setProfile({ id: profileSnap.docs[0].id, ...profileSnap.docs[0].data() });
        setApplications(apps);
        setLicenses(myLicenses);
        setCertificates(
          [...myCertificates].sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || ""))
        );
        setBusinessLicenses(
          [...myBusinessLicenses].sort((a, b) => (b.issueDate || "").localeCompare(a.issueDate || ""))
        );

        const currentPassport = apps.find((a) => a.serviceType === "passport" && a.status === "approved" && !a.supersededBy);
        // Fire-and-forget — best-effort reminder, shouldn't block wallet load.
        notifyExpiringPassport(currentUser, currentPassport);

        // One merged, newest-first timeline across both audit-log
        // collections — same "reuse existing audit-log patterns" approach
        // as the rest of this module rather than a new per-document
        // history collection. Each entry already carries `type`/`message`/
        // `createdAt`/`actorRole`, so no new fields are needed to display
        // this; DOCUMENT_LABEL just tags which document it's about.
        const merged = [
          ...appAuditSnap.docs.map((d) => ({ id: d.id, ...d.data(), documentLabel: "Application" })),
          ...licenseAuditSnap.docs.map((d) => ({ id: d.id, ...d.data(), documentLabel: "Driver's License" })),
        ].sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
        setHistory(merged);
      } catch (err) {
        console.error("Failed to load document wallet:", err);
        setError("We couldn't load your wallet right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  if (!loading && !user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Digital Document Wallet</h1>
        </div>
        <p className="wallet-empty">Please log in to view your wallet.</p>
      </section>
    );
  }

  // Most recent APPROVED application per service — an approved application
  // IS the issued document for birth_certificate/passport (there's no
  // separate issuance record/number for those the way driver_license has
  // driverLicenses, so re-using serviceApplications here is the reuse-first
  // choice rather than inventing a new collection just for the wallet).
  // !a.supersededBy excludes an old passport that's since been renewed —
  // without it, the OLD application's updatedAt can end up LATER than the
  // new one's (the admin write that marks it superseded happens right
  // after the new one is approved), which would otherwise make the stale
  // record win a plain "most recently updated" sort.
  const approvedBirthCertificate = applications.find((a) => a.serviceType === "birth_certificate" && a.status === "approved");
  const approvedPassport = applications.find((a) => a.serviceType === "passport" && a.status === "approved" && !a.supersededBy);
  // listMyLicenses() is already sorted newest-first; the newest one is
  // always the current end of any renewal/replacement/upgrade supersession
  // chain (older ones flip to 'replaced' — see driverLicensesService.js).
  const currentLicense = licenses[0] || null;

  const passportExpiry = approvedPassport?.issuedExpirationDate ? expirationStatus(approvedPassport.issuedExpirationDate) : null;
  const licenseStatus = currentLicense ? getLicenseDisplayStatus(currentLicense) : null;
  const currentCertificate = certificates[0] || null;
  const certificateStatus = issuedDocumentStatus(currentCertificate);
  const currentBusinessLicense = businessLicenses[0] || null;
  const businessLicenseStatus = issuedDocumentStatus(currentBusinessLicense);

  // Every OTHER approved civil/permit document (marriage, death, residence,
  // civil-record correction, environmental/forestry/water/transport
  // permits, etc.) — rendered generically from serviceApplicationTypes
  // instead of hand-writing a wallet-card per service type the way
  // birth_certificate/passport/driver_license/police_clearance already
  // are above.
  const COVERED_SERVICE_TYPES = ["birth_certificate", "passport", "driver_license", "police_clearance"];
  const otherApprovedDocuments = applications.filter(
    (a) => a.status === "approved" && !a.supersededBy && !COVERED_SERVICE_TYPES.includes(a.serviceType)
  );

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Digital Document Wallet</h1>
        <p>Your approved Congo Unity Platform documents, in one place.</p>
      </div>

      <p className="govsvc-disclaimer">
        These are Congo Unity Platform records, not official Democratic Republic of the Congo
        government documents unless a specific government integration is announced. Expiration
        warnings shown here are configurable prototype thresholds, not official renewal windows.
      </p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="govdash-links">
        <Link to="/government/dashboard">Government Services Dashboard</Link>
        <Link to="/government/applications">All My Applications</Link>
      </div>

      {loading ? (
        <p className="wallet-empty">Loading…</p>
      ) : (
        <div className="wallet-grid">
          {/* Citizen ID — always shown once a profile exists, since
              citizenId is issued at profile creation, not applied for. */}
          {profile?.citizenId && (
            <div className="wallet-card">
              <div className="wallet-card-title">
                <h3>Citizen ID</h3>
                <span className="wallet-badge wallet-badge-active">{profile.status === "verified" ? "Verified" : "Pending Verification"}</span>
              </div>
              <p className="wallet-card-number">{maskCitizenId(profile.citizenId)}</p>
              <p className="wallet-card-meta">Registered {formatDate(profile.registrationDate)}</p>
              {profile.status === "verified" && <QRCodeDisplay value={getVerificationUrl(profile.citizenId)} size={100} />}
              <Link to="/identity" className="wallet-action-button">View Full ID Card</Link>
            </div>
          )}

          <div className="wallet-card">
            <div className="wallet-card-title">
              <h3>Birth Certificate</h3>
              {approvedBirthCertificate && <span className="wallet-badge wallet-badge-active">Active</span>}
            </div>
            {approvedBirthCertificate ? (
              <>
                <p className="wallet-card-meta">Approved {formatDate(approvedBirthCertificate.reviewedAt)}</p>
                <Link to={`/government/applications/${approvedBirthCertificate.id}`} className="wallet-action-button">View Details</Link>
              </>
            ) : (
              <>
                <p className="wallet-card-meta">No approved birth certificate on file.</p>
                <Link to="/government/services/birth-certificate" className="wallet-action-button">Apply</Link>
              </>
            )}
          </div>

          <div className="wallet-card">
            <div className="wallet-card-title">
              <h3>Passport</h3>
              {approvedPassport && (
                <span className={`wallet-badge wallet-badge-${passportExpiry?.key || "active"}`}>{passportExpiry?.label || "Active"}</span>
              )}
            </div>
            {approvedPassport ? (
              <>
                {approvedPassport.issuedExpirationDate ? (
                  <>
                    <p className="wallet-card-meta">Issued {approvedPassport.issuedIssueDate}</p>
                    <p className="wallet-card-meta">Expires {approvedPassport.issuedExpirationDate}</p>
                  </>
                ) : (
                  <p className="wallet-card-meta">Approved {formatDate(approvedPassport.reviewedAt)}</p>
                )}
                <div className="wallet-card-actions">
                  <Link to={`/government/applications/${approvedPassport.id}`} className="wallet-action-button">View Details</Link>
                  <Link to={`/government/services/passport?renewFrom=${approvedPassport.id}`} className="wallet-action-button wallet-action-secondary">Renew</Link>
                </div>
              </>
            ) : (
              <>
                <p className="wallet-card-meta">No approved passport on file.</p>
                <Link to="/government/services/passport" className="wallet-action-button">Apply</Link>
              </>
            )}
          </div>

          <div className="wallet-card">
            <div className="wallet-card-title">
              <h3>Driver's License</h3>
              {currentLicense && <span className={`wallet-badge wallet-badge-${licenseStatus.key}`}>{licenseStatus.label}</span>}
            </div>
            {currentLicense ? (
              <>
                <p className="wallet-card-number">{maskLicenseNumber(currentLicense.licenseNumber)}</p>
                <p className="wallet-card-meta">
                  Class {LICENSE_CLASSES.find((c) => c.value === currentLicense.licenseClass)?.label || currentLicense.licenseClass}
                </p>
                <p className="wallet-card-meta">Expires {currentLicense.expirationDate}</p>
                {currentLicense.status !== "active" && currentLicense.statusReason && (
                  <p className="wallet-card-meta wallet-card-meta-warning">Reason: {currentLicense.statusReason}</p>
                )}
                {currentLicense.status === "active" && (
                  <QRCodeDisplay value={getLicenseVerificationUrl(currentLicense.licenseNumber)} size={100} />
                )}
                <Link to="/identity" className="wallet-action-button">Manage in Identity Dashboard</Link>
              </>
            ) : (
              <>
                <p className="wallet-card-meta">No driver's license on file.</p>
                <Link to="/government/services/driver-license" className="wallet-action-button">Apply</Link>
              </>
            )}
          </div>

          <div className="wallet-card">
            <div className="wallet-card-title">
              <h3>Police Clearance Certificate</h3>
              {currentCertificate && <span className={`wallet-badge wallet-badge-${certificateStatus.key}`}>{certificateStatus.label}</span>}
            </div>
            {currentCertificate ? (
              <>
                <p className="wallet-card-number">{currentCertificate.certificateNumber}</p>
                <p className="wallet-card-meta">Issued {currentCertificate.issueDate}</p>
                <p className="wallet-card-meta">Expires {currentCertificate.expirationDate}</p>
                {currentCertificate.status === "active" && (
                  <QRCodeDisplay
                    value={`${getAppOrigin()}/verify/police-clearance/${currentCertificate.certificateNumber}`}
                    size={100}
                  />
                )}
                <Link to="/government/applications" className="wallet-action-button">View Application</Link>
              </>
            ) : (
              <>
                <p className="wallet-card-meta">No police clearance certificate on file.</p>
                <Link to="/government/services/police-clearance" className="wallet-action-button">Apply</Link>
              </>
            )}
          </div>

          {businessLicenses.length > 0 && (
            <div className="wallet-card">
              <div className="wallet-card-title">
                <h3>Business License{businessLicenses.length > 1 ? "s" : ""}</h3>
                <span className={`wallet-badge wallet-badge-${businessLicenseStatus.key}`}>{businessLicenseStatus.label}</span>
              </div>
              <p className="wallet-card-number">{currentBusinessLicense.licenseNumber}</p>
              <p className="wallet-card-meta">{currentBusinessLicense.businessName}</p>
              <p className="wallet-card-meta">Expires {currentBusinessLicense.expirationDate || "—"}</p>
              {businessLicenses.length > 1 && (
                <p className="wallet-card-meta">+{businessLicenses.length - 1} more license{businessLicenses.length > 2 ? "s" : ""}</p>
              )}
              <Link to="/business-portal" className="wallet-action-button">Manage in Business Portal</Link>
            </div>
          )}
        </div>
      )}

      {!loading && otherApprovedDocuments.length > 0 && (
        <div className="wallet-history">
          <h2>Other Approved Documents</h2>
          {otherApprovedDocuments.map((app) => (
            <Link to={`/government/applications/${app.id}`} className="wallet-history-row" key={app.id}>
              <div>
                <span className="wallet-history-label">{SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</span>
                {app.issuedExpirationDate && <p className="wallet-history-message">Expires {app.issuedExpirationDate}</p>}
              </div>
              <span className="wallet-history-date">Approved {formatDate(app.reviewedAt)}</span>
            </Link>
          ))}
        </div>
      )}

      {!loading && history.length > 0 && (
        <div className="wallet-history">
          <h2>Document History</h2>
          {history.slice(0, 25).map((event) => (
            <div className="wallet-history-row" key={event.id}>
              <div>
                <span className="wallet-history-label">{event.documentLabel}</span>
                <span>{HISTORY_TYPE_LABELS[event.type] || event.type}</span>
                {event.message && <p className="wallet-history-message">{event.message}</p>}
              </div>
              <span className="wallet-history-date">{formatDateTime(event.createdAt)}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default DocumentWallet;
