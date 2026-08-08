import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getSchool } from "../services/schoolsService";
import { schoolTypeLabel } from "../services/educationTypes";
import "./EducationPlatform.css";

function SchoolDetails() {
  const { id } = useParams();
  const [school, setSchool] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getSchool(id);
        setSchool(data);
      } catch (err) {
        console.error("Failed to load school:", err);
        setError("We couldn't load this school. It may not exist.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (error || !school) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>School not found</h3>
          <p>{error || "This school doesn't exist."}</p>
          <Link to="/education/schools"><button type="button">Back to Schools</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <span className="education-badge">{schoolTypeLabel(school.schoolType)}</span>
        <h1>{school.name}</h1>
      </div>

      <div className="card">
        <p><strong>Location:</strong> {school.city}, {school.province}</p>
        {school.address && <p><strong>Address:</strong> {school.address}</p>}
        {school.principalName && <p><strong>Principal:</strong> {school.principalName}</p>}
        {school.programs && <p><strong>Programs:</strong> {school.programs}</p>}
        {school.phone && <p><strong>Phone:</strong> {school.phone}</p>}
        {school.email && <p><strong>Email:</strong> {school.email}</p>}
      </div>

      <Link to="/education/schools"><button type="button">Back to Schools</button></Link>
    </section>
  );
}

export default SchoolDetails;
