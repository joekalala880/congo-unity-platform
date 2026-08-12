import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "../firebase";
import useMinistryRole from "../hooks/useMinistryRole";
import useUserRole from "../hooks/useUserRole";
import {
  COURT_TYPES,
  courtTypeLabel,
  createCourt,
  deleteCourt,
  listAllCourts,
  setCourtActive,
  updateCourt,
} from "../services/courtDirectoryService";
import { addCourtStaff, listCourtStaffForCourt, setCourtStaffStatus } from "../services/courtStaffService";
import "./CrisisForms.css";
import "./AdminCrisis.css";

const EMPTY_FIELDS = {
  courtType: COURT_TYPES[0].value, name: "", province: "", city: "", address: "",
  phone: "", email: "", hearingCalendarInfo: "", hearingCalendarUrl: "",
};

function AdminCourtDirectory() {
  const [staff, setStaff] = useState(null);
  const { ministryCode, loading: ministryLoading } = useMinistryRole();
  const { isAdmin, loading: roleLoading } = useUserRole();
  const [courts, setCourts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fields, setFields] = useState(EMPTY_FIELDS);
  const [editingId, setEditingId] = useState(null);

  const [staffPanelCourtId, setStaffPanelCourtId] = useState(null);
  const [staffByCourtId, setStaffByCourtId] = useState({});
  const [staffSearch, setStaffSearch] = useState("");
  const [staffMatches, setStaffMatches] = useState([]);
  const [searchingStaff, setSearchingStaff] = useState(false);

  const authorized = isAdmin || ministryCode === "justice";

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => setStaff(user));
    return () => unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      setCourts(await listAllCourts());
    } catch (err) {
      console.error("Failed to load courts:", err);
      setError("We couldn't load this page right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const submit = async (e) => {
    e.preventDefault();
    if (!fields.name.trim()) {
      setError("Name is required.");
      return;
    }
    try {
      if (editingId) {
        await updateCourt(editingId, fields);
      } else {
        await createCourt(staff, fields);
      }
      setFields(EMPTY_FIELDS);
      setEditingId(null);
      await loadAll();
    } catch (err) {
      console.error("Failed to save court:", err);
      setError("Couldn't save this court. Please try again.");
    }
  };

  const startEdit = (court) => {
    setEditingId(court.id);
    setFields({
      courtType: court.courtType, name: court.name, province: court.province || "", city: court.city || "",
      address: court.address || "", phone: court.phone || "", email: court.email || "",
      hearingCalendarInfo: court.hearingCalendarInfo || "", hearingCalendarUrl: court.hearingCalendarUrl || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setFields(EMPTY_FIELDS);
  };

  const toggleActive = async (court) => {
    try {
      await setCourtActive(court.id, !court.isActive);
      await loadAll();
    } catch (err) {
      console.error("Failed to toggle court:", err);
      setError("Couldn't update this court. Please try again.");
    }
  };

  const remove = async (court) => {
    if (!window.confirm(`Delete "${court.name}"? This cannot be undone.`)) return;
    try {
      await deleteCourt(court.id);
      await loadAll();
    } catch (err) {
      console.error("Failed to delete court:", err);
      setError("Couldn't delete this court. Please try again.");
    }
  };

  const openStaffPanel = async (courtId) => {
    setStaffPanelCourtId(courtId);
    setStaffSearch("");
    setStaffMatches([]);
    try {
      const list = await listCourtStaffForCourt(courtId);
      setStaffByCourtId((prev) => ({ ...prev, [courtId]: list }));
    } catch (err) {
      console.error("Failed to load court staff:", err);
      setError("Couldn't load staff for this court. Please try again.");
    }
  };

  const searchStaffCandidates = async (e) => {
    e.preventDefault();
    if (!staffSearch.trim()) return;
    setSearchingStaff(true);
    setStaffMatches([]);
    try {
      const snap = await getDocs(collection(db, "congoleseProfiles"));
      const needle = staffSearch.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.email, p.firstName, p.lastName, p.citizenId]
            .filter(Boolean)
            .some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 10);
      setStaffMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearchingStaff(false);
    }
  };

  const assignStaff = async (courtId, profile) => {
    try {
      const staffName = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email;
      await addCourtStaff(staff, courtId, { staffUserId: profile.userId || profile.id, staffName, staffEmail: profile.email });
      await openStaffPanel(courtId);
    } catch (err) {
      console.error("Failed to assign court staff:", err);
      setError("Couldn't assign this staff member. Please try again.");
    }
  };

  const toggleStaffStatus = async (courtId, entry) => {
    try {
      await setCourtStaffStatus(courtId, entry.staffUserId, entry.status === "active" ? "inactive" : "active");
      await openStaffPanel(courtId);
    } catch (err) {
      console.error("Failed to update court staff status:", err);
      setError("Couldn't update this staff member. Please try again.");
    }
  };

  if (!staff || ministryLoading || roleLoading) {
    return <section className="register-section"><p>Checking permissions…</p></section>;
  }

  if (!authorized) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Not authorized</h3>
          <p>This page is for Justice ministry staff or admins.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section admcrisis-page">
      <div className="register-header">
        <h1>Court Directory Administration</h1>
        <p>Manage public court locations, contact information, and hearing-calendar information. Never enter case records here.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="admcrisis-section">
        <h2>{editingId ? "Edit Court" : "Add Court"}</h2>
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Court Type</span>
            <select value={fields.courtType} onChange={(e) => setFields((f) => ({ ...f, courtType: e.target.value }))}>
              {COURT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
          </label>
          <label><span>Name</span><input value={fields.name} onChange={(e) => setFields((f) => ({ ...f, name: e.target.value }))} /></label>
          <label><span>Province</span><input value={fields.province} onChange={(e) => setFields((f) => ({ ...f, province: e.target.value }))} /></label>
          <label><span>City</span><input value={fields.city} onChange={(e) => setFields((f) => ({ ...f, city: e.target.value }))} /></label>
          <label><span>Address</span><input value={fields.address} onChange={(e) => setFields((f) => ({ ...f, address: e.target.value }))} /></label>
          <label><span>Phone</span><input value={fields.phone} onChange={(e) => setFields((f) => ({ ...f, phone: e.target.value }))} /></label>
          <label><span>Email</span><input value={fields.email} onChange={(e) => setFields((f) => ({ ...f, email: e.target.value }))} /></label>
          <label className="crisisform-full"><span>Hearing Calendar Info</span><textarea value={fields.hearingCalendarInfo} onChange={(e) => setFields((f) => ({ ...f, hearingCalendarInfo: e.target.value }))} placeholder="e.g. General sitting days/times — never specific case details" /></label>
          <label className="crisisform-full"><span>Hearing Calendar URL</span><input value={fields.hearingCalendarUrl} onChange={(e) => setFields((f) => ({ ...f, hearingCalendarUrl: e.target.value }))} /></label>
          <div className="crisisform-actions">
            <button type="submit">{editingId ? "Save Changes" : "Add Court"}</button>
            {editingId && <button type="button" onClick={cancelEdit}>Cancel</button>}
          </div>
        </form>
      </div>

      <div className="admcrisis-section">
        <h2>All Courts</h2>
        {loading ? (
          <p>Loading…</p>
        ) : courts.length === 0 ? (
          <p className="admcrisis-empty">No courts yet.</p>
        ) : (
          <div className="admcrisis-list">
            {courts.map((c) => (
              <div className="admcrisis-row" key={c.id}>
                <div className="admcrisis-row-inline">
                  <div className="admcrisis-row-title">
                    <strong>{c.name}</strong>
                    <span>{courtTypeLabel(c.courtType)} · {c.city}, {c.province}</span>
                  </div>
                  <span className="startup-badge">{c.isActive ? "Active" : "Inactive"}</span>
                </div>
                <div className="admcrisis-row-actions">
                  <button type="button" onClick={() => startEdit(c)}>Edit</button>
                  <button type="button" onClick={() => toggleActive(c)}>{c.isActive ? "Deactivate" : "Activate"}</button>
                  <button type="button" onClick={() => (staffPanelCourtId === c.id ? setStaffPanelCourtId(null) : openStaffPanel(c.id))}>
                    {staffPanelCourtId === c.id ? "Hide Staff" : "Manage Staff"}
                  </button>
                  <button type="button" className="admcrisis-reject" onClick={() => remove(c)}>Delete</button>
                </div>

                {staffPanelCourtId === c.id && (
                  <div className="admcrisis-section">
                    <h3>Staff for {c.name}</h3>
                    {(staffByCourtId[c.id] || []).length === 0 ? (
                      <p className="admcrisis-empty">No staff assigned yet.</p>
                    ) : (
                      <div className="admcrisis-list">
                        {staffByCourtId[c.id].map((entry) => (
                          <div className="admcrisis-row-inline" key={entry.id}>
                            <span>{entry.staffName} ({entry.staffEmail}) · {entry.status}</span>
                            <button type="button" onClick={() => toggleStaffStatus(c.id, entry)}>
                              {entry.status === "active" ? "Deactivate" : "Reactivate"}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <form onSubmit={searchStaffCandidates} className="admcrisis-row-inline">
                      <input
                        type="text"
                        placeholder="Search citizens by name, email, or citizen ID…"
                        value={staffSearch}
                        onChange={(e) => setStaffSearch(e.target.value)}
                      />
                      <button type="submit" disabled={searchingStaff}>{searchingStaff ? "Searching…" : "Search"}</button>
                    </form>
                    {staffMatches.map((profile) => (
                      <div className="admcrisis-row-inline" key={profile.id}>
                        <span>{[profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email}</span>
                        <button type="button" onClick={() => assignStaff(c.id, profile)}>Assign as Staff</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export default AdminCourtDirectory;
