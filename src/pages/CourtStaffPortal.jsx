import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { listMyCourtStaffAssignments } from "../services/courtStaffService";
import { courtTypeLabel, getCourt, updateCourtHearingCalendar } from "../services/courtDirectoryService";
import "./Crisis.css";

function CourtStaffPortal() {
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const [courts, setCourts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [fieldsByCourtId, setFieldsByCourtId] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [savedId, setSavedId] = useState(null);

  const load = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const assignments = await listMyCourtStaffAssignments(uid);
      const courtDocs = (
        await Promise.all(assignments.map((a) => getCourt(a.courtId)))
      ).filter(Boolean);
      setCourts(courtDocs);
      setFieldsByCourtId(
        Object.fromEntries(
          courtDocs.map((c) => [c.id, {
            hearingCalendarInfo: c.hearingCalendarInfo || "",
            hearingCalendarUrl: c.hearingCalendarUrl || "",
          }])
        )
      );
    } catch (err) {
      console.error("Failed to load your assigned courts:", err);
      setError("We couldn't load your assigned courts right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthChecked(true);
      if (currentUser) await load(currentUser.uid);
      else setLoading(false);
    });
    return () => unsubscribe();
  }, [load]);

  const handleChange = (courtId, field, value) => {
    setFieldsByCourtId((prev) => ({ ...prev, [courtId]: { ...prev[courtId], [field]: value } }));
  };

  const save = async (courtId) => {
    setSavingId(courtId);
    setSavedId(null);
    setError("");
    try {
      await updateCourtHearingCalendar(courtId, fieldsByCourtId[courtId]);
      setSavedId(courtId);
    } catch (err) {
      console.error("Failed to update hearing calendar:", err);
      setError("Couldn't save this hearing calendar. Please try again.");
    } finally {
      setSavingId(null);
    }
  };

  if (!authChecked || loading) {
    return (
      <section className="register-section">
        <div className="register-header"><h1>Court Staff Portal</h1></div>
        <p>Loading…</p>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Court Staff Portal</h1>
          <p>Please log in to publish hearing-calendar information for your court.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Court Staff Portal</h1>
        <p>Publish public hearing/calendar information for the court(s) you're assigned to. No case records — location, contact, and general calendar info only.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {courts.length === 0 ? (
        <div className="card">
          <h3>No court assignments</h3>
          <p>You're not currently assigned as staff for any court. Contact the Justice Ministry if this is unexpected.</p>
        </div>
      ) : (
        <div className="cards">
          {courts.map((court) => (
            <div className="card" key={court.id}>
              <h3>{court.name}</h3>
              <p>{courtTypeLabel(court.courtType)} · {[court.city, court.province].filter(Boolean).join(", ") || "Not specified"}</p>

              <label>
                <span>Hearing Calendar Info</span>
                <textarea
                  value={fieldsByCourtId[court.id]?.hearingCalendarInfo || ""}
                  onChange={(e) => handleChange(court.id, "hearingCalendarInfo", e.target.value)}
                  placeholder="e.g. Civil hearings held Tuesdays and Thursdays, 9am-1pm"
                />
              </label>
              <label>
                <span>Hearing Calendar URL (optional)</span>
                <input
                  type="text"
                  value={fieldsByCourtId[court.id]?.hearingCalendarUrl || ""}
                  onChange={(e) => handleChange(court.id, "hearingCalendarUrl", e.target.value)}
                  placeholder="Link to a published calendar, if any"
                />
              </label>

              <button type="button" onClick={() => save(court.id)} disabled={savingId === court.id}>
                {savingId === court.id ? "Saving…" : "Save"}
              </button>
              {savedId === court.id && <p>Saved.</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default CourtStaffPortal;
