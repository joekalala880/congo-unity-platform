import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getMyStudentProfile, saveMyStudentProfile } from "../services/studentProfileService";
import { listActiveSchools } from "../services/schoolsService";
import { GRADE_LEVELS } from "../services/educationTypes";
import "./CrisisForms.css";

function StudentPortal() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [schools, setSchools] = useState([]);

  const [schoolId, setSchoolId] = useState("");
  const [schoolName, setSchoolName] = useState("");
  const [gradeLevel, setGradeLevel] = useState(GRADE_LEVELS[0]);
  const [guardianName, setGuardianName] = useState("");
  const [guardianContact, setGuardianContact] = useState("");

  const loadProfile = useCallback(async (uid) => {
    setLoading(true);
    try {
      const [profile, schoolsData] = await Promise.all([getMyStudentProfile(uid), listActiveSchools()]);
      setSchools(schoolsData);
      if (profile) {
        setSchoolId(profile.schoolId || "");
        setSchoolName(profile.schoolName || "");
        setGradeLevel(profile.gradeLevel || GRADE_LEVELS[0]);
        setGuardianName(profile.guardianName || "");
        setGuardianContact(profile.guardianContact || "");
      }
    } catch (err) {
      console.error("Failed to load student profile:", err);
      setError("We couldn't load your student profile. Please try again.");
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

  const handleSchoolChange = (e) => {
    const value = e.target.value;
    const school = schools.find((s) => s.id === value);
    setSchoolId(value);
    setSchoolName(school?.name || "");
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");

    setIsSaving(true);
    try {
      await saveMyStudentProfile(user.uid, {
        schoolId,
        schoolName,
        gradeLevel,
        guardianName: guardianName.trim(),
        guardianContact: guardianContact.trim(),
      });
      setSuccessMessage("Student profile saved.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to save student profile:", err);
      setError(err.message || "Couldn't save your student profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>My Student Profile</h1>
          <p>Please log in to view your student profile.</p>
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
        <h1>My Student Profile</h1>
        <p>Only you (and platform administrators, for support purposes) can see this information.</p>
      </div>

      <div className="crisisform-mylist-actions">
        <Link to="/education/courses"><button type="button">Register for Courses</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label><span>School</span>
          <select value={schoolId} onChange={handleSchoolChange}>
            <option value="">Not affiliated / not listed</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label><span>Grade Level</span>
          <select value={gradeLevel} onChange={(e) => setGradeLevel(e.target.value)}>
            {GRADE_LEVELS.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>

        <label><span>Guardian Name</span><input value={guardianName} onChange={(e) => setGuardianName(e.target.value)} /></label>
        <label><span>Guardian Contact</span><input value={guardianContact} onChange={(e) => setGuardianContact(e.target.value)} placeholder="Phone or email" /></label>

        <div className="crisisform-actions">
          <button type="submit" disabled={isSaving}>{isSaving ? "Saving…" : "Save Student Profile"}</button>
        </div>
      </form>
    </section>
  );
}

export default StudentPortal;
