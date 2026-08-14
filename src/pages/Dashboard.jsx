import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  getDocs,
} from "firebase/firestore";
import { auth, db } from "../firebase";
import Avatar from "../components/Avatar";
import VerificationBadge from "../components/identity/VerificationBadge";
import useNotifications from "../hooks/useNotifications";
import { fetchGalleryPage } from "../services/galleryService";
import { computeProfileCompletion } from "../services/profileCompletion";
import { listMyApplications } from "../services/serviceApplicationsService";
import { SERVICE_TYPES, STATUS_LABELS as APPLICATION_STATUS_LABELS } from "../services/serviceApplicationTypes";
import { listMyLicenses } from "../services/driverLicensesService";
import { listMyAppointments, upcomingAppointments } from "../services/appointmentsService";
import { listMyApplications as listMyJobApplications } from "../services/jobApplicationsService";
import { APPLICATION_STATUS_LABELS as JOB_APPLICATION_STATUS_LABELS } from "../services/jobTypes";
import { listMyHostedEvents } from "../services/eventsService";
import { listMyRsvps } from "../services/eventAttendeesService";
import { listMyBusinesses, listApprovedBusinesses } from "../services/businessesService";
import { listMySavedItems } from "../services/savedItemsService";
import { listPublicCrisisAlerts } from "../services/crisisReportsService";
import { listActiveAgricultureAlerts } from "../services/agricultureAlertsService";
import { listActiveInfrastructureAlerts } from "../services/infrastructureAlertsService";
import { resolveGalleryImage } from "./galleryLocalImages";
import "./Dashboard.css";

// Applications in these statuses need the applicant to do something (or
// are actively being decided) — surfaced separately from the raw "active"
// count so a citizen can tell "waiting on me" apart from "just pending".
const APPLICATION_NEEDS_ATTENTION_STATUSES = ["more_information_required"];
const EXPIRING_SOON_DAYS = 60;

function toDate(value) {
  if (!value) return null;
  if (typeof value.toDate === "function") return value.toDate();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function formatDateOnly(value) {
  const date = toDate(value);
  if (!date) return "—";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

const PERSONAL_ACTIVITY_LABELS = {
  // verificationAuditLogs
  upload: "Document uploaded",
  submission: "Document submitted for review",
  review_started: "Marked under review",
  approval: "Document approved",
  rejection: "Document rejected",
  request_more_info: "More information requested",
  document_replacement: "Document replaced",
  deletion: "Draft deleted",
  profile_verification_change: "Verification status changed",
  card_reissued: "Digital ID card downloaded/printed",
  // serviceApplicationAuditLogs
  creation: "Application started",
  withdrawal: "Application withdrawn",
  superseded: "Superseded by a renewal",
  // driverLicenseAuditLogs
  issued: "License issued",
  suspended: "License suspended",
  revoked: "License revoked",
  reactivated: "License reactivated",
};

function timeAgo(value) {
  const date = toDate(value);
  if (!date) return "";

  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;
  return `${Math.floor(months / 12)}y ago`;
}

function computeExpiringDocuments(applications, licenses) {
  const cutoff = Date.now() + EXPIRING_SOON_DAYS * 24 * 60 * 60 * 1000;
  const items = [];
  applications
    .filter((a) => a.status === "approved" && a.issuedExpirationDate)
    .forEach((a) => {
      const expiry = new Date(a.issuedExpirationDate).getTime();
      if (!Number.isNaN(expiry) && expiry <= cutoff) {
        items.push({
          id: a.id,
          label: SERVICE_TYPES[a.serviceType]?.label || a.serviceType,
          expiresAt: a.issuedExpirationDate,
          route: "/government/wallet",
        });
      }
    });
  licenses
    .filter((l) => l.status === "active" && l.expirationDate)
    .forEach((l) => {
      const expiry = new Date(l.expirationDate).getTime();
      if (!Number.isNaN(expiry) && expiry <= cutoff) {
        items.push({ id: l.id, label: "Driver's License", expiresAt: l.expirationDate, route: "/government/wallet" });
      }
    });
  return items.sort((a, b) => new Date(a.expiresAt) - new Date(b.expiresAt));
}

function StatSkeleton() {
  return (
    <div className="db-skeleton db-skeleton-stat" role="status" aria-label="Loading" />
  );
}

function ListSkeleton() {
  return (
    <div className="db-list-card">
      <div className="db-skeleton db-skeleton-line" style={{ width: "40%" }} />
      <div className="db-skeleton db-skeleton-line" />
      <div className="db-skeleton db-skeleton-line" />
      <div className="db-skeleton db-skeleton-line" />
    </div>
  );
}

function Dashboard() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(true);

  const [followingCount, setFollowingCount] = useState(0);
  const [followingLoading, setFollowingLoading] = useState(true);

  const [messagesCount, setMessagesCount] = useState(0);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [messagesLoading, setMessagesLoading] = useState(true);

  const [news, setNews] = useState([]);
  const [newsLoading, setNewsLoading] = useState(true);

  const [events, setEvents] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(true);

  const [galleryItems, setGalleryItems] = useState([]);
  const [galleryLoading, setGalleryLoading] = useState(true);

  const [recentPosts, setRecentPosts] = useState([]);
  const [activityLoading, setActivityLoading] = useState(true);

  const [applications, setApplications] = useState([]);
  const [applicationsLoading, setApplicationsLoading] = useState(true);

  const [licenses, setLicenses] = useState([]);
  const [licensesLoading, setLicensesLoading] = useState(true);

  const [appointments, setAppointments] = useState([]);
  const [appointmentsLoading, setAppointmentsLoading] = useState(true);

  const [personalActivity, setPersonalActivity] = useState([]);
  const [personalActivityLoading, setPersonalActivityLoading] = useState(true);

  const [jobApplications, setJobApplications] = useState([]);
  const [jobApplicationsLoading, setJobApplicationsLoading] = useState(true);

  const [hostedEventsCount, setHostedEventsCount] = useState(0);
  const [attendingEventsCount, setAttendingEventsCount] = useState(0);
  const [myEventsLoading, setMyEventsLoading] = useState(true);

  const [myBusinessesCount, setMyBusinessesCount] = useState(0);
  const [featuredBusinesses, setFeaturedBusinesses] = useState([]);
  const [myBusinessesLoading, setMyBusinessesLoading] = useState(true);
  const [featuredBusinessesLoading, setFeaturedBusinessesLoading] = useState(true);

  const [savedItems, setSavedItems] = useState([]);
  const [savedItemsLoading, setSavedItemsLoading] = useState(true);

  const [publicAlerts, setPublicAlerts] = useState([]);
  const [publicAlertsLoading, setPublicAlertsLoading] = useState(true);

  // Reused, not duplicated — same real-time listener Navbar.jsx and
  // Notifications.jsx already use, per the V10.0 Phase 0 audit's finding
  // that this page previously ran its own separate, non-real-time
  // notifications fetch just to compute an unread count.
  const { unreadCount: unreadNotifications } = useNotifications();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
    });

    return () => unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;

    (async () => {
      setProfileLoading(true);
      try {
        const snapshot = await getDocs(
          query(collection(db, "congoleseProfiles"), where("userId", "==", user.uid))
        );
        setProfile(snapshot.docs[0]?.data() || null);
      } catch (error) {
        console.error("Failed to load profile:", error);
      } finally {
        setProfileLoading(false);
      }
    })();

    (async () => {
      setFollowingLoading(true);
      try {
        const snapshot = await getDocs(
          query(
            collection(db, "congoleseProfiles"),
            where("followers", "array-contains", user.email)
          )
        );
        setFollowingCount(snapshot.size);
      } catch (error) {
        console.error("Failed to load following count:", error);
      } finally {
        setFollowingLoading(false);
      }
    })();

    (async () => {
      setMessagesLoading(true);
      try {
        const snapshot = await getDocs(
          query(collection(db, "conversations"), where("participants", "array-contains", user.uid))
        );
        const conversations = snapshot.docs.map((d) => d.data());
        setMessagesCount(conversations.length);
        setUnreadMessagesCount(
          conversations.reduce((sum, c) => sum + (c.unreadCount?.[user.uid] || 0), 0)
        );
      } catch (error) {
        console.error("Failed to load messages count:", error);
      } finally {
        setMessagesLoading(false);
      }
    })();

    (async () => {
      setNewsLoading(true);
      try {
        const snapshot = await getDocs(
          query(collection(db, "news"), orderBy("createdAt", "desc"), limit(3))
        );
        setNews(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (error) {
        console.error("Failed to load news:", error);
      } finally {
        setNewsLoading(false);
      }
    })();

    (async () => {
      setEventsLoading(true);
      try {
        const snapshot = await getDocs(
          query(collection(db, "events"), orderBy("createdAt", "desc"), limit(4))
        );
        setEvents(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (error) {
        console.error("Failed to load events:", error);
      } finally {
        setEventsLoading(false);
      }
    })();

    (async () => {
      setGalleryLoading(true);
      try {
        const { items } = await fetchGalleryPage({ category: "All" });
        setGalleryItems(items.slice(0, 4));
      } catch (error) {
        console.error("Failed to load gallery items:", error);
      } finally {
        setGalleryLoading(false);
      }
    })();

    (async () => {
      setActivityLoading(true);
      try {
        const snapshot = await getDocs(
          query(collection(db, "communityPosts"), orderBy("createdAt", "desc"), limit(5))
        );
        setRecentPosts(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch (error) {
        console.error("Failed to load recent activity:", error);
      } finally {
        setActivityLoading(false);
      }
    })();

    (async () => {
      setApplicationsLoading(true);
      try {
        const apps = await listMyApplications(user.uid);
        setApplications(apps);
      } catch (error) {
        console.error("Failed to load government applications:", error);
      } finally {
        setApplicationsLoading(false);
      }
    })();

    (async () => {
      setLicensesLoading(true);
      try {
        const myLicenses = await listMyLicenses(user.uid);
        setLicenses(myLicenses);
      } catch (error) {
        console.error("Failed to load driver's licenses:", error);
      } finally {
        setLicensesLoading(false);
      }
    })();

    (async () => {
      setAppointmentsLoading(true);
      try {
        const myAppointments = await listMyAppointments(user.uid);
        setAppointments(myAppointments);
      } catch (error) {
        console.error("Failed to load appointments:", error);
      } finally {
        setAppointmentsLoading(false);
      }
    })();

    (async () => {
      // One merged, newest-first personal timeline — same "reuse existing
      // audit-log patterns" approach the Document Wallet's history section
      // uses, just pulling in verificationAuditLogs too since this is the
      // broader "everything you've done" view rather than a
      // documents-only one.
      setPersonalActivityLoading(true);
      try {
        const [verificationSnap, applicationSnap, licenseSnap] = await Promise.all([
          getDocs(query(collection(db, "verificationAuditLogs"), where("userId", "==", user.uid))),
          getDocs(query(collection(db, "serviceApplicationAuditLogs"), where("userId", "==", user.uid))),
          getDocs(query(collection(db, "driverLicenseAuditLogs"), where("userId", "==", user.uid))),
        ]);
        const merged = [
          ...verificationSnap.docs.map((d) => ({ id: d.id, ...d.data(), source: "identity" })),
          ...applicationSnap.docs.map((d) => ({ id: d.id, ...d.data(), source: "application" })),
          ...licenseSnap.docs.map((d) => ({ id: d.id, ...d.data(), source: "license" })),
        ]
          .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0))
          .slice(0, 10);
        setPersonalActivity(merged);
      } catch (error) {
        console.error("Failed to load your activity:", error);
      } finally {
        setPersonalActivityLoading(false);
      }
    })();

    (async () => {
      setJobApplicationsLoading(true);
      try {
        const apps = await listMyJobApplications(user.uid);
        setJobApplications(apps);
      } catch (error) {
        console.error("Failed to load job applications:", error);
      } finally {
        setJobApplicationsLoading(false);
      }
    })();

    (async () => {
      setMyEventsLoading(true);
      try {
        const [hosted, rsvps] = await Promise.all([listMyHostedEvents(user.uid), listMyRsvps(user.uid)]);
        setHostedEventsCount(hosted.filter((e) => e.status === "published" || e.status === "pending_approval").length);
        setAttendingEventsCount(rsvps.filter((r) => r.status === "going").length);
      } catch (error) {
        console.error("Failed to load your events:", error);
      } finally {
        setMyEventsLoading(false);
      }
    })();

    (async () => {
      setSavedItemsLoading(true);
      try {
        setSavedItems(await listMySavedItems(user.email));
      } catch (error) {
        console.error("Failed to load saved items:", error);
      } finally {
        setSavedItemsLoading(false);
      }
    })();

    (async () => {
      // Merges the three existing "active public alert" reads this
      // platform already has (Crisis, Agriculture, Infrastructure) into
      // one small dashboard section — each is already scoped server-side
      // (status=='active'/similar), not a new whole-collection read.
      setPublicAlertsLoading(true);
      try {
        const [crisis, agriculture, infrastructure] = await Promise.all([
          listPublicCrisisAlerts(),
          listActiveAgricultureAlerts(),
          listActiveInfrastructureAlerts(),
        ]);
        const merged = [
          ...crisis.filter((a) => a.status === "verified").map((a) => ({ ...a, source: "Crisis Center", route: "/crisis" })),
          ...agriculture.map((a) => ({ ...a, source: "Agriculture", route: "/agriculture/alerts" })),
          ...infrastructure.map((a) => ({ ...a, source: "Infrastructure", route: "/infrastructure" })),
        ]
          .sort((a, b) => (b.publishedAt?.toMillis?.() || 0) - (a.publishedAt?.toMillis?.() || 0))
          .slice(0, 5);
        setPublicAlerts(merged);
      } catch (error) {
        console.error("Failed to load public alerts:", error);
      } finally {
        setPublicAlertsLoading(false);
      }
    })();

    (async () => {
      setMyBusinessesLoading(true);
      try {
        const myBusinesses = await listMyBusinesses(user.uid);
        setMyBusinessesCount(myBusinesses.length);
      } catch (error) {
        console.error("Failed to load your businesses:", error);
      } finally {
        setMyBusinessesLoading(false);
      }
    })();
  }, [user]);

  useEffect(() => {
    (async () => {
      setFeaturedBusinessesLoading(true);
      try {
        const approved = await listApprovedBusinesses();
        setFeaturedBusinesses(approved.filter((b) => b.featured).slice(0, 4));
      } catch (error) {
        console.error("Failed to load featured businesses:", error);
      } finally {
        setFeaturedBusinessesLoading(false);
      }
    })();
  }, []);

  if (authChecked && !user) {
    return (
      <div className="db-page">
        <div className="db-signed-out">
          <h1>Dashboard</h1>
          <p>
            Please <Link to="/login">log in</Link> to view your Congo Unity dashboard.
          </p>
        </div>
      </div>
    );
  }

  const completion = computeProfileCompletion(profile);
  const followersCount = profile?.followers?.length || 0;
  const activeApplications = applications.filter((a) => !["approved", "rejected", "withdrawn"].includes(a.status));
  const mostRecentApplication = applications[0];
  const applicationsNeedingAttention = applications.filter((a) =>
    APPLICATION_NEEDS_ATTENTION_STATUSES.includes(a.status)
  );

  // Documents requiring renewal soon — computed from data this page
  // already loaded (applications + licenses), no extra fetch. Mirrors the
  // same "days until expiration" check DocumentWallet.jsx's expiring-
  // passport reminder uses, generalized to every document with an
  // expiration date instead of just the passport.
  const expiringDocuments = computeExpiringDocuments(applications, licenses);

  return (
    <div className="db-page">
      <div className="db-welcome">
        <Avatar
          src={profile?.profileImageUrl}
          className="db-welcome-avatar"
          alt={profile?.firstName || "Your profile photo"}
        />
        <div>
          <h1>
            {profile?.firstName ? `Welcome back, ${profile.firstName}` : "Welcome back"}
          </h1>
          <p>Here's what's happening on Congo Unity.</p>
        </div>
      </div>

      <section className="db-section">
        <div className="db-section-head">
          <h2>Your Overview</h2>
        </div>

        <div className="db-stat-grid">
          {profileLoading ? (
            <StatSkeleton />
          ) : (
            <div className="db-stat-card">
              <p className="db-stat-label">Profile Completion</p>
              <p className="db-stat-value">{completion.percent}%</p>
              <div className="db-progress-track">
                <div className="db-progress-fill" style={{ width: `${completion.percent}%` }} />
              </div>
              <p className="db-stat-sub">
                {completion.filled} of {completion.total} fields complete
              </p>
            </div>
          )}

          {profileLoading ? (
            <StatSkeleton />
          ) : (
            <div className="db-stat-card">
              <p className="db-stat-label">Verification Status</p>
              <VerificationBadge status={profile?.status} />
            </div>
          )}

          {messagesLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/direct-messages" className="db-stat-card">
              <p className="db-stat-label">Messages</p>
              <p className="db-stat-value">{messagesCount}</p>
              <p className="db-stat-sub">{unreadMessagesCount > 0 ? `${unreadMessagesCount} unread` : "View conversations"}</p>
            </Link>
          )}

          <Link to="/notifications" className="db-stat-card">
            <p className="db-stat-label">Notifications</p>
            <p className="db-stat-value">{unreadNotifications}</p>
            <p className="db-stat-sub">Unread</p>
          </Link>

          {profileLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/followers" className="db-stat-card">
              <p className="db-stat-label">Followers</p>
              <p className="db-stat-value">{followersCount}</p>
              <p className="db-stat-sub">View followers</p>
            </Link>
          )}

          {followingLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/following" className="db-stat-card">
              <p className="db-stat-label">Following</p>
              <p className="db-stat-value">{followingCount}</p>
              <p className="db-stat-sub">View following</p>
            </Link>
          )}

          {applicationsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/government/applications" className="db-stat-card">
              <p className="db-stat-label">Government Applications</p>
              <p className="db-stat-value">{activeApplications.length}</p>
              <p className="db-stat-sub">
                {mostRecentApplication
                  ? `Most recent: ${APPLICATION_STATUS_LABELS[mostRecentApplication.status] || mostRecentApplication.status}`
                  : "No applications yet"}
              </p>
            </Link>
          )}

          {licensesLoading || applicationsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/government/wallet" className="db-stat-card">
              <p className="db-stat-label">Document Wallet</p>
              <p className="db-stat-value">
                {licenses.filter((l) => l.status === "active").length
                  + applications.filter((a) => a.status === "approved" && !a.supersededBy && a.serviceType !== "driver_license").length}
              </p>
              <p className="db-stat-sub">Active documents on file</p>
            </Link>
          )}

          {appointmentsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/appointments" className="db-stat-card">
              <p className="db-stat-label">Appointments</p>
              <p className="db-stat-value">{upcomingAppointments(appointments).length}</p>
              <p className="db-stat-sub">
                {upcomingAppointments(appointments)[0]
                  ? `Next: ${formatDateOnly(upcomingAppointments(appointments)[0].scheduledAt)}`
                  : "None scheduled"}
              </p>
            </Link>
          )}

          {savedItemsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/saved" className="db-stat-card">
              <p className="db-stat-label">Saved Items</p>
              <p className="db-stat-value">{savedItems.length}</p>
              <p className="db-stat-sub">Jobs, businesses, grants &amp; more</p>
            </Link>
          )}

          {jobApplicationsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/my-applications" className="db-stat-card">
              <p className="db-stat-label">Job Applications</p>
              <p className="db-stat-value">
                {jobApplications.filter((a) => ["applied", "under_review", "interview", "offered"].includes(a.status)).length}
              </p>
              <p className="db-stat-sub">
                {jobApplications[0]
                  ? `Most recent: ${JOB_APPLICATION_STATUS_LABELS[jobApplications[0].status] || jobApplications[0].status}`
                  : "No applications yet"}
              </p>
            </Link>
          )}

          {myEventsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/my-events" className="db-stat-card">
              <p className="db-stat-label">Hosting Events</p>
              <p className="db-stat-value">{hostedEventsCount}</p>
              <p className="db-stat-sub">Upcoming events you're hosting</p>
            </Link>
          )}

          {myEventsLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/my-events" className="db-stat-card">
              <p className="db-stat-label">Attending Events</p>
              <p className="db-stat-value">{attendingEventsCount}</p>
              <p className="db-stat-sub">Events you've RSVP'd Going to</p>
            </Link>
          )}

          {myBusinessesLoading ? (
            <StatSkeleton />
          ) : (
            <Link to="/my-businesses" className="db-stat-card">
              <p className="db-stat-label">My Businesses</p>
              <p className="db-stat-value">{myBusinessesCount}</p>
              <p className="db-stat-sub">Listings you've created</p>
            </Link>
          )}

        </div>
      </section>

      {(applicationsNeedingAttention.length > 0 || expiringDocuments.length > 0) && (
        <section className="db-section">
          <div className="db-section-head">
            <h2>Needs Your Attention</h2>
          </div>

          <div className="db-list-card">
            {applicationsNeedingAttention.map((application) => (
              <Link to="/government/applications" className="db-list-item" key={`attention-${application.id}`}>
                <div className="db-list-item-body">
                  <h4>{SERVICE_TYPES[application.serviceType]?.label || application.serviceType}</h4>
                  <p>More information required — respond to continue processing.</p>
                </div>
              </Link>
            ))}

            {expiringDocuments.map((doc) => (
              <Link to={doc.route} className="db-list-item" key={`expiring-${doc.id}`}>
                <div className="db-list-item-body">
                  <h4>{doc.label}</h4>
                  <p>Expires {formatDateOnly(doc.expiresAt)} — renew soon.</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!publicAlertsLoading && publicAlerts.length > 0 && (
        <section className="db-section">
          <div className="db-section-head">
            <h2>Important Public Alerts</h2>
          </div>

          <div className="db-list-card">
            {publicAlerts.map((alert) => (
              <Link to={alert.route} className="db-list-item" key={`alert-${alert.source}-${alert.id}`}>
                <div className="db-list-item-body">
                  <h4>{alert.title}</h4>
                  <p>{alert.description}</p>
                  <span className="db-activity-meta">{alert.source}</span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="db-section">
        <div className="db-section-head">
          <h2>Your Activity</h2>
        </div>

        <div className="db-list-card">
          {personalActivityLoading ? (
            <>
              <div className="db-skeleton db-skeleton-line" />
              <div className="db-skeleton db-skeleton-line" />
              <div className="db-skeleton db-skeleton-line" />
            </>
          ) : personalActivity.length === 0 ? (
            <p className="db-empty">No activity yet — start a government service request or upload an identity document to see it here.</p>
          ) : (
            personalActivity.map((event) => (
              <div className="db-activity-item" key={event.id}>
                <p>{PERSONAL_ACTIVITY_LABELS[event.type] || event.type}{event.message ? ` — ${event.message}` : ""}</p>
                <span className="db-activity-meta">{timeAgo(event.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </section>

      {!featuredBusinessesLoading && featuredBusinesses.length > 0 && (
        <section className="db-section">
          <div className="db-list-card">
            <div className="db-section-head">
              <h3>Featured Businesses</h3>
              <Link to="/businesses" className="db-section-link">View all</Link>
            </div>

            {featuredBusinesses.map((business) => (
              <Link to={`/businesses/${business.id}`} className="db-list-item" key={business.id}>
                {business.coverImageUrl && <img loading="lazy" decoding="async" src={business.coverImageUrl} alt="" className="db-list-thumb" />}
                <div className="db-list-item-body">
                  <h4>{business.businessName}</h4>
                  <p>{business.category} · {business.city}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="db-section">
        <div className="db-section-head">
          <h2>Quick Actions</h2>
        </div>

        <div className="db-actions-grid">
          <Link to="/identity" className="db-action-button">Identity Dashboard</Link>
          <Link to="/government/dashboard" className="db-action-button">Government Services Dashboard</Link>
          <Link to="/government/wallet" className="db-action-button">Document Wallet</Link>
          <Link to="/appointments" className="db-action-button">My Appointments</Link>
          <Link to="/registry/mine" className="db-action-button">My Registry Records</Link>
          <Link to="/government/services/birth-certificate" className="db-action-button">Request Birth Certificate</Link>
          <Link to="/government/services/passport" className="db-action-button">Apply for Passport</Link>
          <Link to="/government/services/driver-license" className="db-action-button">Driver's License Services</Link>
          <Link to="/edit-profile" className="db-action-button">Edit Profile</Link>
          <Link to="/uploadid" className="db-action-button">Upload ID</Link>
          <Link to="/search-users" className="db-action-button">Find People</Link>
          <Link to="/jobs" className="db-action-button">Browse Jobs</Link>
          <Link to="/create-job" className="db-action-button">Post a Job</Link>
          <Link to="/events" className="db-action-button">Browse Events</Link>
          <Link to="/events/create" className="db-action-button">Create Event</Link>
          <Link to="/businesses" className="db-action-button">Browse Businesses</Link>
          <Link to="/businesses/create" className="db-action-button">Create Business</Link>
          <Link to="/feed" className="db-action-button">Community Feed</Link>
          <Link to="/direct-messages" className="db-action-button">Messages</Link>
          <Link to="/congo-gallery" className="db-action-button">Explore Gallery</Link>
        </div>
      </section>

      <section className="db-section">
        <div className="db-content-grid">
          {newsLoading ? (
            <ListSkeleton />
          ) : (
            <div className="db-list-card">
              <div className="db-section-head">
                <h3>Latest Congo News</h3>
                <Link to="/news" className="db-section-link">View all</Link>
              </div>

              {news.length === 0 ? (
                <p className="db-empty">No news published yet.</p>
              ) : (
                news.map((item) => (
                  <Link to={`/news/${item.id}`} className="db-list-item" key={item.id}>
                    {item.imageUrl && (
                      <img loading="lazy" decoding="async" src={item.imageUrl} alt="" className="db-list-thumb" />
                    )}
                    <div className="db-list-item-body">
                      <h4>{item.title}</h4>
                      <p>{timeAgo(item.createdAt)}</p>
                    </div>
                  </Link>
                ))
              )}
            </div>
          )}

          {eventsLoading ? (
            <ListSkeleton />
          ) : (
            <div className="db-list-card">
              <div className="db-section-head">
                <h3>Upcoming Events</h3>
                <Link to="/events" className="db-section-link">View all</Link>
              </div>

              {events.length === 0 ? (
                <p className="db-empty">No events posted yet.</p>
              ) : (
                events.map((item) => (
                  <div className="db-list-item" key={item.id}>
                    <div className="db-list-item-body">
                      <h4>{item.title}</h4>
                      <p>{item.date || timeAgo(item.createdAt)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {galleryLoading ? (
            <ListSkeleton />
          ) : (
            <div className="db-list-card">
              <div className="db-section-head">
                <h3>Recent Gallery Additions</h3>
                <Link to="/congo-gallery" className="db-section-link">View all</Link>
              </div>

              {galleryItems.length === 0 ? (
                <p className="db-empty">No gallery items yet.</p>
              ) : (
                galleryItems.map((item) => (
                  <div className="db-list-item" key={item.id}>
                    <img loading="lazy" decoding="async" src={resolveGalleryImage(item)} alt="" className="db-list-thumb" />
                    <div className="db-list-item-body">
                      <h4>{item.name}</h4>
                      <p>{item.category}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </section>

      <section className="db-section">
        <div className="db-section-head">
          <h2>Recent Activity</h2>
          <Link to="/feed" className="db-section-link">Go to Community Feed</Link>
        </div>

        <div className="db-list-card">
          {activityLoading ? (
            <>
              <div className="db-skeleton db-skeleton-line" />
              <div className="db-skeleton db-skeleton-line" />
              <div className="db-skeleton db-skeleton-line" />
            </>
          ) : recentPosts.length === 0 ? (
            <p className="db-empty">No community activity yet. Be the first to post.</p>
          ) : (
            recentPosts.map((post) => (
              <div className="db-activity-item" key={post.id}>
                <p>
                  <strong>{post.email}</strong> posted: {post.text}
                </p>
                <span className="db-activity-meta">{timeAgo(post.createdAt)}</span>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default Dashboard;
