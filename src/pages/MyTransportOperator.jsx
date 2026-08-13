import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  listMyTransportOperators,
  registerTransportOperator,
  updateMyTransportOperator,
} from "../services/transportOperatorsService";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { TRANSPORT_OPERATOR_TYPES, VERIFICATION_STATUS_LABELS, transportOperatorTypeLabel } from "../services/infrastructureV9Types";
import "./CrisisForms.css";

const EMPTY_FIELDS = {
  operatorType: "bus_company", name: "", description: "", province: DRC_PROVINCES[0], city: "",
  businessRegistrationNumber: "", contactPhone: "", contactEmail: "",
};

function MyTransportOperator() {
  const [user, setUser] = useState(null);
  const [operators, setOperators] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const load = useCallback(async (uid) => {
    setLoading(true);
    try {
      setOperators(await listMyTransportOperators(uid));
    } catch (err) {
      console.error("Failed to load your transport operators:", err);
      setError("We couldn't load your operators right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) load(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [load]);

  const handleChange = (e) => setFields((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const startEditing = (operator) => {
    setEditingId(operator.id);
    setFields({
      operatorType: operator.operatorType, name: operator.name, description: operator.description || "",
      province: operator.province, city: operator.city || "", businessRegistrationNumber: operator.businessRegistrationNumber || "",
      contactPhone: operator.contactPhone || "", contactEmail: operator.contactEmail || "",
    });
    setShowForm(true);
  };

  const resetForm = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
    setShowForm(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim()) {
      setError("Operator name is required.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      if (editingId) {
        await updateMyTransportOperator(editingId, fields);
        setSuccessMessage("Operator updated.");
      } else {
        await registerTransportOperator(user, fields);
        setSuccessMessage("Operator registered. Transport Ministry staff will review it.");
      }
      resetForm();
      await load(user.uid);
    } catch (err) {
      console.error("Failed to save transport operator:", err);
      setError(err.message || "Couldn't save this operator. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header"><h1>My Transport Operator</h1></div>
        <p>Please log in to register a transport operator.</p>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Transport Operator</h1>
        <p>Register your bus, taxi, logistics, freight, ferry, or rail operation for Transport Ministry verification.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <button type="button" onClick={() => (showForm ? resetForm() : setShowForm(true))}>
        {showForm ? "Cancel" : "Register New Operator"}
      </button>

      {showForm && (
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Type</span>
            <select name="operatorType" value={fields.operatorType} onChange={handleChange}>
              {TRANSPORT_OPERATOR_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input name="name" value={fields.name} onChange={handleChange} required /></label>
          <label><span>Province</span>
            <select name="province" value={fields.province} onChange={handleChange}>
              {DRC_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label><span>City</span><input name="city" value={fields.city} onChange={handleChange} /></label>
          <label><span>Business Registration Number (optional)</span><input name="businessRegistrationNumber" value={fields.businessRegistrationNumber} onChange={handleChange} placeholder="If you have a registered business" /></label>
          <label><span>Contact Phone</span><input name="contactPhone" value={fields.contactPhone} onChange={handleChange} /></label>
          <label><span>Contact Email</span><input name="contactEmail" value={fields.contactEmail} onChange={handleChange} /></label>
          <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
          <div className="crisisform-actions">
            <button type="submit" disabled={isSubmitting}>{isSubmitting ? "Saving…" : editingId ? "Save Changes" : "Register"}</button>
          </div>
        </form>
      )}

      <h2>My Operators</h2>
      {loading ? (
        <p>Loading…</p>
      ) : operators.length === 0 ? (
        <div className="card"><p>You haven't registered a transport operator yet.</p></div>
      ) : (
        <div className="cards">
          {operators.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{transportOperatorTypeLabel(o.operatorType)}</span>
              <span className="startup-badge">{VERIFICATION_STATUS_LABELS[o.verificationStatus]}</span>
              <h3>{o.name}</h3>
              <p>{o.description}</p>
              {o.reviewNotes && <p><strong>Ministry note:</strong> {o.reviewNotes}</p>}
              <button type="button" onClick={() => startEditing(o)}>Edit</button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default MyTransportOperator;
