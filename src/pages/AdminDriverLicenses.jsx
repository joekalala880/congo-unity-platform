import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getLicenseDisplayStatus, listAllLicenses } from "../services/driverLicensesService";
import { LICENSE_CLASSES } from "../services/serviceApplicationTypes";
// Same list-page look as /admin/service-applications — reusing the
// "admapp-" prefixed styles rather than duplicating a near-identical
// stylesheet for a second admin table.
import "./AdminServiceApplications.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// getLicenseDisplayStatus() (shared with IdentityDashboard/DocumentWallet)
// derives expiring_soon/expired client-side for an otherwise-active
// license — same rule everywhere.

const STATUS_FILTERS = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "expiring_soon", label: "Expiring Soon" },
  { value: "expired", label: "Expired" },
  { value: "suspended", label: "Suspended" },
  { value: "revoked", label: "Revoked" },
  { value: "replaced", label: "Replaced" },
];

function RowSkeleton() {
  return (
    <div className="admapp-row">
      <div className="admapp-skeleton" style={{ width: "40%", height: 16 }} />
      <div className="admapp-skeleton" style={{ width: "60%", height: 12, marginTop: 8 }} />
    </div>
  );
}

function AdminDriverLicenses() {
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        setLicenses(await listAllLicenses());
      } catch (err) {
        console.error("Failed to load driver's licenses:", err);
        setError("We couldn't load licenses right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = licenses.filter((license) => {
    const status = getLicenseDisplayStatus(license).key;
    if (statusFilter !== "all" && status !== statusFilter) return false;

    if (search.trim()) {
      const term = search.trim().toLowerCase();
      const haystack = [license.holderFullName, license.licenseNumber, license.citizenId]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(term)) return false;
    }

    return true;
  });

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Driver's Licenses</h1>
        <p>Search, filter, and manage issued Congo Unity driver's licenses.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admapp-filters">
        <input
          type="text"
          placeholder="Search by name, license #, Citizen ID…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search licenses"
        />

        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
          {STATUS_FILTERS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="admapp-list">
          <RowSkeleton />
          <RowSkeleton />
        </div>
      ) : filtered.length === 0 ? (
        <div className="admapp-empty">
          <p>No licenses match your filters.</p>
        </div>
      ) : (
        <>
          <p className="admapp-count">{filtered.length} license{filtered.length === 1 ? "" : "s"}</p>

          <div className="admapp-list">
            {filtered.map((license) => {
              const status = getLicenseDisplayStatus(license);
              return (
                <Link to={`/admin/driver-licenses/${license.id}`} className="admapp-row" key={license.id}>
                  <div className="admapp-row-title">
                    <strong>{license.holderFullName || "—"}</strong>
                    <span className={`admapp-badge admapp-badge-license-${status.key}`}>
                      {status.label}
                    </span>
                  </div>
                  <p className="admapp-row-meta">
                    {license.licenseNumber} · {LICENSE_CLASSES.find((c) => c.value === license.licenseClass)?.label || license.licenseClass}
                    {license.citizenId && ` · ${license.citizenId}`}
                  </p>
                  <p className="admapp-row-meta">Issued {formatDate(license.issueDate)} · Expires {formatDate(license.expirationDate)}</p>
                </Link>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default AdminDriverLicenses;
