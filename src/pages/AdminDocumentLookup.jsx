import { useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { listMyApplications } from "../services/serviceApplicationsService";
import { LICENSE_CLASSES, SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import { getLicenseDisplayStatus, listMyLicenses, maskLicenseNumber } from "../services/driverLicensesService";
// Same admin list/detail visual language as the rest of /admin — reusing
// rather than introducing a fifth admin stylesheet.
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// Read-only lookup — this page never issues, approves, revokes, or edits
// anything. Every "manage" action stays on the existing admin pages
// (/admin/service-applications/:id, /admin/driver-licenses/:licenseNumber)
// that already enforce admin-only issuance/revocation with a required
// reason; this just gets an admin TO the right document faster when a
// citizen calls in asking about their records.
function AdminDocumentLookup() {
  const [term, setTerm] = useState("");
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [matches, setMatches] = useState([]);
  const [selected, setSelected] = useState(null);
  const [applications, setApplications] = useState([]);
  const [licenses, setLicenses] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const search = async (e) => {
    e.preventDefault();
    if (!term.trim()) return;

    setSearching(true);
    setError("");
    setSelected(null);
    setMatches([]);

    try {
      // Same "fetch the collection, filter client-side" pattern
      // AdminServiceApplications.jsx already uses for its own profile
      // lookups — there's no free-text search index, and admin reads of
      // the full congoleseProfiles collection are already an established,
      // audited pattern (see firestore.rules: isAdmin() first-clause read).
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = term.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 20);
      setMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const selectCitizen = async (profile) => {
    setSelected(profile);
    setLoadingDetail(true);
    setError("");
    try {
      const [apps, myLicenses] = await Promise.all([
        listMyApplications(profile.userId),
        listMyLicenses(profile.userId),
      ]);
      setApplications(apps);
      setLicenses(myLicenses);
    } catch (err) {
      console.error("Failed to load this citizen's documents:", err);
      setError("Couldn't load this citizen's documents. Please try again.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const approvedBirthCertificate = applications.find((a) => a.serviceType === "birth_certificate" && a.status === "approved");
  const approvedPassport = applications.find((a) => a.serviceType === "passport" && a.status === "approved" && !a.supersededBy);
  const currentLicense = licenses[0] || null;

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Document Lookup</h1>
        <p>Search for a citizen to view their government-services documents and lifecycle. Read-only — issuance and revocation stay on their own admin pages.</p>
      </div>

      <form className="admapp-filters" onSubmit={search}>
        <input
          type="text"
          placeholder="Search by name, email, Citizen ID, or member number…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          aria-label="Search citizens"
        />
        <button
          type="submit"
          disabled={searching}
          style={{ background: "#d9a441", color: "#0d0d0d", border: "none", borderRadius: 8, padding: "10px 20px", fontSize: 14, fontWeight: "bold", cursor: "pointer" }}
        >
          {searching ? "Searching…" : "Search"}
        </button>
      </form>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {matches.length > 0 && !selected && (
        <div className="admapp-list">
          {matches.map((p) => (
            <button type="button" key={p.id} className="admapp-row" onClick={() => selectCitizen(p)} style={{ width: "100%", textAlign: "left", cursor: "pointer" }}>
              <div className="admapp-row-title">
                <strong>{p.firstName} {p.lastName}</strong>
              </div>
              <p className="admapp-row-meta">{p.citizenId || "No Citizen ID yet"} · {p.email}</p>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <>
          <button type="button" className="admdet-back" onClick={() => setSelected(null)}>← Back to search results</button>

          <div className="admdet-header">
            <div>
              <h1>{selected.firstName} {selected.lastName}</h1>
              <p>{selected.citizenId || "—"} · {selected.email}</p>
            </div>
          </div>

          {loadingDetail ? (
            <p className="admapp-empty">Loading…</p>
          ) : (
            <div className="admdet-grid">
              <div className="admdet-card">
                <h4>Birth Certificate</h4>
                {approvedBirthCertificate ? (
                  <>
                    <p className="admdet-note-line">Approved {formatDate(approvedBirthCertificate.reviewedAt)}</p>
                    <Link to={`/admin/service-applications/${approvedBirthCertificate.id}`} className="admdet-note-line admdet-note-info">View application →</Link>
                  </>
                ) : (
                  <p className="admdet-empty">No approved birth certificate on file.</p>
                )}
              </div>

              <div className="admdet-card">
                <h4>Passport</h4>
                {approvedPassport ? (
                  <>
                    {approvedPassport.issuedExpirationDate ? (
                      <>
                        <p className="admdet-note-line">Issued {approvedPassport.issuedIssueDate}</p>
                        <p className="admdet-note-line">Expires {approvedPassport.issuedExpirationDate}</p>
                      </>
                    ) : (
                      <p className="admdet-note-line">Approved {formatDate(approvedPassport.reviewedAt)}</p>
                    )}
                    <Link to={`/admin/service-applications/${approvedPassport.id}`} className="admdet-note-line admdet-note-info">View application →</Link>
                  </>
                ) : (
                  <p className="admdet-empty">No approved passport on file.</p>
                )}
              </div>

              <div className="admdet-card">
                <h4>Driver's License</h4>
                {currentLicense ? (
                  <>
                    <p className="admdet-note-line">
                      {maskLicenseNumber(currentLicense.licenseNumber)} · {LICENSE_CLASSES.find((c) => c.value === currentLicense.licenseClass)?.label || currentLicense.licenseClass}
                    </p>
                    <p className="admdet-note-line">Status: {getLicenseDisplayStatus(currentLicense).label} · Expires {currentLicense.expirationDate}</p>
                    <Link to={`/admin/driver-licenses/${currentLicense.id}`} className="admdet-note-line admdet-note-info">View license →</Link>
                  </>
                ) : (
                  <p className="admdet-empty">No driver's license on file.</p>
                )}
              </div>
            </div>
          )}

          {!loadingDetail && (
            <div className="admdet-card">
              <h4>All Applications ({applications.length})</h4>
              {applications.length === 0 ? (
                <p className="admdet-empty">No applications on file.</p>
              ) : (
                <div className="admapp-list">
                  {applications.map((app) => (
                    <Link to={`/admin/service-applications/${app.id}`} className="admapp-row" key={app.id}>
                      <div className="admapp-row-title">
                        <strong>{SERVICE_TYPES[app.serviceType]?.label || app.serviceType}</strong>
                        <span className={`admapp-badge admapp-badge-${statusBadgeSuffix(app.status)}`}>
                          {STATUS_LABELS[app.status] || app.status}
                        </span>
                      </div>
                      <p className="admapp-row-meta">Updated {formatDate(app.updatedAt)}{app.supersededBy ? " · Superseded" : ""}</p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default AdminDocumentLookup;
