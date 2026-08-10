import { useEffect, useState } from "react";
import { listAnnouncements } from "../services/governmentAnnouncementsService";
import "./GovernmentAnnouncements.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

// Public — no sign-in required, mirrors CongoNews.jsx's open-read pattern.
// Embassy Portal's "Government Announcements" goal: official statements
// from Embassy staff (supervisor+/admin), distinct from citizen-contributed
// `news`. Management (create/edit/delete) lives on the gov-staff-only
// /admin/announcements page.
function GovernmentAnnouncements() {
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        setAnnouncements(await listAnnouncements());
      } catch (err) {
        console.error("Failed to load announcements:", err);
        setError("Couldn't load announcements. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <div className="govann-page">
      <div className="govann-header">
        <h1>Government Announcements</h1>
        <p>Official statements and updates from Embassy &amp; Government Services staff.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p className="govann-empty">Loading…</p>
      ) : announcements.length === 0 ? (
        <p className="govann-empty">No announcements yet.</p>
      ) : (
        <div className="govann-list">
          {announcements.map((a) => (
            <article className="govann-card" key={a.id}>
              {a.pinned && <span className="govann-pinned">Pinned</span>}
              <h3>{a.title}</h3>
              <p className="govann-meta">{formatDate(a.createdAt)}</p>
              <p className="govann-body">{a.body}</p>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

export default GovernmentAnnouncements;
