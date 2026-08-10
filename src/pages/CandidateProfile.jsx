import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getMyCandidateProfile, saveMyCandidateProfile } from "../services/candidateProfileService";
import "./CrisisForms.css";

function CandidateProfile() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const [headline, setHeadline] = useState("");
  const [summary, setSummary] = useState("");
  const [skills, setSkills] = useState("");
  const [experience, setExperience] = useState("");
  const [education, setEducation] = useState("");
  const [languages, setLanguages] = useState("");
  const [certifications, setCertifications] = useState("");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [resumeUrl, setResumeUrl] = useState("");

  const loadProfile = useCallback(async (uid) => {
    setLoading(true);
    try {
      const profile = await getMyCandidateProfile(uid);
      if (profile) {
        setHeadline(profile.headline || "");
        setSummary(profile.summary || "");
        setSkills(profile.skills || "");
        setExperience(profile.experience || "");
        setEducation(profile.education || "");
        setLanguages(profile.languages || "");
        setCertifications(profile.certifications || "");
        setPortfolioUrl(profile.portfolioUrl || "");
        setGithubUrl(profile.githubUrl || "");
        setLinkedinUrl(profile.linkedinUrl || "");
        setResumeUrl(profile.resumeUrl || "");
      }
    } catch (err) {
      console.error("Failed to load candidate profile:", err);
      setError("We couldn't load your career profile. Please try again.");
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

  const handleSave = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMessage("");
    setIsSaving(true);
    try {
      await saveMyCandidateProfile(user.uid, {
        headline, summary, skills, experience, education, languages,
        certifications, portfolioUrl, githubUrl, linkedinUrl, resumeUrl,
      });
      setSuccessMessage("Career profile saved.");
      setTimeout(() => setSuccessMessage(""), 4000);
    } catch (err) {
      console.error("Failed to save candidate profile:", err);
      setError(err.message || "Couldn't save your career profile. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Career Profile</h1>
          <p>Please log in to build your career profile.</p>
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
        <h1>Career Profile</h1>
        <p>Only you (and platform administrators, for support purposes) can see this. It is never automatically shared with employers — attach a resume or links directly on individual job applications instead.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <form className="register-form crisisform" onSubmit={handleSave}>
        <label className="crisisform-full"><span>Headline</span><input value={headline} onChange={(e) => setHeadline(e.target.value)} placeholder="e.g. Full-Stack Developer | Kinshasa" /></label>
        <label className="crisisform-full"><span>Summary</span><textarea value={summary} onChange={(e) => setSummary(e.target.value)} /></label>

        <label><span>Skills</span><input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="e.g. React, Firebase, Project Management" /></label>
        <label><span>Languages</span><input value={languages} onChange={(e) => setLanguages(e.target.value)} placeholder="e.g. French, Lingala, English" /></label>

        <label className="crisisform-full"><span>Work Experience</span><textarea value={experience} onChange={(e) => setExperience(e.target.value)} placeholder="Roles, companies, years" /></label>
        <label className="crisisform-full"><span>Education</span><textarea value={education} onChange={(e) => setEducation(e.target.value)} /></label>
        <label className="crisisform-full"><span>Certifications</span><input value={certifications} onChange={(e) => setCertifications(e.target.value)} /></label>

        <label><span>Portfolio URL</span><input value={portfolioUrl} onChange={(e) => setPortfolioUrl(e.target.value)} placeholder="https://…" /></label>
        <label><span>Resume URL</span><input value={resumeUrl} onChange={(e) => setResumeUrl(e.target.value)} placeholder="https://…" /></label>

        <label><span>GitHub</span><input value={githubUrl} onChange={(e) => setGithubUrl(e.target.value)} placeholder="https://github.com/…" /></label>
        <label><span>LinkedIn</span><input value={linkedinUrl} onChange={(e) => setLinkedinUrl(e.target.value)} placeholder="https://linkedin.com/in/…" /></label>

        <div className="crisisform-actions">
          <button type="submit" disabled={isSaving}>{isSaving ? "Saving…" : "Save Career Profile"}</button>
        </div>
      </form>
    </section>
  );
}

export default CandidateProfile;
