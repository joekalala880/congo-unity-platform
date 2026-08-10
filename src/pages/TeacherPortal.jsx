import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listMyAssignments } from "../services/teacherAssignmentsService";
import { listRegistrationsForCourse } from "../services/courseRegistrationsService";
import { listAnnouncementsForCourse, postAnnouncement } from "../services/courseAnnouncementsService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

function TeacherPortal() {
  const [user, setUser] = useState(null);
  const [teacherName, setTeacherName] = useState("");
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const [roster, setRoster] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [classLoading, setClassLoading] = useState(false);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [posting, setPosting] = useState(false);

  const loadAssignments = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [profileSnap, assignmentsData] = await Promise.all([
        getDoc(doc(db, "congoleseProfiles", uid)),
        listMyAssignments(uid),
      ]);
      const profile = profileSnap.exists() ? profileSnap.data() : null;
      setTeacherName(profile?.preferredName || [profile?.firstName, profile?.lastName].filter(Boolean).join(" ") || "Teacher");
      setAssignments(assignmentsData);
    } catch (err) {
      console.error("Failed to load teacher assignments:", err);
      setError("We couldn't load your classes right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadAssignments(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [loadAssignments]);

  const openClass = async (assignment) => {
    if (expandedCourseId === assignment.courseId) {
      setExpandedCourseId(null);
      return;
    }
    setExpandedCourseId(assignment.courseId);
    setClassLoading(true);
    try {
      const [rosterData, announcementsData] = await Promise.all([
        listRegistrationsForCourse(assignment.courseId),
        listAnnouncementsForCourse(assignment.courseId),
      ]);
      const rosterWithNames = await Promise.all(
        rosterData.map(async (student) => {
          try {
            const snap = await getDoc(doc(db, "congoleseProfiles", student.studentUserId));
            const profile = snap.exists() ? snap.data() : null;
            const name = profile?.preferredName || [profile?.firstName, profile?.lastName].filter(Boolean).join(" ");
            return { ...student, studentName: name || "Unnamed Student" };
          } catch {
            return { ...student, studentName: "Unnamed Student" };
          }
        })
      );
      setRoster(rosterWithNames);
      setAnnouncements(announcementsData);
    } catch (err) {
      console.error("Failed to load class details:", err);
      setError("We couldn't load this class. Please try again.");
    } finally {
      setClassLoading(false);
    }
  };

  const submitAnnouncement = async (assignment, e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setPosting(true);
    try {
      await postAnnouncement(
        { uid: user.uid, name: teacherName },
        { courseId: assignment.courseId, courseName: assignment.courseName },
        { title: title.trim(), message: message.trim() }
      );
      setTitle("");
      setMessage("");
      const announcementsData = await listAnnouncementsForCourse(assignment.courseId);
      setAnnouncements(announcementsData);
    } catch (err) {
      console.error("Failed to post announcement:", err);
      setError("Couldn't post this announcement. Please try again.");
    } finally {
      setPosting(false);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Teacher Portal</h1>
          <p>Please log in to view your classes.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Teacher Portal</h1>
        <p>{teacherName ? `Welcome, ${teacherName}.` : ""} View your assigned classes, student rosters, and post announcements.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : assignments.length === 0 ? (
        <div className="card">
          <h3>No classes assigned yet</h3>
          <p>Once the Ministry of Education assigns you to a course, it will appear here.</p>
        </div>
      ) : (
        <div className="admcrisis-list">
          {assignments.map((assignment) => (
            <div className="admcrisis-row" key={assignment.id}>
              <div className="admcrisis-row-inline">
                <div className="admcrisis-row-title">
                  <strong>{assignment.courseName}</strong>
                  <span>{assignment.schoolName}</span>
                </div>
                <button type="button" onClick={() => openClass(assignment)}>
                  {expandedCourseId === assignment.courseId ? "Hide" : "View Class"}
                </button>
              </div>

              {expandedCourseId === assignment.courseId && (
                <div>
                  {classLoading ? (
                    <p>Loading…</p>
                  ) : (
                    <>
                      <h3>Student Roster ({roster.length})</h3>
                      {roster.length === 0 ? (
                        <p className="admcrisis-empty">No students registered yet.</p>
                      ) : (
                        <ul>
                          {roster.map((student) => (
                            <li key={student.id}>{student.studentName}</li>
                          ))}
                        </ul>
                      )}

                      <h3>Announcements</h3>
                      {announcements.length === 0 ? (
                        <p className="admcrisis-empty">No announcements posted yet.</p>
                      ) : (
                        announcements.map((a) => (
                          <div className="crisisform-mylist-row" key={a.id}>
                            <strong>{a.title}</strong>
                            <p>{a.message}</p>
                          </div>
                        ))
                      )}

                      <form className="register-form crisisform" onSubmit={(e) => submitAnnouncement(assignment, e)}>
                        <label><span>Title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
                        <label><span>Message</span><input value={message} onChange={(e) => setMessage(e.target.value)} /></label>
                        <div className="crisisform-actions">
                          <button type="submit" disabled={posting}>{posting ? "Posting…" : "Post Announcement"}</button>
                        </div>
                      </form>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default TeacherPortal;
