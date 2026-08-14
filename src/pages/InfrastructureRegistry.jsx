import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { DRC_PROVINCES } from "../services/drcProvinces";
import { listPublicInfrastructureRecords } from "../services/infrastructureRecordsService";
import { listActiveInfrastructureAlerts } from "../services/infrastructureAlertsService";
import {
  INFRASTRUCTURE_TYPES, INFRASTRUCTURE_STATUS_LABELS, infrastructureTypeLabel,
  infrastructureReportCategoryLabel, SEVERITY_LABELS,
} from "../services/infrastructureV9Types";
import ReportContentButton from "../components/ReportContentButton";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";

// Doubles as the Phase 3 "Public Infrastructure Map" — a safe, filterable
// directory rather than a real interactive map (the codebase has no map
// library or lat/lng convention anywhere; see waterResources' free-text
// `coordinates` field for the established precedent this follows) — and
// as the entry point for the Roads/Airports/Ports/Railway/Utilities
// "portals" (Phases 6/12/13/14/15/17), which are all just this same
// directory pre-filtered by infrastructureType rather than near-duplicate
// pages.
function InfrastructureRegistry() {
  usePageMeta({
    title: "Infrastructure Registry",
    description: "Public infrastructure records, projects, and alerts across the Democratic Republic of the Congo.",
    path: "/infrastructure",
  });
  const [searchParams, setSearchParams] = useSearchParams();
  const [records, setRecords] = useState([]);
  const [alerts, setAlerts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [type, setType] = useState(searchParams.get("type") || "");
  const [status, setStatus] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [recordData, alertData] = await Promise.all([
          listPublicInfrastructureRecords(),
          listActiveInfrastructureAlerts(),
        ]);
        setRecords(recordData);
        setAlerts(alertData);
      } catch (err) {
        console.error("Failed to load Infrastructure Registry:", err);
        setError("We couldn't load the infrastructure registry right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => {
    if (type) setSearchParams({ type }, { replace: true });
    else setSearchParams({}, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type]);

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (type && r.infrastructureType !== type) return false;
      if (status && r.operationalStatus !== status) return false;
      if (province.trim() && !(r.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${r.name} ${r.city} ${r.responsibleAuthority}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [records, type, status, province, search]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>National Infrastructure Registry</h1>
        <p>Explore roads, bridges, airports, ports, hospitals, schools, and public facilities across the DRC.</p>
      </div>

      <div className="card">
        <h3>Browse by Province (Smart City Overview)</h3>
        <div className="admcrisis-row-actions">
          {DRC_PROVINCES.map((p) => (
            <Link key={p} to={`/smart-city/${encodeURIComponent(p)}`}><button type="button">{p}</button></Link>
          ))}
        </div>
      </div>

      {alerts.length > 0 && (
        <div className="card">
          <h3>Active Infrastructure Alerts</h3>
          {alerts.map((a) => (
            <p key={a.id}>
              <strong>{infrastructureReportCategoryLabel(a.category)}</strong> — {a.title}
              {a.province && ` (${a.province})`} · {SEVERITY_LABELS[a.severity]} severity
            </p>
          ))}
        </div>
      )}

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name, city, authority…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search infrastructure" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={type} onChange={(e) => setType(e.target.value)} aria-label="Filter by type">
          <option value="">All Types</option>
          {INFRASTRUCTURE_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
          <option value="">All Statuses</option>
          {Object.entries(INFRASTRUCTURE_STATUS_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No infrastructure records match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((r) => (
            <div className="card" key={r.id}>
              <span className="startup-badge">{infrastructureTypeLabel(r.infrastructureType)}</span>
              <h3>{r.name}</h3>
              <p><strong>Location:</strong> {[r.city, r.territory, r.province].filter(Boolean).join(", ") || "Not specified"}</p>
              <p><strong>Status:</strong> {INFRASTRUCTURE_STATUS_LABELS[r.operationalStatus]}</p>
              {r.description && <p>{r.description}</p>}
              {r.responsibleAuthority && <p><strong>Responsible Authority:</strong> {r.responsibleAuthority}</p>}
              {r.constructionDate && <p><strong>Construction Date:</strong> {r.constructionDate}</p>}
              {!r.sensitiveLocation && r.coordinates && <p><strong>Coordinates:</strong> {r.coordinates}</p>}
              <ReportContentButton targetType="infrastructureRecord" targetId={r.id} targetTitle={r.name} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default InfrastructureRegistry;
