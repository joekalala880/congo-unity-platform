import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { addStartupStaff, listStartupStaff, setStartupStaffStatus } from "../services/startupStaffService";

// Owner-side staff roster — an active entry grants edit rights on the
// startup's content (see isActiveStartupStaff() in firestore.rules),
// never verification rights.
function StartupStaffManager({ startup, owner }) {
  const [staff, setStaff] = useState([]);
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  const loadStaff = useCallback(async () => {
    try {
      setStaff(await listStartupStaff(startup.id));
    } catch (err) {
      console.error("Failed to load startup staff:", err);
    }
  }, [startup.id]);

  useEffect(() => {
    (async () => {
      await loadStaff();
    })();
  }, [loadStaff]);

  const searchCitizens = async (e) => {
    e.preventDefault();
    if (!search.trim()) return;
    setSearching(true);
    setMatches([]);
    setError("");
    try {
      // V12.0 "Public Internet Launch" fix — an unfiltered read here
      // returns every profile regardless of visibility to any signed-in
      // startup owner (see Directory.jsx). Non-public citizens won't
      // surface in this search, an accepted trade-off for this feature.
      const snap = await getDocs(
        query(collection(db, "congoleseProfiles"), where("visibility", "==", "public"))
      );
      const needle = search.trim().toLowerCase();
      const found = snap.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .filter((p) =>
          [p.email, p.firstName, p.lastName].filter(Boolean).some((v) => v.toLowerCase().includes(needle))
        )
        .slice(0, 10);
      setMatches(found);
      if (found.length === 0) setError("No citizen matches that search.");
    } catch (err) {
      console.error("Failed to search citizens:", err);
      setError("Search failed. Please try again.");
    } finally {
      setSearching(false);
    }
  };

  const addStaff = async (profile) => {
    try {
      const staffName = [profile.firstName, profile.lastName].filter(Boolean).join(" ") || profile.email;
      await addStartupStaff(owner, startup.id, { staffUserId: profile.id, staffName });
      setMatches([]);
      setSearch("");
      await loadStaff();
    } catch (err) {
      console.error("Failed to add startup staff:", err);
      setError("Couldn't add this staff member. Please try again.");
    }
  };

  const toggleStatus = async (member) => {
    try {
      await setStartupStaffStatus(startup.id, member.staffUserId, member.status === "active" ? "inactive" : "active");
      await loadStaff();
    } catch (err) {
      console.error("Failed to update staff status:", err);
      setError("Couldn't update this staff member. Please try again.");
    }
  };

  return (
    <div className="admcrisis-section">
      <h2>Startup Staff</h2>
      <p>Staff you add here can edit this startup's profile alongside you.</p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {staff.length === 0 ? (
        <p className="admcrisis-empty">No staff added yet.</p>
      ) : (
        <div className="admcrisis-list">
          {staff.map((member) => (
            <div className="admcrisis-row-inline" key={member.id}>
              <span>{member.staffName} — {member.status}</span>
              <button type="button" onClick={() => toggleStatus(member)}>
                {member.status === "active" ? "Deactivate" : "Reactivate"}
              </button>
            </div>
          ))}
        </div>
      )}

      <form className="admcrisis-row-actions" onSubmit={searchCitizens}>
        <input type="text" placeholder="Search by name or email…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search citizens to add as staff" />
        <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button>
      </form>
      {matches.map((profile) => (
        <div className="admcrisis-row-inline" key={profile.id}>
          <span>{profile.firstName} {profile.lastName} ({profile.email})</span>
          <button type="button" onClick={() => addStaff(profile)}>Add as Staff</button>
        </div>
      ))}
    </div>
  );
}

export default StartupStaffManager;
