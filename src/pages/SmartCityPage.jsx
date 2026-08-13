import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { listPublicInfrastructureRecords } from "../services/infrastructureRecordsService";
import { listPublicInfrastructureProjects } from "../services/infrastructureProjectsService";
import { listActiveInfrastructureAlerts } from "../services/infrastructureAlertsService";
import { listPublicTransportOperators } from "../services/transportOperatorsService";
import { listActiveEnvironmentResources } from "../services/environmentResourcesService";
import { listAllWaterResources } from "../services/waterResourcesService";
import {
  infrastructureTypeLabel, PROJECT_STAGE_LABELS,
} from "../services/infrastructureV9Types";
import "./Crisis.css";

// One aggregation page per province — Phase 18 (Smart City Portal) and
// Phase 19 (Province Infrastructure Pages) are the same shape (a province-
// or city-scoped overview of infrastructure/transport/water/environment/
// alerts), so this is a single page rather than two near-duplicates.
// Reuses every existing V8.0/V9.0 service client-side filtered — no
// duplicate province records, no separate per-province data store.
function SmartCityPage() {
  const { provinceName } = useParams();
  const [records, setRecords] = useState([]);
  const [projects, setProjects] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [operators, setOperators] = useState([]);
  const [environmentResources, setEnvironmentResources] = useState([]);
  const [waterResources, setWaterResources] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [recordData, projectData, alertData, operatorData, envData, waterData] = await Promise.all([
          listPublicInfrastructureRecords(),
          listPublicInfrastructureProjects(),
          listActiveInfrastructureAlerts(),
          listPublicTransportOperators(),
          listActiveEnvironmentResources(),
          listAllWaterResources(),
        ]);
        setRecords(recordData);
        setProjects(projectData);
        setAlerts(alertData);
        setOperators(operatorData);
        setEnvironmentResources(envData);
        setWaterResources(waterData);
      } catch (err) {
        console.error("Failed to load Smart City data:", err);
        setError("We couldn't load this province's information right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, [provinceName]);

  const matchesProvince = useMemo(
    () => (item) => (item.province || "").toLowerCase() === provinceName.toLowerCase(),
    [provinceName]
  );

  const provinceRecords = useMemo(() => records.filter(matchesProvince), [records, matchesProvince]);
  const provinceProjects = useMemo(() => projects.filter(matchesProvince), [projects, matchesProvince]);
  const provinceAlerts = useMemo(() => alerts.filter(matchesProvince), [alerts, matchesProvince]);
  const provinceOperators = useMemo(() => operators.filter(matchesProvince), [operators, matchesProvince]);
  const provinceEnvironment = useMemo(() => environmentResources.filter(matchesProvince), [environmentResources, matchesProvince]);
  const provinceWater = useMemo(() => waterResources.filter(matchesProvince), [waterResources, matchesProvince]);

  const recordsByType = useMemo(() => {
    const counts = {};
    provinceRecords.forEach((r) => { counts[r.infrastructureType] = (counts[r.infrastructureType] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]);
  }, [provinceRecords]);

  if (!DRC_PROVINCES.includes(provinceName)) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Province not found</h3>
          <p>"{provinceName}" isn't a recognized DRC province.</p>
          <Link to="/infrastructure"><button type="button">Back to Infrastructure Registry</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>{provinceName} — Smart City / Province Overview</h1>
        <p>Infrastructure, transportation, water, environment, and active alerts for {provinceName}.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : (
        <>
          <div className="admcrisis-stats">
            <div className="admcrisis-stat"><span>{provinceRecords.length}</span>Infrastructure Records</div>
            <div className="admcrisis-stat"><span>{provinceProjects.length}</span>Active Projects</div>
            <div className="admcrisis-stat"><span>{provinceOperators.length}</span>Transport Operators</div>
            <div className="admcrisis-stat"><span>{provinceWater.length}</span>Water Facilities</div>
            <div className="admcrisis-stat"><span>{provinceAlerts.length}</span>Active Alerts</div>
          </div>

          {recordsByType.length > 0 && (
            <div className="card">
              <h3>Infrastructure by Type</h3>
              {recordsByType.map(([type, count]) => (
                <p key={type}>{infrastructureTypeLabel(type)}: {count}</p>
              ))}
            </div>
          )}

          {provinceAlerts.length > 0 && (
            <div className="card">
              <h3>Active Alerts</h3>
              {provinceAlerts.map((a) => <p key={a.id}><strong>{a.title}</strong> — {a.description}</p>)}
            </div>
          )}

          <div className="card">
            <p>More for {provinceName}:</p>
            <Link to="/infrastructure"><button type="button">Full Infrastructure Registry</button></Link>
            <Link to="/transport"><button type="button">Public Transportation Portal</button></Link>
            <Link to="/environment"><button type="button">Environment Portal</button></Link>
            <Link to={`/jobs?category=Agriculture`}><button type="button">Jobs</button></Link>
          </div>

          <h2>Infrastructure Projects</h2>
          {provinceProjects.length === 0 ? (
            <p className="admcrisis-empty">No published projects for this province yet.</p>
          ) : (
            <div className="cards">
              {provinceProjects.map((p) => (
                <div className="card" key={p.id}>
                  <h3>{p.name}</h3>
                  <p>{PROJECT_STAGE_LABELS[p.stage]} · {p.progressPercentage}%</p>
                </div>
              ))}
            </div>
          )}

          <h2>Transport Operators</h2>
          {provinceOperators.length === 0 ? (
            <p className="admcrisis-empty">No verified transport operators for this province yet.</p>
          ) : (
            <div className="cards">
              {provinceOperators.map((o) => (
                <div className="card" key={o.id}><h3>{o.name}</h3></div>
              ))}
            </div>
          )}

          <h2>Environment &amp; Water</h2>
          {provinceEnvironment.length === 0 && provinceWater.length === 0 ? (
            <p className="admcrisis-empty">No environment or water resources listed for this province yet.</p>
          ) : (
            <div className="cards">
              {provinceEnvironment.map((e) => <div className="card" key={e.id}><h3>{e.name}</h3></div>)}
              {provinceWater.map((w) => <div className="card" key={w.id}><h3>{w.name}</h3></div>)}
            </div>
          )}
        </>
      )}
    </section>
  );
}

export default SmartCityPage;
