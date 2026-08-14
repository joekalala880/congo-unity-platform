import { useCallback, useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import {
  getPublicFounderSummary,
  inviteFounder,
  listAcceptedFoundersForStartup,
} from "../services/startupFounderLinksService";

// Owner-side founder invite/manage panel — the founder must accept
// themselves (see MyStartups.jsx's "Founder Invites" panel) before they
// show up publicly on the startup's page. "Do not duplicate sensitive
// profile data": only a live, safe-fields-only lookup is ever displayed.
function StartupFounderManager({ startup, owner }) {
  const [links, setLinks] = useState([]);
  const [summaries, setSummaries] = useState({});
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");

  const loadLinks = useCallback(async () => {
    try {
      const data = await listAcceptedFoundersForStartup(startup.id);
      setLinks(data);
      const entries = await Promise.all(
        data.map(async (link) => [link.founderUserId, await getPublicFounderSummary(link.founderUserId)])
      );
      setSummaries(Object.fromEntries(entries));
    } catch (err) {
      console.error("Failed to load founder links:", err);
    }
  }, [startup.id]);

  useEffect(() => {
    (async () => {
      await loadLinks();
    })();
  }, [loadLinks]);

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

  const invite = async (profile) => {
    try {
      await inviteFounder(owner, startup.id, profile.id);
      setMatches([]);
      setSearch("");
      await loadLinks();
    } catch (err) {
      console.error("Failed to invite founder:", err);
      setError("Couldn't send that invite. Please try again.");
    }
  };

  return (
    <div className="admcrisis-section">
      <h2>Founders (Linked Profiles)</h2>
      <p>Invite a citizen to be publicly listed as a founder — they must accept before appearing on your startup's page.</p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {links.length === 0 ? (
        <p className="admcrisis-empty">No accepted founder links yet.</p>
      ) : (
        <div className="admcrisis-list">
          {links.map((link) => {
            const summary = summaries[link.founderUserId];
            return (
              <div className="admcrisis-row-inline" key={link.id}>
                <span>{summary ? `${summary.firstName} ${summary.lastName}`.trim() : link.founderUserId}</span>
                <span>Accepted</span>
              </div>
            );
          })}
        </div>
      )}

      <form className="admcrisis-row-actions" onSubmit={searchCitizens}>
        <input type="text" placeholder="Search by name or email…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search citizens to invite as founder" />
        <button type="submit" disabled={searching}>{searching ? "Searching…" : "Search"}</button>
      </form>
      {matches.map((profile) => (
        <div className="admcrisis-row-inline" key={profile.id}>
          <span>{profile.firstName} {profile.lastName} ({profile.email})</span>
          <button type="button" onClick={() => invite(profile)}>Invite as Founder</button>
        </div>
      ))}
    </div>
  );
}

export default StartupFounderManager;
