import { useEffect, useState } from "react";
import { collection, getDocs, query, where } from "firebase/firestore";
import { db } from "../firebase";
import { Link } from "react-router-dom";
import { listPublishedJobs } from "../services/jobsService";
import { listPublishedEvents } from "../services/eventsService";
import { listApprovedBusinesses } from "../services/businessesService";
import { listActiveHospitals } from "../services/hospitalsService";
import { listActiveSchools } from "../services/schoolsService";
import { listActiveLegalAidResources } from "../services/legalAidService";

// V10.0 Phase 2 (Universal Search): every source here is a PUBLIC
// collection already reachable by Firestore rules to signed-out
// visitors. This page never queries a private collection
// (serviceApplications, notifications, messages, etc.) — permission
// scoping stays entirely with Firestore rules, this page just decides
// what's worth showing a search box for. Reuses each domain's own
// service function instead of raw Firestore calls where one exists
// (jobs, events, businesses, hospitals, schools, legal aid); scholarships,
// news and people have no dedicated service layer anywhere else in the
// app either, so this page's existing raw query for those stays as-is
// rather than inventing a one-off service just for search.
const MIN_QUERY_LENGTH = 2;
const DEBOUNCE_MS = 350;
const PREVIEW_PER_CATEGORY = 5;
const PAGE_SIZE = 10;

const CATEGORIES = [
  { key: "all", label: "All" },
  { key: "people", label: "People" },
  { key: "jobs", label: "Jobs" },
  { key: "scholarships", label: "Scholarships" },
  { key: "events", label: "Events" },
  { key: "news", label: "News" },
  { key: "businesses", label: "Businesses" },
  { key: "hospitals", label: "Hospitals" },
  { key: "schools", label: "Schools" },
  { key: "legalAid", label: "Legal Aid" },
];

async function fetchCategory(key) {
  switch (key) {
    case "people":
      // V12.0 "Public Internet Launch" fix — public, unguarded page; see
      // Directory.jsx for why this must be visibility-filtered.
      return (
        await getDocs(query(collection(db, "congoleseProfiles"), where("visibility", "==", "public")))
      ).docs.map((d) => ({ id: d.id, ...d.data() }));
    case "jobs":
      return listPublishedJobs();
    case "scholarships":
      return (await getDocs(collection(db, "scholarships"))).docs.map((d) => ({ id: d.id, ...d.data() }));
    case "events":
      return listPublishedEvents();
    case "news":
      return (await getDocs(collection(db, "news"))).docs.map((d) => ({ id: d.id, ...d.data() }));
    case "businesses":
      return listApprovedBusinesses();
    case "hospitals":
      return listActiveHospitals();
    case "schools":
      return listActiveSchools();
    case "legalAid":
      return listActiveLegalAidResources();
    default:
      return [];
  }
}

function GlobalSearch() {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [results, setResults] = useState({});
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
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
      setVisibleCount(PAGE_SIZE);
      try {
        const keys = category === "all" ? CATEGORIES.filter((c) => c.key !== "all").map((c) => c.key) : [category];
        const lists = await Promise.all(keys.map(fetchCategory));
        if (cancelled) return;
        const next = {};
        keys.forEach((key, i) => {
          next[key] = lists[i];
        });
        setResults(next);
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
  }, [debouncedSearch, category]);

  const match = (item) => {
    const text = JSON.stringify(item).toLowerCase();
    return text.includes(search.toLowerCase());
  };

  const showResults = debouncedSearch.length >= MIN_QUERY_LENGTH;
  const isSingleCategory = category !== "all";
  const matchedInSingleCategory = isSingleCategory ? (results[category] || []).filter(match) : [];
  const hasAnyMatch = isSingleCategory
    ? matchedInSingleCategory.length > 0
    : Object.values(results).some((list) => (list || []).filter(match).length > 0);

  const renderCard = (item, key) => {
    switch (key) {
      case "people":
        return (
          <p key={item.id}>
            <Link to={`/profile/${encodeURIComponent(item.email)}`}>{item.firstName} {item.lastName}</Link> — {item.province}
          </p>
        );
      case "jobs":
        return <p key={item.id}><strong>{item.title}</strong> — {item.company}</p>;
      case "scholarships":
        return <p key={item.id}><strong>{item.title}</strong> — {item.organization}</p>;
      case "events":
        return <p key={item.id}><strong>{item.title}</strong> — {item.location}</p>;
      case "news":
        return <p key={item.id}><strong>{item.title}</strong> — {item.category}</p>;
      case "businesses":
        return <p key={item.id}><strong>{item.businessName}</strong> — {item.city}, {item.country}</p>;
      case "hospitals":
        return <p key={item.id}><Link to={`/health/facilities/${item.id}`}><strong>{item.name}</strong></Link> — {item.city}, {item.province}</p>;
      case "schools":
        return <p key={item.id}><strong>{item.name}</strong> — {item.city}, {item.province}</p>;
      case "legalAid":
        return <p key={item.id}><strong>{item.name}</strong> — {item.city}, {item.province}</p>;
      default:
        return null;
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Global Search</h1>
        <p>Search people, jobs, scholarships, events, news, businesses, hospitals, schools, and legal aid.</p>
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

      <div className="search-filter-tabs" role="tablist" aria-label="Search category">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            role="tab"
            aria-selected={category === c.key}
            className={category === c.key ? "search-filter-tab search-filter-tab--active" : "search-filter-tab"}
            onClick={() => { setCategory(c.key); setVisibleCount(PAGE_SIZE); }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}
      {loading && <p>Searching…</p>}
      {!loading && search.trim().length > 0 && search.trim().length < MIN_QUERY_LENGTH && (
        <p>Keep typing — at least {MIN_QUERY_LENGTH} characters to search.</p>
      )}
      {!loading && !error && showResults && !hasAnyMatch && (
        <p className="db-empty">No results for "{debouncedSearch}".</p>
      )}

      {showResults && !loading && isSingleCategory && matchedInSingleCategory.length > 0 && (
        <div className="card search-results-card">
          {matchedInSingleCategory.slice(0, visibleCount).map((item) => renderCard(item, category))}
          {matchedInSingleCategory.length > visibleCount && (
            <button type="button" className="search-load-more" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
              Show more
            </button>
          )}
        </div>
      )}

      {showResults && !loading && !isSingleCategory && (
        <div className="cards">
          {CATEGORIES.filter((c) => c.key !== "all").map((c) => {
            const matched = (results[c.key] || []).filter(match);
            if (matched.length === 0) return null;
            return (
              <div className="card" key={c.key}>
                <h3>{c.label}</h3>
                {matched.slice(0, PREVIEW_PER_CATEGORY).map((item) => renderCard(item, c.key))}
                {matched.length > PREVIEW_PER_CATEGORY && (
                  <button
                    type="button"
                    className="search-load-more"
                    onClick={() => { setCategory(c.key); setVisibleCount(PAGE_SIZE); }}
                  >
                    See all {matched.length} in {c.label}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

export default GlobalSearch;
