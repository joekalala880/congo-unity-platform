import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import { listAllSchools } from "../services/schoolsService";
import { listAllCourses } from "../services/coursesService";
import { listAllRegistrations } from "../services/courseRegistrationsService";
import { listAllAssignments } from "../services/teacherAssignmentsService";
import "./AdminCrisis.css";

function EducationMinistryDashboard() {
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin } = useUserRole();
  const [schools, setSchools] = useState([]);
  const [courses, setCourses] = useState([]);
  const [registrations, setRegistrations] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [schoolsData, coursesData, registrationsData, assignmentsData] = await Promise.all([
        listAllSchools(),
        listAllCourses(),
        listAllRegistrations(),
        listAllAssignments(),
      ]);
      setSchools(schoolsData);
      setCourses(coursesData);
      setRegistrations(registrationsData);
      setAssignments(assignmentsData);
    } catch (err) {
      console.error("Failed to load Education Ministry Dashboard:", err);
      setError("We couldn't load the dashboard right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const activeSchools = schools.filter((s) => s.status === "active");
  const activeCourses = courses.filter((c) => c.status === "active");
  const activeRegistrations = registrations.filter((r) => r.status === "registered");
  const activeTeachers = new Set(assignments.filter((a) => a.status === "active").map((a) => a.teacherUserId));

  const schoolsByProvince = useMemo(() => {
    const counts = {};
    activeSchools.forEach((s) => {
      const key = s.province || "Unspecified";
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [activeSchools]);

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
        <h1>Ministry of Education Dashboard</h1>
        <p>National overview of registered schools, courses, enrollment, and teaching staff.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{activeSchools.length}</span>Active Schools</div>
            <div className="admcrisis-stat"><span>{activeCourses.length}</span>Active Courses</div>
            <div className="admcrisis-stat"><span>{activeRegistrations.length}</span>Course Registrations</div>
            <div className="admcrisis-stat"><span>{activeTeachers.size}</span>Active Teachers</div>
          </div>

          <div className="admcrisis-section">
            <h2>Schools by Province</h2>
            {schoolsByProvince.length === 0 ? (
              <p className="admcrisis-empty">No active schools yet.</p>
            ) : (
              <div className="admcrisis-list">
                {schoolsByProvince.map(([province, count]) => (
                  <div className="admcrisis-row-inline" key={province}>
                    <span>{province}</span>
                    <span>{count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="admcrisis-section">
            <h2>Quick Actions</h2>
            <div className="admcrisis-row-actions">
              <Link to="/admin/education/schools"><button type="button">Manage Schools</button></Link>
              <Link to="/admin/education/courses"><button type="button">Manage Courses &amp; Teachers</button></Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

export default EducationMinistryDashboard;
