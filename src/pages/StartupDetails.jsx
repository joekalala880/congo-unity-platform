import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { getStartup } from "../services/startupsService";
import { stageLabel } from "../services/startupTypes";
import { getPublicFounderSummary, listAcceptedFoundersForStartup } from "../services/startupFounderLinksService";
import ReportContentButton from "../components/ReportContentButton";
import "./StartupHubPlatform.css";

function StartupDetails() {
  const { id } = useParams();
  const [startup, setStartup] = useState(null);
  const [linkedFounders, setLinkedFounders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getStartup(id);
        setStartup(data);
        if (data) {
          const links = await listAcceptedFoundersForStartup(id);
          const summaries = await Promise.all(links.map((link) => getPublicFounderSummary(link.founderUserId)));
          setLinkedFounders(summaries.filter(Boolean));
        }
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
        <span className="startup-badge">✓ Verified</span>
        <h1>{startup.name}</h1>
        <p>{startup.tagline}</p>
      </div>

      <div className="card">
        <p>{startup.description}</p>
        <p><strong>Industry:</strong> {startup.industry}</p>
        <p><strong>Location:</strong> {startup.city}{startup.city && startup.province ? ", " : ""}{startup.province}</p>
        {startup.teamSize > 0 && <p><strong>Team Size:</strong> {startup.teamSize}</p>}
        {startup.foundedYear > 0 && <p><strong>Founded:</strong> {startup.foundedYear}</p>}
        {startup.businessRegistrationNumber && <p><strong>Registered Business:</strong> {startup.businessRegistrationNumber}</p>}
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

        {linkedFounders.length > 0 && (
          <>
            <h3>Verified Founder Profiles</h3>
            <ul>
              {linkedFounders.map((f) => (
                <li key={f.uid}>{f.firstName} {f.lastName}</li>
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
