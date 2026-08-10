import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs, query, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useIdDocumentUpload } from "../hooks/useIdDocumentUpload";
import {
  createDraft,
  respondToMoreInfo,
  saveDraftFields,
  submitApplication,
} from "../services/serviceApplicationsService";
import { hasBlockingNewApplication, listMyLicenses } from "../services/driverLicensesService";
import {
  DRIVER_LICENSE_DOCUMENT_TYPES,
  LICENSE_CLASSES,
  LICENSE_REQUEST_TYPES,
  REPLACEMENT_REASONS,
  REQUEST_TYPES_REQUIRING_EXISTING_LICENSE,
} from "../services/serviceApplicationTypes";
// Reuses the Birth Certificate form's styles (same "bcapp-" prefixed dark
// step-card look), same as PassportApplication.jsx does — no separate
// stylesheet duplicated for a third, visually-identical wizard.
import "./BirthCertificateApplication.css";

const STEPS = ["Applicant Info", "License Details", "Documents", "Review & Submit"];

const EMPTY_FIELDS = {
  applicantFullName: "",
  dateOfBirth: "",
  address: "",
  currentCountry: "",
  licenseRequestType: "new",
  requestedLicenseClass: "B",
  existingLicenseNumber: "",
  reasonForReplacement: "",
  emergencyContact: "",
  visionDeclaration: "",
  medicalDeclaration: "",
  signature: "",
};

function DriverLicenseApplication() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [myLicenses, setMyLicenses] = useState([]);
  const [applicationId, setApplicationId] = useState(null);
  const [loadedStatus, setLoadedStatus] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [documents, setDocuments] = useState([]);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [blockedByDuplicate, setBlockedByDuplicate] = useState(false);

  const [activeUploadType, setActiveUploadType] = useState(null);
  const idDoc = useIdDocumentUpload();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const profileSnap = await getDocs(
          query(collection(db, "congoleseProfiles"), where("email", "==", currentUser.email))
        );

        let loadedProfile = null;
        if (!profileSnap.empty) {
          loadedProfile = profileSnap.docs[0].data();
          setProfile(loadedProfile);
        }

        const licenses = await listMyLicenses(currentUser.uid);
        setMyLicenses(licenses);

        const draftSnap = await getDocs(
          query(collection(db, "serviceApplications"), where("applicantUserId", "==", currentUser.uid))
        );
        const drafts = draftSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((a) => a.serviceType === "driver_license" && ["draft", "more_information_required"].includes(a.status))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));

        if (drafts.length > 0) {
          const draft = drafts[0];
          setApplicationId(draft.id);
          setLoadedStatus(draft.status);
          setFields({
            applicantFullName: draft.applicantFullName || "",
            dateOfBirth: draft.dateOfBirth || "",
            address: draft.address || "",
            currentCountry: draft.currentCountry || "",
            licenseRequestType: draft.licenseRequestType || "new",
            requestedLicenseClass: draft.requestedLicenseClass || "B",
            existingLicenseNumber: draft.existingLicenseNumber || "",
            reasonForReplacement: draft.reasonForReplacement || "",
            emergencyContact: draft.emergencyContact || "",
            visionDeclaration: draft.visionDeclaration || "",
            medicalDeclaration: draft.medicalDeclaration || "",
            signature: draft.signature || "",
          });
          setDocuments(draft.supportingDocuments || []);
        } else {
          // No resumable draft — a brand-new 'new' license request is only
          // allowed if the citizen doesn't already have one in flight or
          // already approved (duplicate-license prevention).
          const blocked = await hasBlockingNewApplication(currentUser.uid);
          setBlockedByDuplicate(blocked);

          if (loadedProfile) {
            setFields((prev) => ({
              ...prev,
              applicantFullName: `${loadedProfile.firstName || ""} ${loadedProfile.lastName || ""}`.trim(),
              dateOfBirth: loadedProfile.dateOfBirth || "",
              currentCountry: loadedProfile.currentCountry || "",
              emergencyContact: loadedProfile.emergencyContact || "",
            }));
          }

          // Renew/Replace/Upgrade links from the Identity Dashboard land
          // here as ?type=renewal&license=CU-DL-XXXX — prefill those two
          // fields when present so the citizen doesn't have to re-select
          // them; everything else about the form is unchanged.
          const params = new URLSearchParams(window.location.search);
          const prefillType = params.get("type");
          const prefillLicense = params.get("license");
          if (prefillType && REQUEST_TYPES_REQUIRING_EXISTING_LICENSE.includes(prefillType)) {
            setFields((prev) => ({
              ...prev,
              licenseRequestType: prefillType,
              existingLicenseNumber: prefillLicense || "",
            }));
            setBlockedByDuplicate(false);
          }
        }
      } catch (err) {
        console.error("Failed to load application:", err);
        setError("We couldn't load your application. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFields((prev) => ({ ...prev, [name]: value }));
    // Switching away from 'new' clears the duplicate-application block —
    // it only ever applied to starting a brand-new license.
    if (name === "licenseRequestType" && value !== "new") setBlockedByDuplicate(false);
  };

  const requestType = fields.licenseRequestType;
  const needsExistingLicense = REQUEST_TYPES_REQUIRING_EXISTING_LICENSE.includes(requestType);
  const isReplacement = requestType === "replacement";

  // A driver's license is a government-issued photo ID, same stakes as a
  // passport — requires a fully verified Digital Identity plus a profile
  // photo on file, both sourced from the profile rather than re-collected
  // as uploads here (same pattern as PassportApplication.jsx).
  const identityReady = profile?.status === "verified" && !!profile?.profileImageUrl;

  const ensureDraftExists = async () => {
    if (applicationId) return applicationId;
    if (!profile?.citizenId) {
      throw new Error("Your Digital ID hasn't finished setting up yet. Visit My Profile first.");
    }
    const id = await createDraft(user, profile, "driver_license", { ...fields, supportingDocuments: documents });
    setApplicationId(id);
    return id;
  };

  const canSaveDraft = loadedStatus !== "more_information_required";

  const handleSaveDraft = async () => {
    setError("");
    setIsSaving(true);

    try {
      const id = await ensureDraftExists();
      await saveDraftFields(id, { ...fields, supportingDocuments: documents });
      setSuccessMessage("Draft saved. You can continue later.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to save draft:", err);
      setError(err.message || "Couldn't save your draft. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadDocument = async (documentType, file) => {
    setError("");
    idDoc.selectFile(file);
    setActiveUploadType(documentType);
  };

  const confirmUpload = async (documentType) => {
    if (!idDoc.file || !user) return;
    setError("");

    try {
      const idToken = await user.getIdToken();
      const { publicId, resourceType } = await idDoc.uploadDocument(idToken, "driverLicense");

      const newDoc = {
        documentType,
        cloudinaryPublicId: publicId,
        resourceType,
        fileType: idDoc.file.type,
        fileSize: idDoc.file.size,
        fileName: idDoc.file.name,
        uploadedAt: new Date(),
      };

      setDocuments((prev) => [...prev.filter((d) => d.documentType !== documentType), newDoc]);
      idDoc.removeFile();
      setActiveUploadType(null);
    } catch (err) {
      console.error("Failed to upload document:", err);
      setError(err.message || "Document upload failed. Please try again.");
    }
  };

  const removeDocument = (documentType) => {
    setDocuments((prev) => prev.filter((d) => d.documentType !== documentType));
  };

  const hasRequiredDocument =
    documents.some((d) => d.documentType === "national_id_or_passport") &&
    (!needsExistingLicense || documents.some((d) => d.documentType === "existing_license"));

  const missingDocumentMessage = needsExistingLicense
    ? "National ID/Passport and your existing license are required before continuing."
    : "National ID or Passport is required before continuing.";

  const goNext = () => {
    setError("");

    if (step === 1 && !fields.applicantFullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (step === 1 && !fields.address.trim()) {
      setError("Address is required.");
      return;
    }

    if (step === 2) {
      if (requestType === "new" && blockedByDuplicate) {
        setError("You already have a driver's license request in progress or approved. Start a renewal, replacement, or upgrade instead.");
        return;
      }
      if (needsExistingLicense) {
        if (!fields.existingLicenseNumber.trim()) {
          setError("Your existing license number is required.");
          return;
        }
        const matches = myLicenses.some((l) => l.licenseNumber === fields.existingLicenseNumber.trim());
        if (!matches) {
          setError("This license number doesn't match one of your licenses on file.");
          return;
        }
      }
      if (isReplacement && !fields.reasonForReplacement) {
        setError("Please select a reason for replacement.");
        return;
      }
      if (!fields.visionDeclaration) {
        setError("Please confirm the vision declaration.");
        return;
      }
    }

    if (step === 3 && !hasRequiredDocument) {
      setError(missingDocumentMessage);
      return;
    }

    setStep((s) => Math.min(s + 1, 4));
  };

  const goBack = () => setStep((s) => Math.max(s - 1, 1));

  const handleSubmit = async () => {
    setError("");

    if (!hasRequiredDocument) {
      setError(missingDocumentMessage);
      return;
    }
    if (!fields.signature.trim()) {
      setError("Please type your full legal name as your signature.");
      return;
    }

    const confirmMessage = loadedStatus === "more_information_required"
      ? "Resubmit this application for review?"
      : "Submit this driver's license request for review?";
    if (!window.confirm(confirmMessage)) return;

    setIsSaving(true);

    try {
      const id = await ensureDraftExists();
      if (loadedStatus === "more_information_required") {
        await respondToMoreInfo(user, id, { ...fields, supportingDocuments: documents });
      } else {
        await submitApplication(user, id, { ...fields, supportingDocuments: documents });
      }
      navigate(`/government/applications/${id}`);
    } catch (err) {
      console.error("Failed to submit application:", err);
      setError(err.message || "Couldn't submit your application. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <section className="register-section">
        <p className="bcapp-loading">Loading…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Driver's License Services</h1>
          <p>Please log in to start a request.</p>
        </div>
      </section>
    );
  }

  if (!identityReady) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Driver's License Services</h1>
          <p>A Congo Unity Platform request workflow — not an official DRC-issued driver's license.</p>
        </div>
        <div className="bcapp-form-card">
          <h3>Verified Digital Identity Required</h3>
          <p className="bcapp-hint">
            A driver's license request requires a verified Digital Identity and a profile photo on
            file. Visit My Profile to complete verification and add a photo before applying.
          </p>
        </div>
      </section>
    );
  }

  if (requestType === "new" && blockedByDuplicate && step === 1 && !applicationId) {
    // Shown up front too (not just as a step-2 validation error) so a
    // citizen doesn't fill out the whole form before hitting the block.
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Driver's License Services</h1>
          <p>A Congo Unity Platform request workflow — not an official DRC-issued driver's license.</p>
        </div>
        <div className="bcapp-form-card">
          <h3>You already have a request in progress</h3>
          <p className="bcapp-hint">
            You already have a driver's license request that's in progress or already approved.
            If you need to renew, replace, or upgrade an existing license, choose that request
            type below instead of "New Driver's License."
          </p>
          <div className="bcapp-form-grid">
            <label>
              <span>Request Type</span>
              <select
                name="licenseRequestType"
                value={fields.licenseRequestType}
                onChange={handleChange}
              >
                {LICENSE_REQUEST_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Driver's License Services</h1>
        <p>A Congo Unity Platform request workflow — Congo Unity is not currently an official DRC licensing authority.</p>
      </div>

      <div className="bcapp-steps" role="list" aria-label="Application progress">
        {STEPS.map((label, i) => (
          <div key={label} role="listitem" className={`bcapp-step ${step === i + 1 ? "bcapp-step-active" : ""} ${step > i + 1 ? "bcapp-step-done" : ""}`}>
            <span className="bcapp-step-num">{step > i + 1 ? "✓" : i + 1}</span>
            <span>{label}</span>
          </div>
        ))}
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      {step === 1 && (
        <div className="bcapp-form-card">
          <h3>Applicant Information</h3>
          <p className="bcapp-hint">Prefilled from your verified Digital Identity where available.</p>

          <div className="bcapp-form-grid">
            <label>
              <span>Full Name</span>
              <input name="applicantFullName" value={fields.applicantFullName} onChange={handleChange} />
            </label>
            <label>
              <span>Date of Birth</span>
              <input name="dateOfBirth" type="date" value={fields.dateOfBirth} onChange={handleChange} />
            </label>
            <label className="bcapp-full-width">
              <span>Address</span>
              <input name="address" value={fields.address} onChange={handleChange} />
            </label>
            <label>
              <span>Current Country</span>
              <input name="currentCountry" value={fields.currentCountry} onChange={handleChange} />
            </label>
            <label>
              <span>Citizen ID</span>
              <input value={profile?.citizenId || "Not yet issued"} disabled />
            </label>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="bcapp-form-card">
          <h3>License Details</h3>
          <div className="bcapp-form-grid">
            <label>
              <span>Request Type</span>
              <select name="licenseRequestType" value={fields.licenseRequestType} onChange={handleChange}>
                {LICENSE_REQUEST_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </label>
            <label>
              <span>{requestType === "upgrade" ? "Requested (Upgraded) Class" : "License Class"}</span>
              <select name="requestedLicenseClass" value={fields.requestedLicenseClass} onChange={handleChange}>
                {LICENSE_CLASSES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
            </label>

            {needsExistingLicense && (
              <label>
                <span>Existing License Number</span>
                <input name="existingLicenseNumber" value={fields.existingLicenseNumber} onChange={handleChange} />
              </label>
            )}

            {isReplacement && (
              <label>
                <span>Reason for Replacement</span>
                <select name="reasonForReplacement" value={fields.reasonForReplacement} onChange={handleChange}>
                  <option value="">Select a reason…</option>
                  {REPLACEMENT_REASONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </label>
            )}

            <label>
              <span>Emergency Contact</span>
              <input name="emergencyContact" value={fields.emergencyContact} onChange={handleChange} />
            </label>

            <label className="bcapp-full-width bcapp-checkbox-label">
              <input
                type="checkbox"
                checked={fields.visionDeclaration === "confirmed"}
                onChange={(e) => setFields((prev) => ({ ...prev, visionDeclaration: e.target.checked ? "confirmed" : "" }))}
              />
              <span>I declare that my vision meets the minimum standard required to safely operate a vehicle in this license class.</span>
            </label>

            <label className="bcapp-full-width bcapp-checkbox-label">
              <input
                type="checkbox"
                checked={fields.medicalDeclaration === "confirmed"}
                onChange={(e) => setFields((prev) => ({ ...prev, medicalDeclaration: e.target.checked ? "confirmed" : "" }))}
              />
              <span>I declare that I have no medical condition that would impair my ability to safely operate a vehicle.</span>
            </label>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="bcapp-form-card">
          <h3>Supporting Documents</h3>

          {DRIVER_LICENSE_DOCUMENT_TYPES.map((docType) => {
            if (docType.value === "existing_license" && !needsExistingLicense) return null;
            const isRequired = docType.value === "national_id_or_passport" || (docType.value === "existing_license" && needsExistingLicense);
            const uploaded = documents.find((d) => d.documentType === docType.value);

            return (
              <div className="bcapp-doc-row" key={docType.value}>
                <div className="bcapp-doc-label">
                  <strong>{docType.label}</strong>
                  {isRequired && <span className="bcapp-required">Required</span>}
                </div>

                {uploaded ? (
                  <div className="bcapp-doc-uploaded">
                    <span>✓ {uploaded.fileName}</span>
                    <button type="button" onClick={() => removeDocument(docType.value)}>Remove</button>
                  </div>
                ) : (
                  <div className="bcapp-doc-upload">
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      aria-label={`Upload ${docType.label}`}
                      onChange={(e) => handleUploadDocument(docType.value, e.target.files[0])}
                    />
                    {activeUploadType === docType.value && idDoc.file && (
                      <button type="button" onClick={() => confirmUpload(docType.value)} disabled={idDoc.isUploading}>
                        {idDoc.isUploading ? `Uploading… ${idDoc.uploadProgress}%` : "Confirm Upload"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {idDoc.error && <p className="register-form__error" role="alert">{idDoc.error}</p>}
        </div>
      )}

      {step === 4 && (
        <div className="bcapp-form-card">
          <h3>Review Before Submitting</h3>

          <dl className="bcapp-review">
            <div><dt>Full Name</dt><dd>{fields.applicantFullName || "—"}</dd></div>
            <div><dt>Date of Birth</dt><dd>{fields.dateOfBirth || "—"}</dd></div>
            <div><dt>Address</dt><dd>{fields.address || "—"}</dd></div>
            <div><dt>Request Type</dt><dd>{LICENSE_REQUEST_TYPES.find((t) => t.value === requestType)?.label}</dd></div>
            <div><dt>License Class</dt><dd>{LICENSE_CLASSES.find((c) => c.value === fields.requestedLicenseClass)?.label}</dd></div>
            {needsExistingLicense && <div><dt>Existing License #</dt><dd>{fields.existingLicenseNumber || "—"}</dd></div>}
            {isReplacement && <div><dt>Reason for Replacement</dt><dd>{REPLACEMENT_REASONS.find((r) => r.value === fields.reasonForReplacement)?.label || "—"}</dd></div>}
            <div><dt>Emergency Contact</dt><dd>{fields.emergencyContact || "—"}</dd></div>
            <div><dt>Documents</dt><dd>{documents.length} uploaded</dd></div>
          </dl>

          <label className="bcapp-full-width">
            <span>Signature (type your full legal name)</span>
            <input name="signature" value={fields.signature} onChange={handleChange} />
          </label>

          <p className="bcapp-legal-note">
            By submitting, you confirm this information is accurate. Congo Unity is not currently
            an official DRC licensing authority. Approval means approved within this platform's
            review process only, unless a real government integration is added later.
          </p>
        </div>
      )}

      <div className="bcapp-actions">
        {step > 1 && <button type="button" onClick={goBack} disabled={isSaving}>Back</button>}
        {canSaveDraft && (
          <button type="button" onClick={handleSaveDraft} disabled={isSaving}>
            {isSaving ? "Saving…" : "Save Draft"}
          </button>
        )}
        {step < 4 && <button type="button" onClick={goNext} disabled={isSaving}>Next</button>}
        {step === 4 && (
          <button type="button" onClick={handleSubmit} disabled={isSaving}>
            {isSaving ? "Submitting…" : loadedStatus === "more_information_required" ? "Resubmit Application" : "Submit Application"}
          </button>
        )}
      </div>
    </section>
  );
}

export default DriverLicenseApplication;
