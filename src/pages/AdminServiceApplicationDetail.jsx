import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import VerificationBadge from "../components/identity/VerificationBadge";
import {
  CORRECTION_RECORD_TYPES,
  DOCUMENT_TYPES_BY_SERVICE,
  LICENSE_CLASSES,
  LICENSE_REQUEST_TYPES,
  RELATIONSHIP_TO_DECEASED_OPTIONS,
  REPLACEMENT_REASONS,
  SERVICE_TYPES,
  STATUS_LABELS,
  serviceTypeMinistryCode,
  statusBadgeSuffix,
} from "../services/serviceApplicationTypes";
import { logApplicationAuditEvent } from "../services/serviceApplicationAuditService";
import { issueDriverLicense } from "../services/driverLicensesService";
import { issuePoliceClearanceCertificate } from "../services/policeClearanceService";
import useUserRole from "../hooks/useUserRole";
import useMinistryRole from "../hooks/useMinistryRole";
import "./AdminServiceApplicationDetail.css";

const SIGNING_ENDPOINT = import.meta.env.VITE_ID_DOCUMENT_SIGNING_ENDPOINT;

function formatDateTime(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Prototype default only — see the passport-approval comment on approve()
// below. Not an official DRC passport validity period.
const PASSPORT_VALIDITY_YEARS = 10;

const AUDIT_TYPE_LABELS = {
  creation: "Application started",
  submission: "Submitted for review",
  review_started: "Marked under review",
  approval: "Approved",
  rejection: "Rejected",
  request_more_info: "More information requested",
  withdrawal: "Withdrawn",
  superseded: "Superseded by a renewal",
};

function AdminServiceApplicationDetail() {
  const { applicationId } = useParams();
  const navigate = useNavigate();
  // Approve/Reject require a "decision-maker" tier per firestore.rules'
  // canDecideServiceApplication() — an Embassy supervisor/admin for
  // Embassy-owned service types, OR (V7.0) a ministry_admin of the
  // ministry that actually owns THIS application's serviceType (Justice,
  // today). An Embassy officer or a ministry_staff (non-admin) can only
  // triage into under_review/more_information_required. Hiding the
  // buttons here just matches what the rules would deny anyway, so no one
  // ever hits a surprise permission error.
  const { isGovStaff, isGovSupervisorOrAdmin, loading: roleLoading } = useUserRole();
  const { ministryCode, isMinistryStaff, isMinistryAdmin, loading: ministryLoading } = useMinistryRole();
  // Page-level gate: is this the KIND of account that could ever review
  // SOME service application (Embassy staff or ANY ministry staff)? The
  // fine-grained "does your ministry actually own THIS application's
  // serviceType" check happens per-document, via firestore.rules'
  // canTriageServiceApplication() — a ministry staffer who isn't Justice
  // trying to open a Justice-only application will pass this outer gate
  // but have their actual getDoc() denied, same as any other cross-
  // ministry isolation case in this app.
  const authorized = isGovStaff || isMinistryStaff;
  const [admin, setAdmin] = useState(null);
  const [application, setApplication] = useState(null);
  const [profile, setProfile] = useState(null);
  const [issuedLicense, setIssuedLicense] = useState(null);
  const [issuedCertificate, setIssuedCertificate] = useState(null);
  const [auditEvents, setAuditEvents] = useState([]);
  const [notes, setNotes] = useState([]);
  const [noteDraft, setNoteDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewingDoc, setViewingDoc] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setAdmin(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const appSnap = await getDoc(doc(db, "serviceApplications", applicationId));
      if (!appSnap.exists()) {
        setApplication(null);
        return;
      }
      const app = { id: appSnap.id, ...appSnap.data() };
      setApplication(app);

      const profileSnap = await getDocs(
        query(collection(db, "congoleseProfiles"), where("userId", "==", app.applicantUserId))
      );
      if (!profileSnap.empty) {
        setProfile({ id: profileSnap.docs[0].id, ...profileSnap.docs[0].data() });
      }

      if (app.serviceType === "driver_license" && app.status === "approved") {
        const licenseSnap = await getDocs(
          query(collection(db, "driverLicenses"), where("applicationId", "==", applicationId))
        );
        setIssuedLicense(licenseSnap.empty ? null : { id: licenseSnap.docs[0].id, ...licenseSnap.docs[0].data() });
      } else {
        setIssuedLicense(null);
      }

      if (app.serviceType === "police_clearance" && app.status === "approved") {
        const certSnap = await getDocs(
          query(collection(db, "policeClearanceCertificates"), where("applicationId", "==", applicationId))
        );
        setIssuedCertificate(certSnap.empty ? null : { id: certSnap.docs[0].id, ...certSnap.docs[0].data() });
      } else {
        setIssuedCertificate(null);
      }

      const [auditSnap, notesSnap] = await Promise.all([
        getDocs(query(collection(db, "serviceApplicationAuditLogs"), where("applicationId", "==", applicationId))),
        getDocs(collection(db, "serviceApplications", applicationId, "reviewNotes")),
      ]);

      setAuditEvents(
        auditSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
      );
      setNotes(
        notesSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (a.createdAt?.toMillis?.() || 0) - (b.createdAt?.toMillis?.() || 0))
      );
    } catch (err) {
      console.error("Failed to load application:", err);
      setError("We couldn't load this application. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const showSuccess = (message) => {
    setSuccessMessage(message);
    setTimeout(() => setSuccessMessage(""), 4000);
  };

  const notifyApplicant = async (message) => {
    if (!application) return;
    try {
      await addDoc(collection(db, "notifications"), {
        to: application.applicantEmail,
        from: "Congo Unity Admin",
        type: "Government Service Application",
        message,
        relatedRoute: `/government/applications/${application.id}`,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.error("Failed to create notification:", err);
    }
  };

  const applyDecision = async ({ status, extraFields = {}, auditType, auditMessage, notifyMessage }) => {
    setBusy(true);
    setError("");

    try {
      await updateDoc(doc(db, "serviceApplications", applicationId), {
        status,
        reviewerId: admin.uid,
        reviewedBy: admin.email || "",
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        ...extraFields,
      });

      await logApplicationAuditEvent({
        type: auditType,
        applicationId,
        userId: application.applicantUserId,
        actorId: admin.uid,
        actorRole: "admin",
        message: auditMessage,
      });

      if (notifyMessage) await notifyApplicant(notifyMessage);

      showSuccess("Review saved.");
      await loadAll();
    } catch (err) {
      console.error("Failed to save review:", err);
      setError("Couldn't save this review. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const markUnderReview = () =>
    applyDecision({
      status: "under_review",
      auditType: "review_started",
      auditMessage: "Marked under review.",
    });

  // Driver's-license approvals additionally issue a driverLicenses record
  // (plus its public QR-verification mirror) BEFORE the application itself
  // is marked approved — if license issuance fails, the application is left
  // exactly as it was rather than ending up "approved" with no license to
  // show for it. Every other service type's approve behavior is unchanged,
  // except passport, which additionally records an issue/expiration date
  // directly on the application (no new collection needed — unlike driver's
  // licenses, there's no separate "issued record"/number to generate, so
  // the approved application document doubles as the issued document). The
  // 10-year validity is a documented prototype default, not an official DRC
  // passport validity period — same disclaimer this module uses everywhere
  // else. Used by the Document Wallet's expiration-awareness display.
  const approve = async () => {
    if (application.serviceType !== "driver_license" && application.serviceType !== "police_clearance") {
      const extraFields = { rejectionReason: "", requestMoreInfoMessage: "" };
      if (application.serviceType === "passport") {
        const issueDate = new Date();
        const expiration = new Date();
        expiration.setFullYear(expiration.getFullYear() + PASSPORT_VALIDITY_YEARS);
        extraFields.issuedIssueDate = issueDate.toISOString().slice(0, 10);
        extraFields.issuedExpirationDate = expiration.toISOString().slice(0, 10);
      }

      await applyDecision({
        status: "approved",
        extraFields,
        auditType: "approval",
        auditMessage: "Approved.",
        notifyMessage: `Your ${(SERVICE_TYPES[application?.serviceType]?.label || "application").toLowerCase()} was approved.`,
      });

      // Passport renewals started from the Document Wallet carry a
      // previousApplicationId (validated at submission time by
      // isValidPassportReference()) — once the renewal is approved, mark
      // the OLD application superseded so the Wallet stops showing it as
      // the current passport and won't accept a second renewal against it.
      // Admin writes to serviceApplications have no field restriction (see
      // firestore.rules), so this needs no rules change beyond what
      // isValidPassportReference() already added.
      if (application.serviceType === "passport" && application.previousApplicationId) {
        try {
          await updateDoc(doc(db, "serviceApplications", application.previousApplicationId), {
            supersededBy: applicationId,
            updatedAt: serverTimestamp(),
          });
          await logApplicationAuditEvent({
            type: "superseded",
            applicationId: application.previousApplicationId,
            userId: application.applicantUserId,
            actorId: admin.uid,
            actorRole: "admin",
            message: `Superseded by a renewal (application ${applicationId}).`,
          });
        } catch (supersedeErr) {
          console.error("Failed to mark the previous passport application as superseded:", supersedeErr);
        }
      }
      return;
    }

    setBusy(true);
    setError("");

    if (application.serviceType === "police_clearance") {
      try {
        const certificate = await issuePoliceClearanceCertificate({ admin, application });
        await applyDecision({
          status: "approved",
          extraFields: { rejectionReason: "", requestMoreInfoMessage: "" },
          auditType: "approval",
          auditMessage: `Approved. Certificate #${certificate.certificateNumber} issued (expires ${certificate.expirationDate}).`,
          notifyMessage: `Your police clearance certificate was approved. Certificate #${certificate.certificateNumber}, valid until ${certificate.expirationDate}.`,
        });
      } catch (err) {
        console.error("Failed to issue police clearance certificate:", err);
        setError(err.message || "Couldn't issue the police clearance certificate. Please try again.");
        setBusy(false);
      }
      return;
    }

    try {
      const license = await issueDriverLicense({ admin, application });
      await applyDecision({
        status: "approved",
        extraFields: { rejectionReason: "", requestMoreInfoMessage: "" },
        auditType: "approval",
        auditMessage: `Approved. License #${license.licenseNumber} issued (Class ${license.licenseClass}, expires ${license.expirationDate}).`,
        notifyMessage: `Your driver's license request was approved. License #${license.licenseNumber}, Class ${license.licenseClass}, valid until ${license.expirationDate}.`,
      });
    } catch (err) {
      console.error("Failed to issue driver's license:", err);
      setError(err.message || "Couldn't issue the driver's license. Please try again.");
      setBusy(false);
    }
  };

  const reject = () => {
    const reason = window.prompt("Reason for rejecting this application? (required)");
    if (reason === null) return;
    if (!reason.trim()) {
      setError("A rejection reason is required.");
      return;
    }
    if (!window.confirm("Reject this application? The applicant will be notified.")) return;

    applyDecision({
      status: "rejected",
      extraFields: { rejectionReason: reason.trim(), requestMoreInfoMessage: "" },
      auditType: "rejection",
      auditMessage: `Rejected: ${reason.trim()}`,
      notifyMessage: `Your ${(SERVICE_TYPES[application?.serviceType]?.label || "application").toLowerCase()} was rejected: ${reason.trim()}`,
    });
  };

  const requestMoreInfo = () => {
    const message = window.prompt("What additional information is needed? (required)");
    if (message === null) return;
    if (!message.trim()) {
      setError("A message is required to request more information.");
      return;
    }

    applyDecision({
      status: "more_information_required",
      extraFields: { requestMoreInfoMessage: message.trim(), rejectionReason: "" },
      auditType: "request_more_info",
      auditMessage: `Requested more information: ${message.trim()}`,
      notifyMessage: `We need more information about your ${(SERVICE_TYPES[application?.serviceType]?.label || "application").toLowerCase()}: ${message.trim()}`,
    });
  };

  const viewDocument = async (docItem) => {
    if (!SIGNING_ENDPOINT) {
      setError("Document viewing isn't configured yet — the signing endpoint hasn't been deployed.");
      return;
    }

    setViewingDoc(docItem.cloudinaryPublicId);
    setError("");

    try {
      const idToken = await admin.getIdToken();
      const response = await fetch(SIGNING_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${idToken}` },
        body: JSON.stringify({
          action: "view",
          publicId: docItem.cloudinaryPublicId,
          resourceType: docItem.resourceType || "image",
        }),
      });

      const body = await response.json().catch(() => null);

      if (!response.ok) {
        throw new Error(body?.error || "Could not get a viewing link for this document.");
      }

      window.open(body.url, "_blank", "noopener,noreferrer");
    } catch (err) {
      console.error("Failed to view document:", err);
      setError(err?.message || "Could not open this document. Please try again.");
    } finally {
      setViewingDoc(null);
    }
  };

  const addNote = async () => {
    if (!noteDraft.trim() || !admin) return;

    try {
      await addDoc(collection(db, "serviceApplications", applicationId, "reviewNotes"), {
        authorId: admin.uid,
        authorEmail: admin.email || "",
        message: noteDraft.trim(),
        createdAt: serverTimestamp(),
      });
      setNoteDraft("");
      await loadAll();
    } catch (err) {
      console.error("Failed to add note:", err);
      setError("Couldn't save this note. Please try again.");
    }
  };

  // Decision tier for THIS application's serviceType — Embassy supervisor/
  // admin (isGovSupervisorOrAdmin already covers full Admin), OR (V7.0) a
  // Justice ministry_admin, and ONLY when this application's serviceType
  // actually maps to Justice. Deliberately not "any ministry_admin whose
  // ministry matches the mapping" — Transport/Foreign Affairs keep the
  // Embassy Portal's pre-existing exclusive authority over driver_license/
  // passport; only Justice gained real decision power in this platform
  // version. Mirrors canDecideServiceApplication() in firestore.rules exactly.
  const canDecide = application
    ? isGovSupervisorOrAdmin || (isMinistryAdmin && ministryCode === "justice" && serviceTypeMinistryCode(application.serviceType) === "justice")
    : false;

  if (roleLoading || ministryLoading) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">Checking permissions…</p>
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">This page is for government or ministry staff.</p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">Loading…</p>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="admdet-page">
        <p className="admdet-loading">Application not found.</p>
      </div>
    );
  }

  return (
    <div className="admdet-page">
      <button type="button" className="admdet-back" onClick={() => navigate("/admin/service-applications")}>
        ← Back to Applications
      </button>

      <div className="admdet-header">
        <Avatar src={profile?.profileImageUrl} className="admdet-avatar" alt={application.applicantFullName} />
        <div>
          <h1>{application.applicantFullName}</h1>
          <p>{SERVICE_TYPES[application.serviceType]?.label || application.serviceType} · {application.citizenId || "—"}</p>
          {profile && <VerificationBadge status={profile.status} />}
        </div>
        <span className={`admdet-badge admdet-badge-${statusBadgeSuffix(application.status)}`}>
          {STATUS_LABELS[application.status] || application.status}
        </span>
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      {issuedLicense && (
        <div className="admdet-card">
          <h4>Issued Driver's License</h4>
          <dl className="admdet-fields">
            <div><dt>License Number</dt><dd>{issuedLicense.licenseNumber}</dd></div>
            <div><dt>Class</dt><dd>{LICENSE_CLASSES.find((c) => c.value === issuedLicense.licenseClass)?.label || issuedLicense.licenseClass}</dd></div>
            <div><dt>Issue Date</dt><dd>{issuedLicense.issueDate}</dd></div>
            <div><dt>Expiration Date</dt><dd>{issuedLicense.expirationDate}</dd></div>
            <div><dt>Status</dt><dd>{issuedLicense.status}</dd></div>
          </dl>
          <Link to={`/admin/driver-licenses/${issuedLicense.licenseNumber}`} className="admdet-note-line admdet-note-info">
            Manage this license →
          </Link>
        </div>
      )}

      {issuedCertificate && (
        <div className="admdet-card">
          <h4>Issued Police Clearance Certificate</h4>
          <dl className="admdet-fields">
            <div><dt>Certificate Number</dt><dd>{issuedCertificate.certificateNumber}</dd></div>
            <div><dt>Issue Date</dt><dd>{issuedCertificate.issueDate}</dd></div>
            <div><dt>Expiration Date</dt><dd>{issuedCertificate.expirationDate}</dd></div>
            <div><dt>Status</dt><dd>{issuedCertificate.status}</dd></div>
          </dl>
          <Link to={`/verify/police-clearance/${issuedCertificate.certificateNumber}`} className="admdet-note-line admdet-note-info">
            View public verification page →
          </Link>
        </div>
      )}

      <div className="admdet-grid">
        <div className="admdet-card">
          <h4>Application Details</h4>
          <dl className="admdet-fields">
            <div><dt>Date of Birth</dt><dd>{application.dateOfBirth || "—"}</dd></div>
            <div><dt>Place of Birth</dt><dd>{application.placeOfBirth || "—"}</dd></div>
            {application.serviceType === "birth_certificate" && (
              <>
                <div><dt>Province of Birth</dt><dd>{application.provinceOfBirth || "—"}</dd></div>
                <div><dt>Territory of Birth</dt><dd>{application.territoryOfBirth || "—"}</dd></div>
                <div><dt>Father's Name</dt><dd>{application.fatherFullName || "—"}</dd></div>
                <div><dt>Mother's Name</dt><dd>{application.motherFullName || "—"}</dd></div>
                <div><dt>Delivery</dt><dd>{application.deliveryPreference || "—"}</dd></div>
              </>
            )}
            {application.serviceType === "passport" && (
              <>
                <div><dt>Passport Type</dt><dd>{application.passportType || "—"}</dd></div>
                <div><dt>Application Mode</dt><dd>{application.applicationMode || "—"}</dd></div>
                {application.applicationMode === "renewal" && (
                  <>
                    <div><dt>Current Passport #</dt><dd>{application.currentPassportNumber || "—"}</dd></div>
                    <div><dt>Issue Date</dt><dd>{application.currentPassportIssueDate || "—"}</dd></div>
                    <div><dt>Expiration Date</dt><dd>{application.currentPassportExpirationDate || "—"}</dd></div>
                  </>
                )}
                <div><dt>Emergency Contact</dt><dd>{application.emergencyContactName || "—"} {application.emergencyContactPhone ? `(${application.emergencyContactPhone})` : ""}</dd></div>
                {application.issuedExpirationDate && (
                  <>
                    <div><dt>Issued</dt><dd>{application.issuedIssueDate}</dd></div>
                    <div><dt>Expires</dt><dd>{application.issuedExpirationDate}</dd></div>
                  </>
                )}
              </>
            )}
            {application.serviceType === "driver_license" && (
              <>
                <div><dt>Address</dt><dd>{application.address || "—"}</dd></div>
                <div><dt>Current Country</dt><dd>{application.currentCountry || "—"}</dd></div>
                <div><dt>Request Type</dt><dd>{LICENSE_REQUEST_TYPES.find((t) => t.value === application.licenseRequestType)?.label || application.licenseRequestType || "—"}</dd></div>
                <div><dt>Requested Class</dt><dd>{LICENSE_CLASSES.find((c) => c.value === application.requestedLicenseClass)?.label || application.requestedLicenseClass || "—"}</dd></div>
                {application.existingLicenseNumber && (
                  <div><dt>Existing License #</dt><dd>{application.existingLicenseNumber}</dd></div>
                )}
                {application.licenseRequestType === "replacement" && (
                  <div><dt>Reason for Replacement</dt><dd>{REPLACEMENT_REASONS.find((r) => r.value === application.reasonForReplacement)?.label || application.reasonForReplacement || "—"}</dd></div>
                )}
                <div><dt>Vision Declaration</dt><dd>{application.visionDeclaration === "confirmed" ? "Confirmed" : "—"}</dd></div>
                <div><dt>Medical Declaration</dt><dd>{application.medicalDeclaration === "confirmed" ? "Confirmed" : "—"}</dd></div>
                <div><dt>Signature</dt><dd>{application.signature || "—"}</dd></div>
                <div><dt>Emergency Contact</dt><dd>{application.emergencyContact || "—"}</dd></div>
              </>
            )}
            {application.serviceType === "police_clearance" && (
              <div><dt>Address</dt><dd>{application.address || "—"}</dd></div>
            )}
            {application.serviceType === "marriage_certificate" && (
              <>
                <div><dt>Spouse</dt><dd>{application.spouseFullName || "—"}</dd></div>
                <div><dt>Marriage Date</dt><dd>{application.marriageDate || "—"}</dd></div>
                <div><dt>Marriage Place</dt><dd>{application.marriagePlace || "—"}</dd></div>
              </>
            )}
            {application.serviceType === "death_certificate" && (
              <>
                <div><dt>Deceased</dt><dd>{application.deceasedFullName || "—"}</dd></div>
                <div><dt>Date of Death</dt><dd>{application.dateOfDeath || "—"}</dd></div>
                <div><dt>Place of Death</dt><dd>{application.placeOfDeath || "—"}</dd></div>
                <div><dt>Relationship</dt><dd>{RELATIONSHIP_TO_DECEASED_OPTIONS.find((o) => o.value === application.relationshipToDeceased)?.label || application.relationshipToDeceased || "—"}</dd></div>
              </>
            )}
            {application.serviceType === "residence_certificate" && (
              <>
                <div><dt>Address</dt><dd>{application.address || "—"}</dd></div>
                <div><dt>Resident Since</dt><dd>{application.residenceSince || "—"}</dd></div>
              </>
            )}
            {application.serviceType === "civil_record_correction" && (
              <>
                <div><dt>Record Type</dt><dd>{CORRECTION_RECORD_TYPES.find((o) => o.value === application.correctionRecordType)?.label || application.correctionRecordType || "—"}</dd></div>
                <div><dt>Correction</dt><dd>{application.correctionDetails || "—"}</dd></div>
              </>
            )}
            <div><dt>Reason</dt><dd>{application.reasonForRequest || "—"}</dd></div>
            <div><dt>Member Number</dt><dd>{application.memberNumber || "—"}</dd></div>
            <div><dt>Submitted</dt><dd>{formatDateTime(application.submittedAt)}</dd></div>
          </dl>

          {application.rejectionReason && (
            <p className="admdet-note-line admdet-note-rejected">Rejection reason: {application.rejectionReason}</p>
          )}
          {application.requestMoreInfoMessage && (
            <p className="admdet-note-line admdet-note-info">Requested info: {application.requestMoreInfoMessage}</p>
          )}
        </div>

        <div className="admdet-card">
          <h4>Supporting Documents</h4>
          {(application.supportingDocuments || []).length === 0 ? (
            <p className="admdet-empty">None uploaded.</p>
          ) : (
            application.supportingDocuments.map((d) => (
              <div className="admdet-doc-row" key={d.cloudinaryPublicId}>
                <span>{(DOCUMENT_TYPES_BY_SERVICE[application.serviceType] || []).find((t) => t.value === d.documentType)?.label || d.documentType}</span>
                <button type="button" onClick={() => viewDocument(d)} disabled={viewingDoc === d.cloudinaryPublicId}>
                  {viewingDoc === d.cloudinaryPublicId ? "Loading…" : "View"}
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="admdet-actions">
        {application.status === "submitted" && (
          <button type="button" onClick={markUnderReview} disabled={busy}>Mark Under Review</button>
        )}
        {canDecide && application.status !== "approved" && (
          <button type="button" onClick={approve} disabled={busy}>Approve</button>
        )}
        {canDecide && application.status !== "rejected" && (
          <button type="button" className="admdet-reject-button" onClick={reject} disabled={busy}>Reject</button>
        )}
        <button type="button" onClick={requestMoreInfo} disabled={busy}>Request More Info</button>
      </div>

      <div className="admdet-card">
        <h4>Internal Review Notes</h4>
        {notes.length === 0 ? (
          <p className="admdet-empty">No notes yet.</p>
        ) : (
          notes.map((note) => (
            <p key={note.id} className="admdet-note-line">
              {formatDateTime(note.createdAt)} — {note.authorEmail}: {note.message}
            </p>
          ))
        )}
        <div className="admdet-note-form">
          <textarea
            value={noteDraft}
            onChange={(e) => setNoteDraft(e.target.value)}
            placeholder="Add an internal note (not visible to the applicant)…"
            aria-label="Add internal review note"
          />
          <button type="button" onClick={addNote}>Add Note</button>
        </div>
      </div>

      <div className="admdet-card">
        <h4>Audit History</h4>
        {auditEvents.length === 0 ? (
          <p className="admdet-empty">No activity yet.</p>
        ) : (
          auditEvents.map((event) => (
            <p key={event.id} className="admdet-note-line">
              {formatDateTime(event.createdAt)} — [{event.actorRole}] {AUDIT_TYPE_LABELS[event.type] || event.type}: {event.message}
            </p>
          ))
        )}
      </div>
    </div>
  );
}

export default AdminServiceApplicationDetail;
