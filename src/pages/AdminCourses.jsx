import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { logEducationAdminAction } from "../services/educationAuditLogService";
import { createCourse, listAllCourses, setCourseStatus, updateCourse } from "../services/coursesService";
import { listActiveSchools } from "../services/schoolsService";
import {
  assignTeacherToCourse,
  listAssignmentsForCourse,
  setAssignmentStatus,
} from "../services/teacherAssignmentsService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = { name: "", schoolId: "", schoolName: "", description: "", capacity: 0 };

function AdminCourses() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [courses, setCourses] = useState([]);
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState(null);

  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  const [expandedCourseId, setExpandedCourseId] = useState(null);
  const [courseAssignments, setCourseAssignments] = useState([]);
  const [teacherSearch, setTeacherSearch] = useState("");
  const [teacherMatches, setTeacherMatches] = useState([]);
  const [searchingTeacher, setSearchingTeacher] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [coursesData, schoolsData] = await Promise.all([listAllCourses(), listActiveSchools()]);
      setCourses(coursesData);
      setSchools(schoolsData);
    } catch (err) {
      console.error("Failed to load courses:", err);
      setError("We couldn't load courses right now. Please try again.");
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
    if (name === "schoolId") {
      const school = schools.find((s) => s.id === value);
      setFields((prev) => ({ ...prev, schoolId: value, schoolName: school?.name || "" }));
    } else if (name === "capacity") {
      setFields((prev) => ({ ...prev, capacity: Math.max(0, parseInt(value, 10) || 0) }));
    } else {
      setFields((prev) => ({ ...prev, [name]: value }));
    }
  };

  const startEditing = (course) => {
    setEditingId(course.id);
    setFields({
      name: course.name || "",
      schoolId: course.schoolId || "",
      schoolName: course.schoolName || "",
      description: course.description || "",
      capacity: course.capacity || 0,
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim() || !fields.schoolId) {
      setError("Name and school are required.");
      return;
    }
    setError("");
    try {
      if (editingId) {
        await updateCourse(editingId, fields);
        await logEducationAdminAction(staff, { action: "course_updated", targetType: "course", targetId: editingId });
      } else {
        const id = await createCourse(staff, fields);
        await logEducationAdminAction(staff, { action: "course_created", targetType: "course", targetId: id });
      }
      cancelEditing();
      await loadAll();
    } catch (err) {
      console.error("Failed to save course:", err);
      setError("Couldn't save this course. Please try again.");
    }
  };

  const toggleActive = async (course) => {
    setBusyId(course.id);
    try {
      const newStatus = course.status === "active" ? "inactive" : "active";
      await setCourseStatus(course.id, newStatus);
      await logEducationAdminAction(staff, {
        action: newStatus === "active" ? "course_activated" : "course_deactivated",
        targetType: "course",
        targetId: course.id,
      });
      await loadAll();
    } catch (err) {
      console.error("Failed to update course status:", err);
      setError("Couldn't update this course. Please try again.");
    } finally {
      setBusyId(null);
    }
  };

  const openAssignments = async (course) => {
    if (expandedCourseId === course.id) {
      setExpandedCourseId(null);
      return;
    }
    setExpandedCourseId(course.id);
    setTeacherSearch("");
    setTeacherMatches([]);
    try {
      const data = await listAssignmentsForCourse(course.id);
      setCourseAssignments(data);
    } catch (err) {
      console.error("Failed to load teacher assignments:", err);
      setError("Couldn't load teacher assignments for this course.");
    }
  };

  const searchTeachers = async (e) => {
    e.preventDefault();
    if (!teacherSearch.trim()) return;
    setSearchingTeacher(true);
    setTeacherMatches([]);
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = teacherSearch.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.email, p.firstName, p.lastName, p.citizenId]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 10);
      setTeacherMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearchingTeacher(false);
    }
  };

  const assignTeacher = async (course, profile) => {
    try {
      const teacherName = profile.preferredName || [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email;
      await assignTeacherToCourse(staff, { teacherUserId: profile.id, teacherName, course });
      await logEducationAdminAction(staff, { action: "teacher_assigned", targetType: "course", targetId: course.id, details: teacherName });
      setTeacherMatches([]);
      setTeacherSearch("");
      const data = await listAssignmentsForCourse(course.id);
      setCourseAssignments(data);
    } catch (err) {
      console.error("Failed to assign teacher:", err);
      setError("Couldn't assign this teacher. Please try again.");
    }
  };

  const toggleAssignment = async (course, assignment) => {
    try {
      const newStatus = assignment.status === "active" ? "inactive" : "active";
      await setAssignmentStatus(course.id, assignment.teacherUserId, newStatus);
      await logEducationAdminAction(staff, {
        action: newStatus === "active" ? "teacher_reactivated" : "teacher_unassigned",
        targetType: "course",
        targetId: course.id,
        details: assignment.teacherName,
      });
      const data = await listAssignmentsForCourse(course.id);
      setCourseAssignments(data);
    } catch (err) {
      console.error("Failed to update teacher assignment:", err);
      setError("Couldn't update this assignment. Please try again.");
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
        <h1>Course Registration Administration</h1>
        <p>Add and manage courses offered by registered schools.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <form className="register-form crisisform" onSubmit={submit}>
        <label><span>Course Name</span><input name="name" value={fields.name} onChange={handleChange} /></label>
        <label><span>School</span>
          <select name="schoolId" value={fields.schoolId} onChange={handleChange}>
            <option value="">Select a school…</option>
            {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>

        <label className="crisisform-full"><span>Description</span><textarea name="description" value={fields.description} onChange={handleChange} /></label>
        <label><span>Capacity (0 = unlimited)</span><input type="number" min="0" name="capacity" value={fields.capacity} onChange={handleChange} /></label>

        <div className="crisisform-actions">
          <button type="submit">{editingId ? "Save Changes" : "Add Course"}</button>
          {editingId && <button type="button" onClick={cancelEditing}>Cancel</button>}
        </div>
      </form>

      {loading ? (
        <p>Loading…</p>
      ) : courses.length === 0 ? (
        <p className="admcrisis-empty">No courses yet.</p>
      ) : (
        <div className="admcrisis-list">
          {courses.map((course) => (
            <div className="admcrisis-row" key={course.id}>
              <div className="admcrisis-row-inline">
                <div className="admcrisis-row-title">
                  <strong>{course.name}</strong>
                  <span>{course.schoolName}</span>
                </div>
                <span className={course.status === "active" ? "admcrisis-badge admcrisis-badge-approved" : "admcrisis-badge admcrisis-badge-closed"}>
                  {course.status === "active" ? "Active" : "Inactive"}
                </span>
              </div>
              <div className="admcrisis-row-actions">
                <button type="button" onClick={() => startEditing(course)}>Edit</button>
                <button type="button" disabled={busyId === course.id} onClick={() => toggleActive(course)}>
                  {course.status === "active" ? "Deactivate" : "Activate"}
                </button>
                <button type="button" onClick={() => openAssignments(course)}>
                  {expandedCourseId === course.id ? "Hide Teachers" : "Manage Teachers"}
                </button>
              </div>

              {expandedCourseId === course.id && (
                <div>
                  {courseAssignments.length === 0 ? (
                    <p className="admcrisis-empty">No teacher assigned yet.</p>
                  ) : (
                    courseAssignments.map((assignment) => (
                      <div className="admcrisis-row-inline" key={assignment.id}>
                        <span>{assignment.teacherName} — {assignment.status === "active" ? "Active" : "Inactive"}</span>
                        <button type="button" onClick={() => toggleAssignment(course, assignment)}>
                          {assignment.status === "active" ? "Unassign" : "Reactivate"}
                        </button>
                      </div>
                    ))
                  )}

                  <form className="admcrisis-row-actions" onSubmit={searchTeachers}>
                    <input
                      type="text"
                      placeholder="Search by name, email, or citizen ID…"
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                    />
                    <button type="submit" disabled={searchingTeacher}>{searchingTeacher ? "Searching…" : "Search"}</button>
                  </form>

                  {teacherMatches.map((profile) => (
                    <div className="admcrisis-row-inline" key={profile.id}>
                      <span>{[profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email}</span>
                      <button type="button" onClick={() => assignTeacher(course, profile)}>Assign as Teacher</button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminCourses;
