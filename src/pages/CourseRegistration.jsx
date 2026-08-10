import { useCallback, useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listActiveCourses } from "../services/coursesService";
import { dropCourse, listMyRegistrations, registerForCourse } from "../services/courseRegistrationsService";
import { listActiveSchools } from "../services/schoolsService";
import { COURSE_REGISTRATION_STATUS_LABELS } from "../services/educationTypes";
import "./CrisisForms.css";
import "./EducationPlatform.css";

function CourseRegistration() {
  const [user, setUser] = useState(null);
  const [courses, setCourses] = useState([]);
  const [schools, setSchools] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [schoolFilter, setSchoolFilter] = useState("all");
  const [busyId, setBusyId] = useState(null);

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    try {
      const [coursesData, schoolsData, registrationsData] = await Promise.all([
        listActiveCourses(),
        listActiveSchools(),
        listMyRegistrations(uid),
      ]);
      setCourses(coursesData);
      setSchools(schoolsData);
      setRegistrations(registrationsData);
    } catch (err) {
      console.error("Failed to load courses:", err);
      setError("We couldn't load courses right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) loadAll(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const registeredCourseIds = useMemo(
    () => new Set(registrations.filter((r) => r.status === "registered").map((r) => r.courseId)),
    [registrations]
  );

  const filteredCourses = useMemo(() => {
    if (schoolFilter === "all") return courses;
    return courses.filter((c) => c.schoolId === schoolFilter);
  }, [courses, schoolFilter]);

  const register = async (course) => {
    setError("");
    setSuccessMessage("");
    setBusyId(course.id);
    try {
      await registerForCourse(user, course);
      setSuccessMessage(`Registered for ${course.name}.`);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to register for course:", err);
      setError(err.message || "Couldn't register for this course. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const drop = async (courseId) => {
    if (!window.confirm("Drop this course?")) return;
    setBusyId(courseId);
    try {
      await dropCourse(courseId, user.uid);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to drop course:", err);
      setError("Couldn't drop this course. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Course Registration</h1>
          <p>Please log in to register for courses.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Course Registration</h1>
        <p>Register for courses offered by schools in the directory.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {successMessage && <p className="register-form__success" role="status">{successMessage}</p>}

      <div className="education-filters">
        <select value={schoolFilter} onChange={(e) => setSchoolFilter(e.target.value)} aria-label="Filter by school">
          <option value="all">All Schools</option>
          {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filteredCourses.length === 0 ? (
        <p className="education-empty">No courses available yet.</p>
      ) : (
        <div className="cards">
          {filteredCourses.map((course) => (
            <div className="card" key={course.id}>
              <h3>{course.name}</h3>
              <p><strong>School:</strong> {course.schoolName}</p>
              {course.description && <p>{course.description}</p>}
              {course.capacity > 0 && <p><strong>Capacity:</strong> {course.capacity}</p>}
              {registeredCourseIds.has(course.id) ? (
                <button type="button" disabled={busyId === course.id} onClick={() => drop(course.id)}>
                  {busyId === course.id ? "Dropping…" : "Drop Course"}
                </button>
              ) : (
                <button type="button" disabled={busyId === course.id} onClick={() => register(course)}>
                  {busyId === course.id ? "Registering…" : "Register"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="crisisform-mylist">
        <h2>My Courses</h2>
        {registrations.length === 0 ? (
          <p>You haven't registered for any courses yet.</p>
        ) : (
          registrations.map((reg) => (
            <div className="crisisform-mylist-row" key={reg.id}>
              <div className="crisisform-mylist-title">
                <strong>{reg.courseName}</strong>
                <span>{COURSE_REGISTRATION_STATUS_LABELS[reg.status] || reg.status}</span>
              </div>
              <p>{reg.schoolName}</p>
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default CourseRegistration;
