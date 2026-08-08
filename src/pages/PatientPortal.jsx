import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getMyPatientProfile, saveMyPatientProfile } from "../services/patientProfileService";
import { BLOOD_TYPES } from "../services/healthTypes";
import "./CrisisForms.css";
import "./PatientPortal.css";

const MAX_CONTACTS = 5;
const EMPTY_CONTACT = { name: "", relationship: "", phone: "" };

function PatientPortal() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [bloodType, setBloodType] = useState("Unknown");
  const [allergies, setAllergies] = useState("");
  const [chronicConditions, setChronicConditions] = useState("");
  const [emergencyContacts, setEmergencyContacts] = useState([]);

  const loadProfile = useCallback(async (uid) => {
    setLoading(true);
    try {
      const profile = await getMyPatientProfile(uid);
      if (profile) {
        setBloodType(profile.bloodType || "Unknown");
        setAllergies(profile.allergies || "");
        setChronicConditions(profile.chronicConditions || "");
        setEmergencyContacts(profile.emergencyContacts || []);
      }
    } catch (err) {
      console.error("Failed to load health profile:", err);
      setError("We couldn't load your health profile. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadProfile(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [loadProfile]);

  const updateContact = (index, field, value) => {
    setEmergencyContacts((prev) => prev.map((c, i) => (i === index ? { ...c, [field]: value } : c)));
  };

  const addContact = () => {
    if (emergencyContacts.length >= MAX_CONTACTS) return;
    setEmergencyContacts((prev) => [...prev, { ...EMPTY_CONTACT }]);
  };

  const removeContact = (index) => {
    setEmergencyContacts((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    const cleanedContacts = emergencyContacts
      .map((c) => ({ name: c.name.trim(), relationship: c.relationship.trim(), phone: c.phone.trim() }))
      .filter((c) => c.name || c.relationship || c.phone);

    setIsSaving(true);
    try {
      await saveMyPatientProfile(user.uid, {
        bloodType,
        allergies: allergies.trim(),
        chronicConditions: chronicConditions.trim(),
        emergencyContacts: cleanedContacts,
      });
      setEmergencyContacts(cleanedContacts);
      setSuccessMessage("Health profile saved.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to save health profile:", err);
      setError(err.message || "Couldn't save your health profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Health Profile</h1>
          <p>Please log in to view your health profile.</p>
        </div>
      </section>
    );
  }

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Health Profile</h1>
        <p>Only you (and platform administrators, for support purposes) can see this information.</p>
      </div>

      <div className="patientportal-contact-actions">
        <Link to="/health/appointments"><button type="button">Book a Medical Appointment</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label className="crisisform-full"><span>Blood Type</span>
          <select value={bloodType} onChange={(e) => setBloodType(e.target.value)}>
            {BLOOD_TYPES.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
        </label>

        <label className="crisisform-full"><span>Allergies</span><textarea value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="e.g. Penicillin, peanuts" /></label>
        <label className="crisisform-full"><span>Chronic Conditions</span><textarea value={chronicConditions} onChange={(e) => setChronicConditions(e.target.value)} placeholder="e.g. Asthma, diabetes" /></label>

        <div className="crisisform-actions">
          <button type="submit" disabled={isSaving}>{isSaving ? "Saving…" : "Save Health Profile"}</button>
        </div>
      </form>

      <div className="patientportal-contacts">
        <h2>Emergency Contacts</h2>
        <p>Up to {MAX_CONTACTS} people we can list on your behalf in an emergency.</p>

        {emergencyContacts.length === 0 ? (
          <p className="health-empty">No emergency contacts added yet.</p>
        ) : (
          emergencyContacts.map((contact, index) => (
            <div className="patientportal-contact-row" key={index}>
              <input type="text" placeholder="Name" value={contact.name} onChange={(e) => updateContact(index, "name", e.target.value)} />
              <input type="text" placeholder="Relationship" value={contact.relationship} onChange={(e) => updateContact(index, "relationship", e.target.value)} />
              <input type="text" placeholder="Phone" value={contact.phone} onChange={(e) => updateContact(index, "phone", e.target.value)} />
              <button type="button" onClick={() => removeContact(index)}>Remove</button>
            </div>
          ))
        )}

        <div className="patientportal-contact-actions">
          <button type="button" onClick={addContact} disabled={emergencyContacts.length >= MAX_CONTACTS}>Add Contact</button>
          <button type="button" onClick={handleSave} disabled={isSaving}>{isSaving ? "Saving…" : "Save Contacts"}</button>
        </div>
      </div>
    </section>
  );
}

export default PatientPortal;
