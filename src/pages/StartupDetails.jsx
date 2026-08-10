import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getStartup } from "../services/startupsService";
import { stageLabel } from "../services/startupTypes";
import ReportContentButton from "../components/ReportContentButton";
import "./StartupHubPlatform.css";

function StartupDetails() {
  const { id } = useParams();
  const [startup, setStartup] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getStartup(id);
        setStartup(data);
      } catch (err) {
        console.error("Failed to load startup:", err);
        setError("We couldn't load this startup. It may not exist or isn't public.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (error || !startup) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Startup not found</h3>
          <p>{error || "This startup doesn't exist or isn't public."}</p>
          <Link to="/startups"><button type="button">Back to Startup Hub</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <span className="startup-badge">{stageLabel(startup.stage)}</span>
        <h1>{startup.name}</h1>
        <p>{startup.tagline}</p>
      </div>

      <div className="card">
        <p>{startup.description}</p>
        <p><strong>Industry:</strong> {startup.industry}</p>
        <p><strong>Location:</strong> {startup.city}{startup.city && startup.province ? ", " : ""}{startup.province}</p>
        {startup.website && <p><a href={startup.website} target="_blank" rel="noopener noreferrer">Visit Website</a></p>}

        {startup.founders?.length > 0 && (
          <>
            <h3>Founders</h3>
            <ul>
              {startup.founders.map((founder, i) => (
                <li key={i}>
                  {founder.name}{founder.role && ` — ${founder.role}`}
                  {founder.linkedinUrl && (
                    <> · <a href={founder.linkedinUrl} target="_blank" rel="noopener noreferrer">LinkedIn</a></>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <ReportContentButton targetType="startup" targetId={id} targetTitle={startup.name} />

      <Link to="/startups"><button type="button">Back to Startup Hub</button></Link>
    </section>
  );
}

export default StartupDetails;
