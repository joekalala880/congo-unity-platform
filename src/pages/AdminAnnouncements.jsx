import { useEffect, useState } from "react";
import { auth } from "../firebase";
import useUserRole from "../hooks/useUserRole";
import {
  createAnnouncement,
  deleteAnnouncement,
  listAnnouncements,
  updateAnnouncement,
} from "../services/governmentAnnouncementsService";
import "./AdminServiceApplications.css";
import "./AdminServiceApplicationDetail.css";
import "./AdminAppointments.css";

function formatDate(value) {
  if (!value) return "—";
  const date = typeof value.toDate === "function" ? value.toDate() : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

const EMPTY_FORM = { title: "", body: "", pinned: false };

// Management side of the Embassy Portal's Government Announcements —
// create/edit/delete are supervisor+/admin-only per firestore.rules
// (isGovSupervisorOrAdmin()); a plain embassy officer can view this page
// (it's behind ProtectedGovStaff like the others) but sees no write
// controls, same pattern as AdminDriverLicenseDetail.jsx's suspend/revoke
// gating.
function AdminAnnouncements() {
  const { isGovSupervisorOrAdmin } = useUserRole();
  const [announcements, setAnnouncements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      setAnnouncements(await listAnnouncements());
    } catch (err) {
      console.error("Failed to load announcements:", err);
      setError("Couldn't load announcements. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    (async () => {
      await load();
    })();
  }, []);

  const startEdit = (a) => {
    setEditingId(a.id);
    setForm({ title: a.title, body: a.body, pinned: !!a.pinned });
  };

  const cancelForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
  };

  const submitForm = async (e) => {
    e.preventDefault();
    const staffUser = auth.currentUser;
    if (!staffUser) return;
    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await updateAnnouncement(editingId, form);
      } else {
        await createAnnouncement(staffUser, form);
      }
      cancelForm();
      await load();
    } catch (err) {
      console.error("Failed to save announcement:", err);
      setError(err.message || "Couldn't save this announcement. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete the announcement "${a.title}"? This cannot be undone.`)) return;
    try {
      await deleteAnnouncement(a.id);
      await load();
    } catch (err) {
      console.error("Failed to delete announcement:", err);
      setError("Couldn't delete this announcement. Please try again.");
    }
  };

  return (
    <div className="admapp-page">
      <div className="admapp-header">
        <h1>Government Announcements</h1>
        <p>Publish official statements to the public /announcements page.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {isGovSupervisorOrAdmin ? (
        <div className="admdet-card admapt-form-card">
          <h4>{editingId ? "Edit Announcement" : "New Announcement"}</h4>
          <form className="admapt-form" onSubmit={submitForm}>
            <label className="admapt-field">
              <span>Title</span>
              <input
                type="text"
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                required
              />
            </label>
            <label className="admapt-field">
              <span>Body</span>
              <textarea
                value={form.body}
                onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
                rows={5}
                required
              />
            </label>
            <label className="admapt-field" style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={form.pinned}
                onChange={(e) => setForm((f) => ({ ...f, pinned: e.target.checked }))}
                style={{ width: "auto" }}
              />
              <span>Pin to top</span>
            </label>
            <div className="admapt-form-actions">
              <button type="submit" disabled={saving} className="admapt-btn-primary">
                {saving ? "Saving…" : editingId ? "Save Changes" : "Publish"}
              </button>
              {editingId && (
                <button type="button" className="admapt-btn-secondary" onClick={cancelForm}>Cancel</button>
              )}
            </div>
          </form>
        </div>
      ) : (
        <p className="admdet-note-line" style={{ marginBottom: 24 }}>
          Publishing announcements requires a supervisor or admin.
        </p>
      )}

      <h3 className="admapt-section-title">Published Announcements</h3>

      {loading ? (
        <p className="admapp-empty">Loading…</p>
      ) : announcements.length === 0 ? (
        <p className="admapp-empty">No announcements yet.</p>
      ) : (
        <div className="admapp-list">
          {announcements.map((a) => (
            <div className="admapp-row admapt-row" key={a.id}>
              <div className="admapp-row-title">
                <strong>{a.title}</strong>
                {a.pinned && <span className="admapp-badge admapp-badge-submitted">Pinned</span>}
              </div>
              <p className="admapp-row-meta">{formatDate(a.createdAt)} · {a.authorEmail}</p>
              <p className="admapp-row-meta">{a.body}</p>

              {isGovSupervisorOrAdmin && (
                <div className="admapt-row-actions">
                  <button type="button" className="admapt-btn-secondary" onClick={() => startEdit(a)}>Edit</button>
                  <button type="button" className="admapt-btn-danger" onClick={() => remove(a)}>Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default AdminAnnouncements;
