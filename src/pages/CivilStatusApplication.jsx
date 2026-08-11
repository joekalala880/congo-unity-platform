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
import {
  CIVIL_STATUS_DOCUMENT_TYPES,
  CORRECTION_RECORD_TYPES,
  RELATIONSHIP_TO_DECEASED_OPTIONS,
  SERVICE_TYPES,
} from "../services/serviceApplicationTypes";
import "./BirthCertificateApplication.css";

const STEPS = ["Applicant & Request Info", "Documents", "Review & Submit"];

const EMPTY_FIELDS = {
  applicantFullName: "",
  spouseFullName: "",
  marriageDate: "",
  marriagePlace: "",
  deceasedFullName: "",
  dateOfDeath: "",
  placeOfDeath: "",
  relationshipToDeceased: RELATIONSHIP_TO_DECEASED_OPTIONS[0].value,
  address: "",
  residenceSince: "",
  correctionRecordType: CORRECTION_RECORD_TYPES[0].value,
  correctionDetails: "",
  reasonForRequest: "",
};

// One generic form for the 4 simple Civil Status service types — sharing
// a single component (rather than 4 near-identical page files) is the
// "reuse serviceApplications, don't build a separate application engine
// per service" instruction applied at the UI layer too. Each serviceType
// only shows its own relevant fields; every other field on the underlying
// document just stays "".
function CivilStatusApplication({ serviceType }) {
  const navigate = useNavigate();
  const label = SERVICE_TYPES[serviceType]?.label || "Civil Status Request";

  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [applicationId, setApplicationId] = useState(null);
  const [loadedStatus, setLoadedStatus] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [documents, setDocuments] = useState([]);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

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

        const draftSnap = await getDocs(
          query(collection(db, "serviceApplications"), where("applicantUserId", "==", currentUser.uid))
        );
        const drafts = draftSnap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .filter((a) => a.serviceType === serviceType && ["draft", "more_information_required"].includes(a.status))
          .sort((a, b) => (b.updatedAt?.toMillis?.() || 0) - (a.updatedAt?.toMillis?.() || 0));

        if (drafts.length > 0) {
          const draft = drafts[0];
          setApplicationId(draft.id);
          setLoadedStatus(draft.status);
          setFields({
            applicantFullName: draft.applicantFullName || "",
            spouseFullName: draft.spouseFullName || "",
            marriageDate: draft.marriageDate || "",
            marriagePlace: draft.marriagePlace || "",
            deceasedFullName: draft.deceasedFullName || "",
            dateOfDeath: draft.dateOfDeath || "",
            placeOfDeath: draft.placeOfDeath || "",
            relationshipToDeceased: draft.relationshipToDeceased || RELATIONSHIP_TO_DECEASED_OPTIONS[0].value,
            address: draft.address || "",
            residenceSince: draft.residenceSince || "",
            correctionRecordType: draft.correctionRecordType || CORRECTION_RECORD_TYPES[0].value,
            correctionDetails: draft.correctionDetails || "",
            reasonForRequest: draft.reasonForRequest || "",
          });
          setDocuments(draft.supportingDocuments || []);
        } else if (loadedProfile) {
          setFields((prev) => ({
            ...prev,
            applicantFullName: `${loadedProfile.firstName || ""} ${loadedProfile.lastName || ""}`.trim(),
          }));
        }
      } catch (err) {
        console.error("Failed to load application:", err);
        setError("We couldn't load your application. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [serviceType]);

  const handleChange = (e) => {
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const ensureDraftExists = async () => {
    if (applicationId) return applicationId;
    if (!profile?.citizenId) {
      throw new Error("Your Digital ID hasn't finished setting up yet. Visit My Profile first.");
    }
    const id = await createDraft(user, profile, serviceType, { ...fields, supportingDocuments: documents });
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
      const { publicId, resourceType } = await idDoc.uploadDocument(idToken, "civilStatus");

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

  const hasRequiredDocument = documents.some((d) => d.documentType === "applicant_id");

  const goNext = () => {
    setError("");
    if (step === 1 && !fields.applicantFullName.trim()) {
      setError("Full name is required.");
      return;
    }
    if (step === 2 && !hasRequiredDocument) {
      setError("Applicant identification is required before continuing.");
      return;
    }
    setStep((s) => Math.min(s + 1, 3));
  };

  const goBack = () => setStep((s) => Math.max(s - 1, 1));

  const handleSubmit = async () => {
    setError("");
    if (!hasRequiredDocument) {
      setError("Applicant identification is required before submitting.");
      return;
    }

    const confirmMessage = loadedStatus === "more_information_required"
      ? "Resubmit this application for review?"
      : `Submit this ${label.toLowerCase()} for review?`;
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
          <h1>{label}</h1>
          <p>Please log in to start an application.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>{label}</h1>
        <p>A Congo Unity Platform request workflow — not an official DRC government-issued document.</p>
      </div>

      <div className="bcapp-steps" role="list" aria-label="Application progress">
        {STEPS.map((stepLabel, i) => (
          <div key={stepLabel} role="listitem" className={`bcapp-step ${step === i + 1 ? "bcapp-step-active" : ""} ${step > i + 1 ? "bcapp-step-done" : ""}`}>
            <span className="bcapp-step-num">{step > i + 1 ? "✓" : i + 1}</span>
            <span>{stepLabel}</span>
          </div>
        ))}
      </div>

      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}
      {error && <p className="register-form__error" role="alert">{error}</p>}

      {step === 1 && (
        <div className="bcapp-form-card">
          <h3>Applicant & Request Information</h3>
          <p className="bcapp-hint">Prefilled from your verified Digital Identity where available.</p>

          <div className="bcapp-form-grid">
            <label>
              <span>Full Name</span>
              <input name="applicantFullName" value={fields.applicantFullName} onChange={handleChange} />
            </label>
            <label>
              <span>Citizen ID</span>
              <input value={profile?.citizenId || "Not yet issued"} disabled />
            </label>

            {serviceType === "marriage_certificate" && (
              <>
                <label>
                  <span>Spouse Full Name</span>
                  <input name="spouseFullName" value={fields.spouseFullName} onChange={handleChange} />
                </label>
                <label>
                  <span>Marriage Date</span>
                  <input name="marriageDate" type="date" value={fields.marriageDate} onChange={handleChange} />
                </label>
                <label>
                  <span>Marriage Place</span>
                  <input name="marriagePlace" value={fields.marriagePlace} onChange={handleChange} />
                </label>
              </>
            )}

            {serviceType === "death_certificate" && (
              <>
                <label>
                  <span>Deceased Full Name</span>
                  <input name="deceasedFullName" value={fields.deceasedFullName} onChange={handleChange} />
                </label>
                <label>
                  <span>Date of Death</span>
                  <input name="dateOfDeath" type="date" value={fields.dateOfDeath} onChange={handleChange} />
                </label>
                <label>
                  <span>Place of Death</span>
                  <input name="placeOfDeath" value={fields.placeOfDeath} onChange={handleChange} />
                </label>
                <label>
                  <span>Your Relationship to the Deceased</span>
                  <select name="relationshipToDeceased" value={fields.relationshipToDeceased} onChange={handleChange}>
                    {RELATIONSHIP_TO_DECEASED_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              </>
            )}

            {serviceType === "residence_certificate" && (
              <>
                <label className="bcapp-full-width">
                  <span>Current Address</span>
                  <input name="address" value={fields.address} onChange={handleChange} />
                </label>
                <label>
                  <span>Resident Since</span>
                  <input name="residenceSince" type="date" value={fields.residenceSince} onChange={handleChange} />
                </label>
              </>
            )}

            {serviceType === "civil_record_correction" && (
              <>
                <label>
                  <span>Record Type to Correct</span>
                  <select name="correctionRecordType" value={fields.correctionRecordType} onChange={handleChange}>
                    {CORRECTION_RECORD_TYPES.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
                <label className="bcapp-full-width">
                  <span>What needs to be corrected?</span>
                  <textarea name="correctionDetails" value={fields.correctionDetails} onChange={handleChange} placeholder="Describe the error and the correct information" />
                </label>
              </>
            )}

            <label className="bcapp-full-width">
              <span>Reason for Request</span>
              <textarea name="reasonForRequest" value={fields.reasonForRequest} onChange={handleChange} />
            </label>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="bcapp-form-card">
          <h3>Supporting Documents</h3>

          {CIVIL_STATUS_DOCUMENT_TYPES.map((docType) => {
            const uploaded = documents.find((d) => d.documentType === docType.value);
            return (
              <div className="bcapp-doc-row" key={docType.value}>
                <div className="bcapp-doc-label">
                  <strong>{docType.label}</strong>
                  {docType.required && <span className="bcapp-required">Required</span>}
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

      {step === 3 && (
        <div className="bcapp-form-card">
          <h3>Review Before Submitting</h3>

          <dl className="bcapp-review">
            <div><dt>Full Name</dt><dd>{fields.applicantFullName || "—"}</dd></div>
            {serviceType === "marriage_certificate" && (
              <>
                <div><dt>Spouse</dt><dd>{fields.spouseFullName || "—"}</dd></div>
                <div><dt>Marriage Date</dt><dd>{fields.marriageDate || "—"}</dd></div>
                <div><dt>Marriage Place</dt><dd>{fields.marriagePlace || "—"}</dd></div>
              </>
            )}
            {serviceType === "death_certificate" && (
              <>
                <div><dt>Deceased</dt><dd>{fields.deceasedFullName || "—"}</dd></div>
                <div><dt>Date of Death</dt><dd>{fields.dateOfDeath || "—"}</dd></div>
                <div><dt>Place of Death</dt><dd>{fields.placeOfDeath || "—"}</dd></div>
                <div><dt>Relationship</dt><dd>{RELATIONSHIP_TO_DECEASED_OPTIONS.find((o) => o.value === fields.relationshipToDeceased)?.label}</dd></div>
              </>
            )}
            {serviceType === "residence_certificate" && (
              <>
                <div><dt>Address</dt><dd>{fields.address || "—"}</dd></div>
                <div><dt>Resident Since</dt><dd>{fields.residenceSince || "—"}</dd></div>
              </>
            )}
            {serviceType === "civil_record_correction" && (
              <>
                <div><dt>Record Type</dt><dd>{CORRECTION_RECORD_TYPES.find((o) => o.value === fields.correctionRecordType)?.label}</dd></div>
                <div><dt>Correction</dt><dd>{fields.correctionDetails || "—"}</dd></div>
              </>
            )}
            <div><dt>Reason</dt><dd>{fields.reasonForRequest || "—"}</dd></div>
            <div><dt>Documents</dt><dd>{documents.length} uploaded</dd></div>
          </dl>

          <p className="bcapp-legal-note">
            By submitting, you confirm this information is accurate. This creates a Congo Unity
            Platform request — it does not issue an official DRC government document.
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
        {step < 3 && <button type="button" onClick={goNext} disabled={isSaving}>Next</button>}
        {step === 3 && (
          <button type="button" onClick={handleSubmit} disabled={isSaving}>
            {isSaving ? "Submitting…" : loadedStatus === "more_information_required" ? "Resubmit Application" : "Submit Application"}
          </button>
        )}
      </div>
    </section>
  );
}

export default CivilStatusApplication;
