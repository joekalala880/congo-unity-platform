import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { useCrisisImageUpload } from "../hooks/useCrisisImageUpload";
import {
  submitInfrastructureReport,
  updateMyInfrastructureReport,
  listMyInfrastructureReports,
} from "../services/infrastructureReportsService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import {
  INFRASTRUCTURE_REPORT_CATEGORIES, INFRASTRUCTURE_REPORT_STATUS_LABELS, SEVERITY_LABELS,
  infrastructureReportCategoryLabel,
} from "../services/infrastructureV9Types";
import "./CrisisForms.css";

const EMPTY_FIELDS = {
  category: "pothole", province: DRC_PROVINCES[0], territoryOrCity: "", approximateLocation: "",
  description: "", severity: "low", dateObserved: "",
};

function ReportInfrastructureIssue() {
  const [user, setUser] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [myReports, setMyReports] = useState([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const photo = useCrisisImageUpload("infrastructure");

  const loadMyReports = useCallback(async (uid) => {
    setLoadingReports(true);
    try {
      setMyReports(await listMyInfrastructureReports(uid));
    } catch (err) {
      console.error("Failed to load your infrastructure reports:", err);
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
    setExistingPhotos(report.photos || []);
    setFields({
      category: report.category || "pothole", province: report.province || DRC_PROVINCES[0],
      territoryOrCity: report.territoryOrCity || "", approximateLocation: report.approximateLocation || "",
      description: report.description || "", severity: report.severity || "low",
      dateObserved: report.dateObserved || "",
    });
    setSuccessMessage("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const resetForm = () => {
    setEditingId(null);
    setExistingPhotos([]);
    setFields(EMPTY_FIELDS);
    photo.removeFile();
  };

  const submit = async () => {
    setError("");
    setSuccessMessage("");
    if (!fields.description.trim()) {
      setError("A description is required.");
      return;
    }
    if (!user) {
      alert("Please log in to report an infrastructure issue.");
      return;
    }

    setIsSubmitting(true);
    try {
      const photos = photo.file ? [...existingPhotos, await photo.uploadImage(user.uid)] : existingPhotos;
      const payload = { ...fields, photos };

      if (editingId) {
        await updateMyInfrastructureReport(editingId, payload);
      } else {
        await submitInfrastructureReport(user, payload);
      }
      setSuccessMessage("Report submitted. Infrastructure Ministry staff will review it.");
      resetForm();
      await loadMyReports(user.uid);
    } catch (err) {
      console.error("Failed to submit infrastructure report:", err);
      setError(err.message || "Couldn't submit this report. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Report an Infrastructure Problem</h1>
        <p>Private report to the Infrastructure Ministry — your exact location and photos are never made public. Only a safe, general alert may be published if the Ministry verifies a wider issue.</p>
      </div>

      {!user ? (
        <p>Please log in to submit a report.</p>
      ) : (
        <>
          {error && <p className="register-form__error" role="alert">{error}</p>}
          {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

          <form className="register-form crisisform" onSubmit={(e) => e.preventDefault()}>
            <h3>{editingId ? "Edit Report" : "New Report"}</h3>
            <label>
              <span>Category</span>
              <select name="category" value={fields.category} onChange={handleChange}>
                {INFRASTRUCTURE_REPORT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </label>
            <label>
              <span>Province</span>
              <select name="province" value={fields.province} onChange={handleChange}>
                {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <label><span>Territory/City</span><input name="territoryOrCity" value={fields.territoryOrCity} onChange={handleChange} /></label>
            <label className="crisisform-full"><span>Approximate Location</span><input name="approximateLocation" value={fields.approximateLocation} onChange={handleChange} placeholder="General area only" /></label>
            <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
            <label>
              <span>Severity</span>
              <select name="severity" value={fields.severity} onChange={handleChange}>
                {Object.entries(SEVERITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label><span>Date Observed</span><input type="date" name="dateObserved" value={fields.dateObserved} onChange={handleChange} /></label>

            <label className="crisisform-full">
              <span>Photo (optional)</span>
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => photo.selectFile(e.target.files[0])} />
              {photo.previewUrl && <img loading="lazy" decoding="async" src={photo.previewUrl} alt="Preview" className="createbiz-image-preview" />}
              {existingPhotos.map((url) => <img loading="lazy" decoding="async" key={url} src={url} alt="Uploaded" className="createbiz-image-preview" />)}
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
            <div className="card"><p>You haven't submitted an infrastructure report yet.</p></div>
          ) : (
            <div className="cards">
              {myReports.map((r) => (
                <div className="card" key={r.id}>
                  <span className="startup-badge">{INFRASTRUCTURE_REPORT_STATUS_LABELS[r.status] || r.status}</span>
                  <h3>{infrastructureReportCategoryLabel(r.category)}</h3>
                  <p>{r.description}</p>
                  <p><strong>Location:</strong> {[r.territoryOrCity, r.province].filter(Boolean).join(", ")}</p>
                  {r.adminMessage && <p><strong>Ministry note:</strong> {r.adminMessage}</p>}
                  {r.status === "submitted" && (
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

export default ReportInfrastructureIssue;
