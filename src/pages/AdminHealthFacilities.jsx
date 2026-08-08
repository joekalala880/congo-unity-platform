import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { logHealthAdminAction } from "../services/healthAuditLogService";
import {
  createHospital,
  listAllHospitals,
  setHospitalStatus,
  updateHospital,
} from "../services/hospitalsService";
import { FACILITY_TYPES, facilityTypeLabel } from "../services/healthTypes";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  name: "",
  facilityType: FACILITY_TYPES[0].value,
  province: "",
  city: "",
  services: "",
  phone: "",
  email: "",
  address: "",
  operatingHours: "",
  emergencyAvailable: false,
};

function AdminHealthFacilities() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [facilities, setFacilities] = useState([]);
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
      const data = await listAllHospitals();
      setFacilities(data);
    } catch (err) {
      console.error("Failed to load facilities:", err);
      setError("We couldn't load facilities right now. Please try again.");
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
    const { name, value, type, checked } = e.target;
    setFields((prev) => ({ ...prev, [name]: type === "checkbox" ? checked : value }));
  };

  const startEditing = (facility) => {
    setEditingId(facility.id);
    setFields({
      name: facility.name || "",
      facilityType: facility.facilityType || FACILITY_TYPES[0].value,
      province: facility.province || "",
      city: facility.city || "",
      services: facility.services || "",
      phone: facility.phone || "",
      email: facility.email || "",
      address: facility.address || "",
      operatingHours: facility.operatingHours || "",
      emergencyAvailable: !!facility.emergencyAvailable,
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
        await updateHospital(editingId, fields);
        await logHealthAdminAction(staff, { action: "facility_updated", targetType: "hospital", targetId: editingId });
      } else {
        const id = await createHospital(staff, fields);
        await logHealthAdminAction(staff, { action: "facility_created", targetType: "hospital", targetId: id });
      }
      cancelEditing();
      await loadAll();
    } catch (err) {
      console.error("Failed to save facility:", err);
      setError("Couldn't save this facility. Please try again.");
    }
  };

  const toggleActive = async (facility) => {
    setBusyId(facility.id);
    try {
      const newStatus = facility.status === "active" ? "inactive" : "active";
      await setHospitalStatus(facility.id, newStatus);
      await logHealthAdminAction(staff, {
        action: newStatus === "active" ? "facility_activated" : "facility_deactivated",
        targetType: "hospital",
        targetId: facility.id,
      });
      await loadAll();
    } catch (err) {
      console.error("Failed to update facility status:", err);
      setError("Couldn't update this facility. Please try again.");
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

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Hospital &amp; Facility Registry Administration</h1>
        <p>Add and manage public hospitals, private hospitals, clinics, health centers, and specialized treatment centers.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={submit}>
        <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>Facility Type</span>
          <select name="facilityType" value={fields.facilityType} onChange={handleChange}>
            {FACILITY_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </label>

        <label><span>Province</span><input name="province" value={fields.province} onChange={handleChange} /></label>
        <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>

        <label className="crisisform-full"><span>Services</span><input name="services" value={fields.services} onChange={handleChange} placeholder="e.g. Emergency care, maternity, surgery" /></label>
        <label className="crisisform-full"><span>Address</span><input name="address" value={fields.address} onChange={handleChange} /></label>

        <label><span>Phone</span><input name="phone" value={fields.phone} onChange={handleChange} /></label>
        <label><span>Email</span><input name="email" value={fields.email} onChange={handleChange} /></label>

        <label><span>Operating Hours</span><input name="operatingHours" value={fields.operatingHours} onChange={handleChange} placeholder="e.g. 24/7" /></label>
        <label className="crisisform-checkbox"><input type="checkbox" name="emergencyAvailable" checked={fields.emergencyAvailable} onChange={handleChange} /><span>Emergency services available</span></label>

        <div className="crisisform-actions">
          <button type="submit">{editingId ? "Save Changes" : "Add Facility"}</button>
          {editingId && <button type="button" onClick={cancelEditing}>Cancel</button>}
        </div>
      </form>

      {loading ? (
        <p>Loading…</p>
      ) : facilities.length === 0 ? (
        <p className="admcrisis-empty">No facilities yet.</p>
      ) : (
        <div className="admcrisis-list">
          {facilities.map((facility) => (
            <div className="admcrisis-row" key={facility.id}>
              <div className="admcrisis-row-inline">
                <div className="admcrisis-row-title">
                  <strong>{facility.name}</strong>
                  <span>{facilityTypeLabel(facility.facilityType)} · {facility.city}, {facility.province}</span>
                </div>
                <span className={facility.status === "active" ? "admcrisis-badge admcrisis-badge-approved" : "admcrisis-badge admcrisis-badge-closed"}>
                  {facility.status === "active" ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="admcrisis-row-actions">
                <button type="button" onClick={() => startEditing(facility)}>Edit</button>
                <button type="button" disabled={busyId === facility.id} onClick={() => toggleActive(facility)}>
                  {facility.status === "active" ? "Deactivate" : "Activate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminHealthFacilities;
