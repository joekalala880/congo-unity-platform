import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyApplications, getPrimaryApplicationByService } from "../services/serviceApplicationsService";
import { SERVICE_TYPES, STATUS_LABELS, statusBadgeSuffix } from "../services/serviceApplicationTypes";
import useNotifications from "../hooks/useNotifications";
import "./GovernmentServicesDashboard.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

// The set of notification `type` values that belong to government services,
// out of the full shared notifications feed (which also carries Jobs/
// Events/Messages/etc. notifications) — see firestore.rules' notifications
// allowlist for the authoritative list of every type in the system.
const SERVICE_NOTIFICATION_TYPES = [
  "Government Service Application",
  "Driver's License Update",
  "License Expiration Reminder",
  "Document Expiration Reminder",
  "Application Submitted",
];

// One entry per SERVICE_TYPES key. `resolve()` maps a citizen's most recent
// application for that service (or none at all) to a card status + the one
// action that actually makes sense next — this is deliberately the ONLY
// place that decision gets made, so "Continue Draft" vs "Track" vs
// "Respond" vs "Renew" can never drift between pages.
const CARD_CONFIG = {
  birth_certificate: {
    description: "A Congo Unity birth certificate record.",
  },
  passport: {
    description: "A Congo Unity passport application or renewal.",
  },
  driver_license: {
    description: "New, renewed, replaced, or upgraded driver's license.",
  },
};

// A withdrawn application is a dead end — functionally the same as never
// having applied, so the card treats it like "not started" rather than
// adding an eighth status the spec didn't ask for.
function cardStatusFor(app) {
  if (!app || app.status === "withdrawn") return "not_started";
  return app.status;
}

function actionFor(serviceType, app) {
  const route = `/government/services/${SERVICE_TYPES[serviceType]?.route || ""}`;
  const status = cardStatusFor(app);

  switch (status) {
    case "not_started":
      return { label: "Apply", to: route };
    case "draft":
      return { label: "Continue Draft", to: route };
    case "submitted":
    case "under_review":
      return { label: "Track Status", to: `/government/applications/${app.id}` };
    case "more_information_required":
      return { label: "Respond", to: route };
    case "approved":
      // Driver's licenses already have a full status/renew/replace/upgrade
      // view on the Identity Dashboard (built in the hardening pass) — no
      // reason to duplicate that logic here a third time.
      if (serviceType === "driver_license") return { label: "View in Identity Dashboard", to: "/identity" };
      return { label: "View Approved", to: `/government/applications/${app.id}` };
    case "rejected":
      return { label: "View Details", to: `/government/applications/${app.id}` };
    default:
      return { label: "Apply", to: route };
  }
}

function GovernmentServicesDashboard() {
  const [user, setUser] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { notifications, markAsRead } = useNotifications();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (!currentUser) {
        setLoading(false);
        return;
      }

      setLoading(true);
      setError("");
      try {
        setApplications(await listMyApplications(currentUser.uid));
      } catch (err) {
        console.error("Failed to load government services dashboard:", err);
        setError("We couldn't load your applications right now. Please try again.");
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, []);

  const primaryByService = getPrimaryApplicationByService(applications);

  const serviceNotifications = notifications.filter((n) => SERVICE_NOTIFICATION_TYPES.includes(n.type));
  const unreadServiceCount = serviceNotifications.filter((n) => !n.read).length;
  const recentServiceNotifications = serviceNotifications.slice(0, 5);

  if (!loading && !user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Government Services</h1>
        </div>
        <p className="govdash-empty">Please log in to view your government services dashboard.</p>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Government Services</h1>
        <p>Everything you've requested from Congo Unity Platform, in one place.</p>
      </div>

      <p className="govsvc-disclaimer">
        These are Congo Unity Platform request workflows. Approval means approved within this
        platform's review process — the platform does not currently issue official Democratic
        Republic of the Congo government documents unless a specific government integration is
        announced.
      </p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="govdash-links">
        <Link to="/government/wallet">Digital Document Wallet</Link>
        <Link to="/government/applications">All My Applications</Link>
        <Link to="/notifications">
          Notifications{unreadServiceCount > 0 && <span className="govdash-notif-badge">{unreadServiceCount}</span>}
        </Link>
      </div>

      {loading ? (
        <p className="govdash-empty">Loading…</p>
      ) : (
        <div className="govdash-grid">
          {Object.entries(SERVICE_TYPES).map(([serviceType, meta]) => {
            const app = primaryByService[serviceType] || null;
            const status = cardStatusFor(app);
            const action = actionFor(serviceType, app);

            return (
              <div className="govdash-card" key={serviceType}>
                <div className="govdash-card-title">
                  <h3>{meta.label}</h3>
                  <span className={`govdash-badge govdash-badge-${status === "not_started" ? "draft" : statusBadgeSuffix(status)}`}>
                    {status === "not_started" ? "Not Started" : STATUS_LABELS[status] || status}
                  </span>
                </div>
                <p className="govdash-card-desc">{CARD_CONFIG[serviceType]?.description}</p>
                {app && status !== "not_started" && (
                  <p className="govdash-card-meta">
                    {app.status === "draft" ? "Last saved" : "Updated"} {formatDate(app.updatedAt)}
                  </p>
                )}
                {app?.status === "rejected" && app.rejectionReason && (
                  <p className="govdash-card-meta govdash-card-meta-rejected">Reason: {app.rejectionReason}</p>
                )}
                {app?.status === "more_information_required" && app.requestMoreInfoMessage && (
                  <p className="govdash-card-meta govdash-card-meta-info">Needed: {app.requestMoreInfoMessage}</p>
                )}
                <div className="govdash-card-actions">
                  <Link to={action.to} className="govdash-action-button">{action.label}</Link>
                  {status === "approved" && serviceType === "passport" && (
                    <Link to={`/government/services/${meta.route}?renewFrom=${app.id}`} className="govdash-action-button govdash-action-secondary">
                      Renew
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {!loading && recentServiceNotifications.length > 0 && (
        <div className="govdash-notifications">
          <h2>Recent Activity</h2>
          {recentServiceNotifications.map((n) => (
            <button
              type="button"
              key={n.id}
              className={`govdash-notification-row ${n.read ? "" : "govdash-notification-unread"}`}
              onClick={() => !n.read && markAsRead(n.id)}
            >
              <span>{n.message}</span>
              <span className="govdash-notification-date">{formatDate(n.createdAt)}</span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

export default GovernmentServicesDashboard;
