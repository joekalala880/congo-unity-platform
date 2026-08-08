import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { logEducationAdminAction } from "../services/educationAuditLogService";
import { createSchool, listAllSchools, setSchoolStatus, updateSchool } from "../services/schoolsService";
import { SCHOOL_TYPES, schoolTypeLabel } from "../services/educationTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  name: "",
  schoolType: SCHOOL_TYPES[0].value,
  province: "",
  city: "",
  address: "",
  principalName: "",
  phone: "",
  email: "",
  programs: "",
};

function AdminSchools() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [schools, setSchools] = useState([]);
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
      const data = await listAllSchools();
      setSchools(data);
    } catch (err) {
      console.error("Failed to load schools:", err);
      setError("We couldn't load schools right now. Please try again.");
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
    setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const startEditing = (school) => {
    setEditingId(school.id);
    setFields({
      name: school.name || "",
      schoolType: school.schoolType || SCHOOL_TYPES[0].value,
      province: school.province || "",
      city: school.city || "",
      address: school.address || "",
      principalName: school.principalName || "",
      phone: school.phone || "",
      email: school.email || "",
      programs: school.programs || "",
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim() || !fields.province.trim() || !fields.city.trim()) {
      setError("Name, province, and city are required.");
      return;
    }
    setError("");
    try {
      if (editingId) {
        await updateSchool(editingId, fields);
        await logEducationAdminAction(staff, { action: "school_updated", targetType: "school", targetId: editingId });
      } else {
        const id = await createSchool(staff, fields);
        await logEducationAdminAction(staff, { action: "school_created", targetType: "school", targetId: id });
      }
      cancelEditing();
      await loadAll();
    } catch (err) {
      console.error("Failed to save school:", err);
      setError("Couldn't save this school. Please try again.");
    }
  };

  const toggleActive = async (school) => {
    setBusyId(school.id);
    try {
      const newStatus = school.status === "active" ? "inactive" : "active";
      await setSchoolStatus(school.id, newStatus);
      await logEducationAdminAction(staff, {
        action: newStatus === "active" ? "school_activated" : "school_deactivated",
        targetType: "school",
        targetId: school.id,
      });
      await loadAll();
    } catch (err) {
      console.error("Failed to update school status:", err);
      setError("Couldn't update this school. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (ministryLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (ministryCode !== "education" && !isAdmin) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Ministry of Education staff.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>School Registry Administration</h1>
        <p>Add and manage public schools, private schools, universities, colleges, and technical institutes.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={submit}>
        <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>School Type</span>
          <select name="schoolType" value={fields.schoolType} onChange={handleChange}>
            {SCHOOL_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>
        <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Programs</span><input name="programs" value={fields.programs} onChange={handleChange} placeholder="e.g. Science, humanities, vocational training" /></label>
        <label className="crisisform-full"><span>Address</span><input name="address" value={fields.address} onChange={handleChange} /></label>

        <label><span>Principal</span><input name="principalName" value={fields.principalName} onChange={handleChange} /></label>
        <label><span>Phone</span><input name="phone" value={fields.phone} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Email</span><input name="email" value={fields.email} onChange={handleChange} /></label>

        <div className="crisisform-actions">
          <button type="submit">{editingId ? "Save Changes" : "Add School"}</button>
          {editingId && <button type="button" onClick={cancelEditing}>Cancel</button>}
        </div>
      </form>

      {loading ? (
        <p>Loading…</p>
      ) : schools.length === 0 ? (
        <p className="admcrisis-empty">No schools yet.</p>
      ) : (
        <div className="admcrisis-list">
          {schools.map((school) => (
            <div className="admcrisis-row" key={school.id}>
              <div className="admcrisis-row-inline">
                <div className="admcrisis-row-title">
                  <strong>{school.name}</strong>
                  <span>{schoolTypeLabel(school.schoolType)} · {school.city}, {school.province}</span>
                </div>
                <span className={school.status === "active" ? "admcrisis-badge admcrisis-badge-approved" : "admcrisis-badge admcrisis-badge-closed"}>
                  {school.status === "active" ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="admcrisis-row-actions">
                <button type="button" onClick={() => startEditing(school)}>Edit</button>
                <button type="button" disabled={busyId === school.id} onClick={() => toggleActive(school)}>
                  {school.status === "active" ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminSchools;
