import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { Link } from "react-router-dom";

// V10.0 Phase 0 audit fix: this page previously fetched six ENTIRE
// collections (including congoleseProfiles, with emails rendered directly
// in results) unconditionally on mount, before any search term was typed
// — on a route with no auth gate. Firestore rules still correctly
// filtered what came back per-document, but the page was downloading the
// full public directory to every visitor's browser as a side effect of
// merely loading, not of searching. Fixed by only querying once the
// visitor has actually typed something, debounced.
const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 350;

function GlobalSearch() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [results, setResults] = useState({
    people: [],
    jobs: [],
    scholarships: [],
    events: [],
    news: [],
    businesses: [],
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search.trim()), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    // Below the minimum length, showResults is already false (see below),
    // so stale `results` simply stop rendering — no need to clear them
    // here, which would mean calling setState synchronously in the effect
    // body on every keystroke below the threshold.
    if (debouncedSearch.length < MIN_QUERY_LENGTH) return;

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [peopleSnap, jobsSnap, scholarshipsSnap, eventsSnap, newsSnap, businessesSnap] = await Promise.all([
          getDocs(collection(db, "congoleseProfiles")),
          getDocs(collection(db, "jobs")),
          getDocs(collection(db, "scholarships")),
          getDocs(collection(db, "events")),
          getDocs(collection(db, "news")),
          getDocs(collection(db, "businesses")),
        ]);
        if (cancelled) return;
        setResults({
          people: peopleSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
          jobs: jobsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
          scholarships: scholarshipsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
          events: eventsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
          news: newsSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
          businesses: businessesSnap.docs.map((doc) => ({ id: doc.id, ...doc.data() })),
        });
      } catch (err) {
        if (!cancelled) {
          console.error("Failed to search:", err);
          setError("We couldn't complete this search right now. Please try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [debouncedSearch]);

  const match = (item) => {
    const text = JSON.stringify(item).toLowerCase();
    return text.includes(search.toLowerCase());
  };

  const showResults = debouncedSearch.length >= MIN_QUERY_LENGTH;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Global Search</h1>
        <p>Search people, jobs, scholarships, events, news, and businesses.</p>
      </div>

      <div className="register-form">
        <input
          type="text"
          placeholder="Search Congo Unity..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search Congo Unity"
        />
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {loading && <p>Searching…</p>}
      {!loading && search.trim().length > 0 && search.trim().length < MIN_QUERY_LENGTH && (
        <p>Keep typing — at least {MIN_QUERY_LENGTH} characters to search.</p>
      )}

      {showResults && !loading && (
        <div className="cards">
          <div className="card">
            <h3>👤 People</h3>
            {results.people.filter(match).slice(0, 5).map((person) => (
              <p key={person.id}>
                <Link to={`/profile/${encodeURIComponent(person.email)}`}>
                  {person.firstName} {person.lastName}
                </Link>{" "}
                — {person.province}
              </p>
            ))}
          </div>

          <div className="card">
            <h3>💼 Jobs</h3>
            {results.jobs.filter(match).slice(0, 5).map((job) => (
              <p key={job.id}>
                <strong>{job.title}</strong> — {job.company}
              </p>
            ))}
          </div>

          <div className="card">
            <h3>🎓 Scholarships</h3>
            {results.scholarships.filter(match).slice(0, 5).map((item) => (
              <p key={item.id}>
                <strong>{item.title}</strong> — {item.organization}
              </p>
            ))}
          </div>

          <div className="card">
            <h3>📅 Events</h3>
            {results.events.filter(match).slice(0, 5).map((event) => (
              <p key={event.id}>
                <strong>{event.title}</strong> — {event.location}
              </p>
            ))}
          </div>

          <div className="card">
            <h3>📰 News</h3>
            {results.news.filter(match).slice(0, 5).map((item) => (
              <p key={item.id}>
                <strong>{item.title}</strong> — {item.category}
              </p>
            ))}
          </div>

          <div className="card">
            <h3>🏢 Businesses</h3>
            {results.businesses.filter(match).slice(0, 5).map((business) => (
              <p key={business.id}>
                <strong>{business.name}</strong> — {business.city}, {business.country}
              </p>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

export default GlobalSearch;