import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { auth } from "../firebase";
import useIsAdmin from "../hooks/useIsAdmin";
import useUserRole from "../hooks/useUserRole";
import useMinistryRole from "../hooks/useMinistryRole";
import useRegistryRole from "../hooks/useRegistryRole";
import useNotifications from "../hooks/useNotifications";
import { useLanguage } from "../i18n/useLanguage";
import LanguageSwitcher from "./LanguageSwitcher";

function NavGroup({ label, id, openGroup, setOpenGroup, children }) {
  const isOpen = openGroup === id;

  return (
    <div className="navbar-group">
      <button
        type="button"
        className="navbar-group-toggle"
        aria-expanded={isOpen}
        aria-haspopup="true"
        onClick={() => setOpenGroup(isOpen ? null : id)}
      >
        {label} <span className="navbar-group-caret">{isOpen ? "▲" : "▼"}</span>
      </button>

      {isOpen && (
        <div className="navbar-group-menu" role="menu">
          {children}
        </div>
      )}
    </div>
  );
}

function Navbar() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const { isAdmin } = useIsAdmin();
  // useIsAdmin stays the source of truth for the "Admin" link (unchanged);
  // this is only for the new "Embassy Portal" link so an embassy officer/
  // supervisor who ISN'T a full admin has a way to reach /embassy —
  // AdminDashboard's /admin hub stays isAdmin()-only.
  const { isEmbassyOfficer, isEmbassySupervisor } = useUserRole();
  // Same reasoning as the Embassy Portal link, for the Ministry Portal's
  // separate, orthogonal role axis — a ministry staffer who isn't an admin
  // needs a way to reach /ministry too.
  const { isMinistryStaff } = useMinistryRole();
  // Same reasoning again, for the National Registry Platform's THIRD
  // orthogonal role axis (registryRole) — points to Universal Registry
  // Search, the one entry point every registry role can reach regardless
  // of which specific registry they staff.
  const { isAnyRegistryStaff, isRegistryAdmin } = useRegistryRole();
  const { unreadCount } = useNotifications();
  const { t } = useLanguage();
  const [menuOpen, setMenuOpen] = useState(false);
  const [openGroup, setOpenGroup] = useState(null);
  const navRef = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (navRef.current && !navRef.current.contains(event.target)) {
        setOpenGroup(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const closeMenu = () => {
    setMenuOpen(false);
    setOpenGroup(null);
  };

  const handleLogout = async () => {
    await signOut(auth);
    closeMenu();
    navigate("/login");
  };

  return (
    <nav className="navbar" ref={navRef}>
      <h2>🇨🇩 Congo Unity</h2>

      <button
        className="navbar-toggle"
        onClick={() => setMenuOpen((open) => !open)}
        aria-label="Toggle navigation menu"
        aria-expanded={menuOpen}
      >
        ☰
      </button>

      <div className={`nav-links${menuOpen ? " open" : ""}`}>
        {user === null ? (
          // V12.0 "Public Internet Launch" — a curated, marketing-quality
          // nav for a fully anonymous visitor, instead of the full
          // authenticated mega-menu below (which surfaces dozens of "My
          // X"-adjacent items even to signed-out visitors today). This is
          // presentation only — every one of these routes was already
          // reachable and already publicly-rules-safe before this change;
          // nothing here widens access, it only curates what a first-time
          // visitor sees. Once signed in, the full nav below takes over.
          <>
            <Link to="/" onClick={closeMenu}>{t("nav_home")}</Link>
            <Link to="/government/services" onClick={closeMenu}>Government Services</Link>
            <Link to="/jobs" onClick={closeMenu}>Jobs</Link>
            <Link to="/businesses" onClick={closeMenu}>Businesses</Link>
            <Link to="/education" onClick={closeMenu}>Education</Link>
            <Link to="/health" onClick={closeMenu}>Health Resources</Link>
            <Link to="/agriculture" onClick={closeMenu}>Agriculture</Link>
            <Link to="/infrastructure" onClick={closeMenu}>Infrastructure</Link>
            <Link to="/legal-aid" onClick={closeMenu}>Legal Aid</Link>
            <Link to="/news" onClick={closeMenu}>News</Link>
            <Link to="/events" onClick={closeMenu}>Events</Link>
            <Link to="/about" onClick={closeMenu}>About</Link>
            <Link to="/help" onClick={closeMenu}>Help</Link>
            <Link to="/login" onClick={closeMenu}>{t("nav_login")}</Link>
            <Link to="/register" onClick={closeMenu} className="navbar-cta">{t("nav_register")}</Link>
            <LanguageSwitcher />
          </>
        ) : (
        <>
        <Link to="/" onClick={closeMenu}>{t("nav_home")}</Link>

        <NavGroup label={t("nav_community")} id="community" openGroup={openGroup} setOpenGroup={setOpenGroup}>
          <Link to="/feed" onClick={closeMenu}>Community Feed</Link>
          <Link to="/directory" onClick={closeMenu}>Directory</Link>
          <Link to="/jobs" onClick={closeMenu}>Jobs</Link>
          {user && <Link to="/my-applications" onClick={closeMenu}>My Job Applications</Link>}
          {user && <Link to="/employer/jobs" onClick={closeMenu}>My Job Postings</Link>}
          {user && <Link to="/candidate-profile" onClick={closeMenu}>Career Profile</Link>}
          {user && <Link to="/business-portal" onClick={closeMenu}>Business Owner Portal</Link>}
          <Link to="/startups" onClick={closeMenu}>Startup Hub</Link>
          {user && <Link to="/my-startups" onClick={closeMenu}>My Startups</Link>}
          <Link to="/investment" onClick={closeMenu}>Investment Portal</Link>
          {user && <Link to="/my-investment-opportunities" onClick={closeMenu}>My Investment Opportunities</Link>}
          <Link to="/procurement" onClick={closeMenu}>Procurement Portal</Link>
          {user && <Link to="/my-procurement-interests" onClick={closeMenu}>My Procurement Interests</Link>}
          <Link to="/marketplace" onClick={closeMenu}>Marketplace</Link>
          {user && <Link to="/my-marketplace-listings" onClick={closeMenu}>My Marketplace Listings</Link>}
          <Link to="/agriculture" onClick={closeMenu}>Agriculture Business Hub</Link>
          <Link to="/agriculture/farmers" onClick={closeMenu}>Farmer Directory</Link>
          {user && <Link to="/agriculture/my-farms" onClick={closeMenu}>My Farms</Link>}
          <Link to="/agriculture/cooperatives" onClick={closeMenu}>Cooperatives</Link>
          {user && <Link to="/agriculture/cooperatives/mine" onClick={closeMenu}>My Cooperatives</Link>}
          <Link to="/agriculture/marketplace" onClick={closeMenu}>Agriculture Marketplace</Link>
          <Link to="/agriculture/search" onClick={closeMenu}>Agriculture Search</Link>
          <Link to="/agriculture/alerts" onClick={closeMenu}>Agriculture Alerts</Link>
          {user && <Link to="/agriculture/report-crop-disease" onClick={closeMenu}>Report a Crop Disease</Link>}
          <Link to="/events" onClick={closeMenu}>Events & Meetups</Link>
          {user && <Link to="/my-events" onClick={closeMenu}>My Events</Link>}
          <Link to="/businesses" onClick={closeMenu}>Business Directory</Link>
          {user && <Link to="/my-businesses" onClick={closeMenu}>My Businesses</Link>}
          <Link to="/diaspora" onClick={closeMenu}>Diaspora</Link>
          <Link to="/congo-gallery" onClick={closeMenu}>Gallery</Link>
          <Link to="/east-crisis" onClick={closeMenu}>Crisis</Link>
          <Link to="/crisis" onClick={closeMenu}>Crisis & Emergency Center</Link>
          {user && <Link to="/crisis/report" onClick={closeMenu}>Report a Crisis</Link>}
          <Link to="/crisis/missing-persons" onClick={closeMenu}>Missing Persons</Link>
          <Link to="/crisis/resources" onClick={closeMenu}>Emergency Resources</Link>
          <Link to="/nearby" onClick={closeMenu}>Nearby Services</Link>
          <Link to="/emergency" onClick={closeMenu}>Emergency Mode</Link>
          <Link to="/health" onClick={closeMenu}>Health Platform</Link>
          {user && <Link to="/patient-portal" onClick={closeMenu}>My Health Profile</Link>}
          {user && <Link to="/health/appointments" onClick={closeMenu}>Medical Appointments</Link>}
          <Link to="/education" onClick={closeMenu}>Education Platform</Link>
          {user && <Link to="/student-portal" onClick={closeMenu}>My Student Profile</Link>}
          {user && <Link to="/education/courses" onClick={closeMenu}>Course Registration</Link>}
          {user && <Link to="/teacher-portal" onClick={closeMenu}>Teacher Portal</Link>}
        </NavGroup>

        <NavGroup label={t("nav_government_services")} id="government" openGroup={openGroup} setOpenGroup={setOpenGroup}>
          {user && <Link to="/government/dashboard" onClick={closeMenu}>My Dashboard</Link>}
          <Link to="/government/services" onClick={closeMenu}>Request a Service</Link>
          {user && <Link to="/government/applications" onClick={closeMenu}>My Applications</Link>}
          {user && <Link to="/government/wallet" onClick={closeMenu}>Document Wallet</Link>}
          {isAdmin && <Link to="/government-dashboard" onClick={closeMenu}>National Analytics</Link>}
          <Link to="/government/announcements" onClick={closeMenu}>Government Announcements</Link>
          <Link to="/legal-aid" onClick={closeMenu}>Legal Aid Directory</Link>
          {user && <Link to="/legal-aid/my-listings" onClick={closeMenu}>My Legal Aid Listings</Link>}
          <Link to="/court-directory" onClick={closeMenu}>Court Directory</Link>
          {user && <Link to="/court-directory/staff" onClick={closeMenu}>Court Staff Portal</Link>}
          <Link to="/public-safety" onClick={closeMenu}>Public Safety Directory</Link>
          <Link to="/environment" onClick={closeMenu}>Environment Portal</Link>
          <Link to="/environment/water-resources" onClick={closeMenu}>Water Resources</Link>
        </NavGroup>

        <NavGroup label={t("nav_infrastructure")} id="infrastructure" openGroup={openGroup} setOpenGroup={setOpenGroup}>
          <Link to="/infrastructure" onClick={closeMenu}>Infrastructure Registry</Link>
          <Link to="/infrastructure/projects" onClick={closeMenu}>Infrastructure Projects</Link>
          {user && <Link to="/infrastructure/report" onClick={closeMenu}>Report an Infrastructure Issue</Link>}
          <Link to="/infrastructure/utilities" onClick={closeMenu}>Electricity, Water &amp; Telecom Providers</Link>
          <Link to="/transport" onClick={closeMenu}>Public Transportation Portal</Link>
          {user && <Link to="/transport/operators/mine" onClick={closeMenu}>My Transport Operator</Link>}
        </NavGroup>

        {user && (
          <NavGroup label={t("nav_digital_identity")} id="identity" openGroup={openGroup} setOpenGroup={setOpenGroup}>
            <Link to="/identity" onClick={closeMenu}>Identity Dashboard</Link>
            <Link to="/profile" onClick={closeMenu}>My Profile</Link>
            <Link to="/identity/documents" onClick={closeMenu}>Identity Documents</Link>
            <Link to="/registry/mine" onClick={closeMenu}>My Registry Records</Link>
          </NavGroup>
        )}

        <Link to="/help" onClick={closeMenu}>Help</Link>

        {isAdmin && (
          <Link to="/admin" onClick={closeMenu}>{t("nav_admin")}</Link>
        )}
        {isAdmin && (
          <Link to="/admin/support-tickets" onClick={closeMenu}>Support Tickets</Link>
        )}
        {!isAdmin && (isEmbassyOfficer || isEmbassySupervisor) && (
          <Link to="/embassy" onClick={closeMenu}>Embassy Portal</Link>
        )}
        {!isAdmin && isMinistryStaff && (
          <Link to="/ministry" onClick={closeMenu}>Ministry Portal</Link>
        )}
        {!isAdmin && isAnyRegistryStaff && (
          <Link to="/registry/search" onClick={closeMenu}>Registry Search</Link>
        )}
        {!isAdmin && isRegistryAdmin && (
          <Link to="/admin/registry" onClick={closeMenu}>Registry Admin Dashboard</Link>
        )}

        <Link to="/notifications" onClick={closeMenu} className="navbar-notifications">
          {t("nav_notifications")}
          {unreadCount > 0 && <span className="navbar-notif-badge">{unreadCount > 99 ? "99+" : unreadCount}</span>}
        </Link>
        <Link to="/assistant" onClick={closeMenu}>{t("nav_assistant")}</Link>
        <Link to="/scan" onClick={closeMenu}>Scan QR Code</Link>
        <Link to="/dashboard" onClick={closeMenu}>{t("nav_dashboard")}</Link>
        <button className="navbar-logout" onClick={handleLogout}>
          {t("nav_logout")}
        </button>
        <LanguageSwitcher />
        </>
        )}
      </div>
    </nav>
  );
}

export default Navbar;
