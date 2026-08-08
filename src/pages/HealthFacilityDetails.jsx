import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getHospital } from "../services/hospitalsService";
import { facilityTypeLabel } from "../services/healthTypes";
import "./HealthPlatform.css";

function HealthFacilityDetails() {
  const { id } = useParams();
  const [facility, setFacility] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getHospital(id);
        setFacility(data);
      } catch (err) {
        console.error("Failed to load facility:", err);
        setError("We couldn't load this facility. It may not exist.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (error || !facility) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Facility not found</h3>
          <p>{error || "This facility doesn't exist."}</p>
          <Link to="/health/facilities"><button type="button">Back to Facilities</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        {facility.emergencyAvailable && <span className="health-badge health-badge-emergency">Emergency Available</span>}
        <span className="health-badge">{facilityTypeLabel(facility.facilityType)}</span>
        <h1>{facility.name}</h1>
      </div>

      <div className="card">
        <p><strong>Location:</strong> {facility.city}, {facility.province}</p>
        {facility.address && <p><strong>Address:</strong> {facility.address}</p>}
        {facility.services && <p><strong>Services:</strong> {facility.services}</p>}
        {facility.phone && <p><strong>Phone:</strong> {facility.phone}</p>}
        {facility.email && <p><strong>Email:</strong> {facility.email}</p>}
        {facility.operatingHours && <p><strong>Operating Hours:</strong> {facility.operatingHours}</p>}
      </div>

      <Link to="/health/facilities"><button type="button">Back to Facilities</button></Link>
    </section>
  );
}

export default HealthFacilityDetails;
