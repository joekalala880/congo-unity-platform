import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { logHealthAdminAction } from "../services/healthAuditLogService";
import { listActiveHospitals } from "../services/hospitalsService";
import {
  createHealthProfessional,
  listAllProfessionals,
  setProfessionalStatus,
  setVerificationStatus,
  updateHealthProfessional,
} from "../services/healthProfessionalsService";
import {
  PROFESSION_TYPES,
  VERIFICATION_STATUS_LABELS,
  professionTypeLabel,
  verificationBadgeSuffix,
} from "../services/healthTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";
import "./HealthPlatform.css";

const EMPTY_FIELDS = {
  name: "",
  professionType: PROFESSION_TYPES[0].value,
  licenseNumber: "",
  specialty: "",
  hospitalId: "",
  hospitalName: "",
};

function AdminHealthProfessionals() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [professionals, setProfessionals] = useState([]);
  const [hospitals, setHospitals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [professionalsData, hospitalsData] = await Promise.all([
        listAllProfessionals(),
        listActiveHospitals(),
      ]);
      setProfessionals(professionalsData);
      setHospitals(hospitalsData);
    } catch (err) {
      console.error("Failed to load health professionals:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "hospitalId") {
      const hospital = hospitals.find((h) => h.id === value);
      setFields((prev) => ({ ...prev, hospitalId: value, hospitalName: hospital?.name || "" }));
    } else {
      setFields((prev) => ({ ...prev, [name]: value }));
    }
  };

  const startEditing = (professional) => {
    setEditingId(professional.id);
    setFields({
      name: professional.name || "",
      professionType: professional.professionType || PROFESSION_TYPES[0].value,
      licenseNumber: professional.licenseNumber || "",
      specialty: professional.specialty || "",
      hospitalId: professional.hospitalId || "",
      hospitalName: professional.hospitalName || "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim() || !fields.licenseNumber.trim()) {
      setError("Name and license number are required.");
      return;
    }
    setError("");
    try {
      if (editingId) {
        await updateHealthProfessional(editingId, fields);
        await logHealthAdminAction(staff, { action: "professional_updated", targetType: "healthProfessional", targetId: editingId });
      } else {
        const id = await createHealthProfessional(staff, fields);
        await logHealthAdminAction(staff, { action: "professional_created", targetType: "healthProfessional", targetId: id });
      }
      cancelEditing();
      await loadAll();
    } catch (err) {
      console.error("Failed to save health professional:", err);
      setError("Couldn't save this professional. Please try again.");
    }
  };

  const verify = async (professional) => {
    setBusyId(professional.id);
    try {
      await setVerificationStatus(professional.id, "verified");
      await logHealthAdminAction(staff, { action: "professional_verified", targetType: "healthProfessional", targetId: professional.id });
      await loadAll();
    } catch (err) {
      console.error("Failed to verify professional:", err);
      setError("Couldn't verify this professional. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (professional) => {
    if (!window.confirm(`Reject the license verification for "${professional.name}"?`)) return;
    setBusyId(professional.id);
    try {
      await setVerificationStatus(professional.id, "rejected");
      await logHealthAdminAction(staff, { action: "professional_rejected", targetType: "healthProfessional", targetId: professional.id });
      await loadAll();
    } catch (err) {
      console.error("Failed to reject professional:", err);
      setError("Couldn't reject this professional. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const toggleActive = async (professional) => {
    setBusyId(professional.id);
    try {
      const newStatus = professional.status === "active" ? "inactive" : "active";
      await setProfessionalStatus(professional.id, newStatus);
      await logHealthAdminAction(staff, {
        action: newStatus === "active" ? "professional_activated" : "professional_deactivated",
        targetType: "healthProfessional",
        targetId: professional.id,
      });
      await loadAll();
    } catch (err) {
      console.error("Failed to update professional status:", err);
      setError("Couldn't update this professional. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "health" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Ministry of Health staff.</p>
        </div>
      </section>
    );
  }

  const pending = professionals.filter((p) => p.verificationStatus === "pending");
  const decided = professionals.filter((p) => p.verificationStatus !== "pending");

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Healthcare Professional Registry Administration</h1>
        <p>Add and verify doctors, nurses, pharmacists, dentists, and laboratory staff.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={submit}>
        <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>Profession</span>
          <select name="professionType" value={fields.professionType} onChange={handleChange}>
            {PROFESSION_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        <label><span>License Number</span><input name="licenseNumber" value={fields.licenseNumber} onChange={handleChange} /></label>
        <label><span>Specialty</span><input name="specialty" value={fields.specialty} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Hospital Affiliation (optional)</span>
          <select name="hospitalId" value={fields.hospitalId} onChange={handleChange}>
            <option value="">No affiliation</option>
            {hospitals.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        </label>

        <div className="crisisform-actions">
          <button type="submit">{editingId ? "Save Changes" : "Add Professional"}</button>
          {editingId && <button type="button" onClick={cancelEditing}>Cancel</button>}
        </div>
      </form>

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-section">
            <h2>Pending Verification</h2>
            {pending.length === 0 ? (
              <p className="admcrisis-empty">No professionals pending verification.</p>
            ) : (
              <div className="admcrisis-list">
                {pending.map((p) => (
                  <div className="admcrisis-row" key={p.id}>
                    <div className="admcrisis-row-title">
                      <strong>{p.name}</strong>
                      <span>{professionTypeLabel(p.professionType)} · License {p.licenseNumber} {p.hospitalName && `· ${p.hospitalName}`}</span>
                    </div>
                    <div className="admcrisis-row-actions">
                      <button type="button" onClick={() => startEditing(p)}>Edit</button>
                      <button type="button" disabled={busyId === p.id} onClick={() => verify(p)}>Verify</button>
                      <button type="button" className="admcrisis-reject" disabled={busyId === p.id} onClick={() => reject(p)}>Reject</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Verified / Rejected</h2>
            {decided.length === 0 ? (
              <p className="admcrisis-empty">No decided professionals yet.</p>
            ) : (
              <div className="admcrisis-list">
                {decided.map((p) => (
                  <div className="admcrisis-row" key={p.id}>
                    <div className="admcrisis-row-inline">
                      <div className="admcrisis-row-title">
                        <strong>{p.name}</strong>
                        <span>{professionTypeLabel(p.professionType)} · License {p.licenseNumber}</span>
                      </div>
                      <span className={`health-badge health-badge-${verificationBadgeSuffix(p.verificationStatus)}`}>
                        {VERIFICATION_STATUS_LABELS[p.verificationStatus]}
                      </span>
                    </div>
                    <div className="admcrisis-row-actions">
                      <button type="button" onClick={() => startEditing(p)}>Edit</button>
                      <button type="button" disabled={busyId === p.id} onClick={() => toggleActive(p)}>
                        {p.status === "active" ? "Deactivate" : "Activate"}
                      </button>
                    </div>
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

export default AdminHealthProfessionals;
