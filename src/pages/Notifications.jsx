import { useState } from "react";
import { Link } from "react-router-dom";
import useNotifications from "../hooks/useNotifications";
import "./Notifications.css";

function formatDateTime(value) {
  if (!value) return "";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

// Notification `type` is free text written by many different services
// (see the individual services for the full list), not a closed enum —
// so the category filter's options are derived from whatever types are
// actually present in this user's notifications, not a hardcoded list
// that would drift out of sync.
function Notifications() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } = useNotifications();
  const [typeFilter, setTypeFilter] = useState("all");

  const availableTypes = [...new Set(notifications.map((n) => n.type).filter(Boolean))].sort();
  const filtered = typeFilter === "all" ? notifications : notifications.filter((n) => n.type === typeFilter);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Notifications</h1>
        <p>See your latest Congo Unity activity.</p>
      </div>

      <div className="notif-actions">
        {!loading && availableTypes.length > 1 && (
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by category">
            <option value="all">All categories</option>
            {availableTypes.map((type) => (
              <option key={type} value={type}>{type}</option>
            ))}
          </select>
        )}
        {!loading && unreadCount > 0 && (
          <button type="button" onClick={markAllAsRead}>Mark All as Read ({unreadCount})</button>
        )}
      </div>

      <div className="cards">
        {loading ? (
          <p>Loading…</p>
        ) : notifications.length === 0 ? (
          <div className="card">
            <h3>No notifications yet</h3>
            <p>
              When someone messages you, follows you, or your government service / identity
              verification status changes, it will show here.
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="card">
            <h3>No notifications in this category</h3>
          </div>
        ) : (
          filtered.map((notification) => (
            <div className={`card ${!notification.read ? "notification-unread" : ""}`} key={notification.id}>
              <h3>{notification.type}</h3>

              <p>{notification.message}</p>

              <p>
                <strong>From:</strong> {notification.from || "Congo Unity"}
              </p>

              <p className="notif-time">{formatDateTime(notification.createdAt)}</p>

              {notification.relatedRoute && (
                <Link to={notification.relatedRoute} onClick={() => !notification.read && markAsRead(notification.id)}>
                  View details
                </Link>
              )}

              {!notification.read && (
                <button onClick={() => markAsRead(notification.id)}>
                  Mark as Read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </section>
  );
}

export default Notifications;
