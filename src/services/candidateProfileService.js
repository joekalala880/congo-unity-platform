import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "candidateProfiles";

// Doc ID == the candidate's own uid, same one-to-one pattern as
// congoleseProfiles/patientProfiles/studentProfiles. Strictly self+admin
// readable per firestore.rules — never automatically shared with an
// employer, even one reviewing this candidate's job application.
export async function getMyCandidateProfile(uid) {
  const snap = await getDoc(doc(db, COLLECTION, uid));
  return snap.exists() ? snap.data() : null;
}

export async function saveMyCandidateProfile(uid, fields) {
  await setDoc(doc(db, COLLECTION, uid), {
    headline: fields.headline || "",
    summary: fields.summary || "",
    skills: fields.skills || "",
    experience: fields.experience || "",
    education: fields.education || "",
    languages: fields.languages || "",
    certifications: fields.certifications || "",
    portfolioUrl: fields.portfolioUrl || "",
    githubUrl: fields.githubUrl || "",
    linkedinUrl: fields.linkedinUrl || "",
    resumeUrl: fields.resumeUrl || "",
    updatedAt: serverTimestamp(),
  });
}
