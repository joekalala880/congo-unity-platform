import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import useUserRole from "../hooks/useUserRole";
import { listAllAppointments, upcomingAppointments } from "../services/appointmentsService";
// Reuses the existing admin list-page visual language rather than
// introducing a fifth admin stylesheet.
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";

const PENDING_REVIEW_STATUSES = ["submitted", "under_review", "more_information_required"];

// The Embassy & Government Portal's landing page — the gov-staff-facing
// counterpart to AdminDashboard.jsx (which stays isAdmin()-only and keeps
// its full site-wide admin tool list). This page is what an embassy
// officer/supervisor who is NOT a full admin actually lands on, since
// AdminDashboard's route is still ProtectedAdmin-gated. Deliberately just a
// navigation hub + one glanceable pending-queue number — the real analytics
// breakdown already exists at /admin/government-services
// (AdminGovernmentServicesOverview.jsx), reused rather than duplicated here.
function EmbassyDashboard() {
  const { role, isEmbassyOfficer, isEmbassySupervisor, isAdmin, isGovSupervisorOrAdmin } = useUserRole();
  const [pendingCount, setPendingCount] = useState(null);
  const [upcomingCount, setUpcomingCount] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [appsSnap, appointments] = await Promise.all([
          getDocs(collection(db, "serviceApplications")),
          listAllAppointments(),
        ]);
        const pending = appsSnap.docs
          .map((d) => d.data())
          .filter((a) => PENDING_REVIEW_STATUSES.includes(a.status)).length;
        setPendingCount(pending);
        setUpcomingCount(upcomingAppointments(appointments).length);
      } catch (err) {
        console.error("Failed to load Embassy Dashboard stats:", err);
        setError("Couldn't load stats right now.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const roleLabel = isAdmin
    ? "Admin"
    : isEmbassySupervisor
    ? "Embassy Supervisor"
    : isEmbassyOfficer
    ? "Embassy Officer"
    : role || "Staff";

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Embassy Portal</h1>
        <p>Signed in as {roleLabel}. Manage citizen applications, appointments, and government announcements.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admdet-grid" style={{ marginBottom: 32 }}>
        <div className="admdet-card">
          <h4>Pending Review Queue</h4>
          <p style={{ fontSize: 32, color: "#d9a441", margin: "8px 0" }}>{loading ? "…" : pendingCount}</p>
          <Link to="/admin/service-applications" className="admdet-note-line admdet-note-info">Review applications →</Link>
        </div>
        <div className="admdet-card">
          <h4>Upcoming Appointments</h4>
          <p style={{ fontSize: 32, color: "#d9a441", margin: "8px 0" }}>{loading ? "…" : upcomingCount}</p>
          <Link to="/admin/appointments" className="admdet-note-line admdet-note-info">Manage appointments →</Link>
        </div>
      </div>

      <h3 className="admapt-section-title" style={{ color: "#d9a441", marginBottom: 14 }}>Tools</h3>
      <div className="admapp-list">
        <Link to="/admin/document-lookup" className="admapp-row">
          <div className="admapp-row-title"><strong>Citizen Lookup &amp; Document Verification</strong></div>
          <p className="admapp-row-meta">Search for a citizen and view their approved documents. Full public verification stays on the existing QR-code /verify pages — not duplicated here.</p>
        </Link>
        <Link to="/admin/service-applications" className="admapp-row">
          <div className="admapp-row-title"><strong>Application Review Center</strong></div>
          <p className="admapp-row-meta">Pending Birth Certificate, Passport, and Driver's License applications.</p>
        </Link>
        <Link to="/admin/appointments" className="admapp-row">
          <div className="admapp-row-title"><strong>Appointment Management</strong></div>
          <p className="admapp-row-meta">Schedule, reschedule, and manage consular appointments.</p>
        </Link>
        <Link to="/admin/driver-licenses" className="admapp-row">
          <div className="admapp-row-title"><strong>Driver's Licenses</strong></div>
          <p className="admapp-row-meta">Issued licenses{isGovSupervisorOrAdmin ? " — suspend, revoke, or reactivate." : " (view only — suspend/revoke requires a supervisor)."}</p>
        </Link>
        <Link to="/admin/announcements" className="admapp-row">
          <div className="admapp-row-title"><strong>Government Announcements</strong></div>
          <p className="admapp-row-meta">{isGovSupervisorOrAdmin ? "Publish and manage public announcements." : "View published announcements (publishing requires a supervisor)."}</p>
        </Link>
        <Link to="/admin/government-services" className="admapp-row">
          <div className="admapp-row-title"><strong>Analytics</strong></div>
          <p className="admapp-row-meta">Government services totals and pending-review breakdown.</p>
        </Link>
      </div>

      {/* Citizen identity verification (approve/reject a registration,
          /verify-citizens) is deliberately NOT linked here or widened to
          gov staff — it writes directly to congoleseProfiles.status, which
          stays isAdmin()-only in firestore.rules. Every other widening in
          this pass was scoped to government-services collections
          specifically (serviceApplications, driverLicenses, appointments,
          governmentAnnouncements); citizen verification is a different,
          platform-wide privilege that's out of scope for embassy staff. */}
    </div>
  );
}

export default EmbassyDashboard;
