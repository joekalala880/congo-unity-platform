import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listActiveSchools } from "../services/schoolsService";
import { schoolTypeLabel } from "../services/educationTypes";
import "./EducationPlatform.css";

function Education() {
  const [user, setUser] = useState(null);
  const [schools, setSchools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listActiveSchools();
        setSchools(data);
      } catch (err) {
        console.error("Failed to load Education Platform data:", err);
        setError("We couldn't load the Education Platform right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const searchResults = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return [];
    return schools.filter((s) => `${s.name} ${s.city} ${s.province} ${s.programs}`.toLowerCase().includes(term));
  }, [search, schools]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Education Platform</h1>
        <p>Find schools, universities, and technical institutes across the Congo Unity community.</p>
      </div>

      <div className="education-actions">
        {user ? (
          <Link to="/student-portal"><button>My Student Profile</button></Link>
        ) : (
          <Link to="/login"><button>Log In for Your Student Profile</button></Link>
        )}
        <Link to="/education/schools"><button type="button">Browse Schools</button></Link>
        <Link to="/scholarships"><button type="button">Scholarships</button></Link>
        <Link to="/jobs"><button type="button">Internships &amp; Jobs</button></Link>
      </div>

      <div className="education-filters">
        <input
          type="text"
          placeholder="Search schools, universities, or programs…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Education search"
        />
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {search.trim() && !loading && (
        <>
          <h2>Search Results</h2>
          {searchResults.length === 0 ? (
            <p className="education-empty">No matches for "{search.trim()}".</p>
          ) : (
            <div className="cards">
              {searchResults.map((s) => (
                <div className="card" key={s.id}>
                  <span className="education-badge">{schoolTypeLabel(s.schoolType)}</span>
                  <h3>{s.name}</h3>
                  <p>{s.city}, {s.province}</p>
                  <Link to={`/education/schools/${s.id}`}><button type="button">View Details</button></Link>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      <h2>Featured Schools</h2>
      {loading ? (
        <p>Loading…</p>
      ) : schools.length === 0 ? (
        <p className="education-empty">No schools listed yet.</p>
      ) : (
        <div className="cards">
          {schools.slice(0, 4).map((s) => (
            <div className="card" key={s.id}>
              <span className="education-badge">{schoolTypeLabel(s.schoolType)}</span>
              <h3>{s.name}</h3>
              <p>{s.city}, {s.province}</p>
              <Link to={`/education/schools/${s.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}
      <Link to="/education/schools">View all schools →</Link>
    </section>
  );
}

export default Education;
