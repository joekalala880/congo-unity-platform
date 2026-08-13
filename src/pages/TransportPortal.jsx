import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listPublicTransportOperators } from "../services/transportOperatorsService";
import { listActiveTransportRoutes } from "../services/transportRoutesService";
import {
  TRANSPORT_OPERATOR_TYPES, TRANSPORT_MODE_LABELS, transportOperatorTypeLabel,
} from "../services/infrastructureV9Types";
import ReportContentButton from "../components/ReportContentButton";
import "./Crisis.css";

// Public Transportation Portal (Phase 7) + Transport Operator directory
// (Phase 8) + the transportation-specific slice of Ports/Railway (Phases
// 13/14) — routes/operators for buses/minibuses/rail/ferries/taxis in one
// page, since they're all the same underlying data shape filtered by mode.
function TransportPortal() {
  const [operators, setOperators] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState("");
  const [operatorType, setOperatorType] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [operatorData, routeData] = await Promise.all([
          listPublicTransportOperators(),
          listActiveTransportRoutes(),
        ]);
        setOperators(operatorData);
        setRoutes(routeData);
      } catch (err) {
        console.error("Failed to load Transport Portal:", err);
        setError("We couldn't load public transportation right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filteredRoutes = useMemo(() => routes.filter((r) => !mode || r.mode === mode), [routes, mode]);
  const filteredOperators = useMemo(() => operators.filter((o) => !operatorType || o.operatorType === operatorType), [operators, operatorType]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Public Transportation Portal</h1>
        <p>Buses, minibuses, rail, ferries, and taxi organizations across the DRC.</p>
      </div>

      <div className="card">
        <p>Run a transport operation? Register your company for Transport Ministry verification.</p>
        <Link to="/transport/operators/mine"><button type="button">Register / Manage My Operator</button></Link>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <h2>Routes</h2>
      <div className="crisiscenter-filters">
        <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label="Filter by mode">
          <option value="">All Modes</option>
          {Object.entries(TRANSPORT_MODE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filteredRoutes.length === 0 ? (
        <div className="card"><p>No routes listed yet.</p></div>
      ) : (
        <div className="cards">
          {filteredRoutes.map((r) => (
            <div className="card" key={r.id}>
              <span className="startup-badge">{TRANSPORT_MODE_LABELS[r.mode]}</span>
              {!r.scheduleVerified && <span className="startup-badge">Schedule Not Verified</span>}
              <h3>{r.routeName}</h3>
              <p><strong>Route:</strong> {r.origin || "—"} → {r.destination || "—"}</p>
              {r.stops?.length > 0 && <p><strong>Stops:</strong> {r.stops.join(", ")}</p>}
              {r.scheduleInfo && <p><strong>Schedule:</strong> {r.scheduleInfo}</p>}
              {r.contactInfo && <p><strong>Contact:</strong> {r.contactInfo}</p>}
              {r.province && <p><strong>Province:</strong> {r.province}</p>}
            </div>
          ))}
        </div>
      )}

      <h2>Transport Operators</h2>
      <div className="crisiscenter-filters">
        <select value={operatorType} onChange={(e) => setOperatorType(e.target.value)} aria-label="Filter by operator type">
          <option value="">All Types</option>
          {TRANSPORT_OPERATOR_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filteredOperators.length === 0 ? (
        <div className="card"><p>No verified operators listed yet.</p></div>
      ) : (
        <div className="cards">
          {filteredOperators.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{transportOperatorTypeLabel(o.operatorType)}</span>
              <span className="startup-badge">Verified</span>
              <h3>{o.name}</h3>
              {o.description && <p>{o.description}</p>}
              <p><strong>Location:</strong> {[o.city, o.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {o.contactPhone && <p><strong>Phone:</strong> {o.contactPhone}</p>}
              {o.contactEmail && <p><strong>Email:</strong> {o.contactEmail}</p>}
              <ReportContentButton targetType="transportOperator" targetId={o.id} targetTitle={o.name} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default TransportPortal;
