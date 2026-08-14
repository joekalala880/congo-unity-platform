import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { useCrisisImageUpload } from "../hooks/useCrisisImageUpload";
import {
  submitCropDiseaseReport,
  updateMyCropDiseaseReport,
  listMyCropDiseaseReports,
  SEVERITY_LEVELS,
  CROP_DISEASE_STATUS_LABELS,
} from "../services/cropDiseaseReportsService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import "./CrisisForms.css";

const EMPTY_FIELDS = {
  crop: "", suspectedDisease: "", description: "", province: DRC_PROVINCES[0], territory: "",
  approximateLocation: "", severity: "low", dateObserved: "",
};

function CropDiseaseReport() {
  const [user, setUser] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);
  const [existingPhotoUrl, setExistingPhotoUrl] = useState("");
  const [myReports, setMyReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const photo = useCrisisImageUpload("cropDisease");

  const loadMyReports = useCallback(async (uid) => {
    setLoadingReports(true);
    try {
      setMyReports(await listMyCropDiseaseReports(uid));
    } catch (err) {
      console.error("Failed to load your crop disease reports:", err);
    } finally {
      setLoadingReports(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadMyReports(currentUser.uid);
      else setLoadingReports(false);
    });
    return () => unsubscribe();
  }, [loadMyReports]);

  const handleChange = (e) => setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const startEditing = (report) => {
    setEditingId(report.id);
    setExistingPhotoUrl(report.photoUrl || "");
    setFields({
      crop: report.crop || "", suspectedDisease: report.suspectedDisease || "",
      description: report.description || "", province: report.province || DRC_PROVINCES[0],
      territory: report.territory || "", approximateLocation: report.approximateLocation || "",
      severity: report.severity || "low", dateObserved: report.dateObserved || "",
    });
    setSuccessMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetForm = () => {
    setEditingId(null);
    setExistingPhotoUrl("");
    setFields(EMPTY_FIELDS);
    photo.removeFile();
  };

  const submit = async () => {
    setError("");
    setSuccessMessage("");
    if (!fields.crop.trim() || !fields.suspectedDisease.trim()) {
      setError("Crop and suspected disease/problem are required.");
      return;
    }
    if (!user) {
      alert("Please log in to report a crop disease.");
      return;
    }

    setIsSubmitting(true);
    try {
      const photoUrl = photo.file ? await photo.uploadImage(user.uid) : existingPhotoUrl;
      const payload = { ...fields, photoUrl };

      if (editingId) {
        await updateMyCropDiseaseReport(editingId, payload);
      } else {
        await submitCropDiseaseReport(user, payload);
      }
      setSuccessMessage("Report submitted. Agriculture Ministry staff will review it.");
      resetForm();
      await loadMyReports(user.uid);
    } catch (err) {
      console.error("Failed to submit crop disease report:", err);
      setError(err.message || "Couldn't submit this report. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Report a Crop Disease or Problem</h1>
        <p>Private report to the Agriculture Ministry — your exact location and photo are never made public. Only a safe, general alert may be published if the Ministry verifies a wider issue.</p>
      </div>

      {!user ? (
        <p>Please log in to submit a report.</p>
      ) : (
        <>
          {error && <p className="register-form__error" role="alert">{error}</p>}
          {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

          <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
            <h3>{editingId ? "Edit Report" : "New Report"}</h3>
            <label><span>Crop</span><input name="crop" value={fields.crop} onChange={handleChange} placeholder="e.g. Cassava" /></label>
            <label><span>Suspected Disease/Problem</span><input name="suspectedDisease" value={fields.suspectedDisease} onChange={handleChange} placeholder="e.g. Cassava mosaic disease" /></label>
            <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
            <label>
              <span>Province</span>
              <select name="province" value={fields.province} onChange={handleChange}>
                {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label><span>Territory</span><input name="territory" value={fields.territory} onChange={handleChange} /></label>
            <label className="crisisform-full"><span>Approximate Location</span><input name="approximateLocation" value={fields.approximateLocation} onChange={handleChange} placeholder="General area only — not your exact farm address" /></label>
            <label>
              <span>Severity</span>
              <select name="severity" value={fields.severity} onChange={handleChange}>
                {SEVERITY_LEVELS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
            <label><span>Date Observed</span><input type="date" name="dateObserved" value={fields.dateObserved} onChange={handleChange} /></label>

            <label className="crisisform-full">
              <span>Photo (optional)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => photo.selectFile(e.target.files[0])} />
              {(photo.previewUrl || existingPhotoUrl) && <img loading="lazy" decoding="async" src={photo.previewUrl || existingPhotoUrl} alt="Preview" className="createbiz-image-preview" />}
              {photo.error && <p className="register-form__error" role="alert">{photo.error}</p>}
            </label>

            <div className="crisisform-actions">
              <button type="button" onClick={submit} disabled={isSubmitting}>
                {isSubmitting ? "Submitting…" : editingId ? "Save Changes" : "Submit Report"}
              </button>
              {editingId && <button type="button" onClick={resetForm}>Cancel</button>}
            </div>
          </form>

          <h2>My Reports</h2>
          {loadingReports ? (
            <p>Loading…</p>
          ) : myReports.length === 0 ? (
            <div className="card"><p>You haven't submitted a crop disease report yet.</p></div>
          ) : (
            <div className="cards">
              {myReports.map((r) => (
                <div className="card" key={r.id}>
                  <span className="startup-badge">{CROP_DISEASE_STATUS_LABELS[r.status] || r.status}</span>
                  <h3>{r.crop} — {r.suspectedDisease}</h3>
                  <p>{r.description}</p>
                  <p><strong>Location:</strong> {[r.territory, r.province].filter(Boolean).join(", ")}</p>
                  {r.adminMessage && <p><strong>Ministry note:</strong> {r.adminMessage}</p>}
                  {(r.status === "submitted" || r.status === "more_info_requested") && (
                    <button type="button" onClick={() => startEditing(r)}>Edit</button>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default CropDiseaseReport;
