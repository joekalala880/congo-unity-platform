import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { Link } from "react-router-dom";
import { auth } from "../firebase";
import { listMySavedItems, removeSavedItem } from "../services/savedItemsService";

const PAGE_SIZE = 12;

function SavedItems() {
  const [user, setUser] = useState(null);
  const [savedItems, setSavedItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const fetchSavedItems = async (email) => {
    setLoading(true);
    setError("");
    try {
      setSavedItems(await listMySavedItems(email));
    } catch (err) {
      console.error("Failed to load saved items:", err);
      setError("We couldn't load your saved items right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        fetchSavedItems(currentUser.email);
      } else {
        setLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  const handleRemove = async (id) => {
    try {
      await removeSavedItem(id);
      setSavedItems((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      console.error("Failed to remove saved item:", err);
      setError("Couldn't remove that item. Please try again.");
    }
  };

  const availableTypes = [...new Set(savedItems.map((item) => item.type).filter(Boolean))].sort();
  const filtered = typeFilter === "all" ? savedItems : savedItems.filter((item) => item.type === typeFilter);
  const visible = filtered.slice(0, visibleCount);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>⭐ Saved Items</h1>
        <p>Your favorite jobs, businesses, startups, grants, projects, and more — all in one place.</p>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {!loading && !user && <p className="wallet-empty">Please log in to view your saved items.</p>}

      {!loading && availableTypes.length > 1 && (
        <div className="search-filter-tabs" role="tablist" aria-label="Saved item category">
          <button
            type="button"
            role="tab"
            aria-selected={typeFilter === "all"}
            className={typeFilter === "all" ? "search-filter-tab search-filter-tab--active" : "search-filter-tab"}
            onClick={() => { setTypeFilter("all"); setVisibleCount(PAGE_SIZE); }}
          >
            All
          </button>
          {availableTypes.map((type) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={typeFilter === type}
              className={typeFilter === type ? "search-filter-tab search-filter-tab--active" : "search-filter-tab"}
              onClick={() => { setTypeFilter(type); setVisibleCount(PAGE_SIZE); }}
            >
              {type}
            </button>
          ))}
        </div>
      )}

      <div className="cards">
        {loading ? (
          <p>Loading…</p>
        ) : !user ? null : filtered.length === 0 ? (
          <div className="card">
            <h3>No saved items{typeFilter !== "all" ? ` in "${typeFilter}"` : ""}</h3>
            <p>Save something to see it here.</p>
          </div>
        ) : (
          visible.map((item) => (
            <div className="card" key={item.id}>
              <h3>{item.title}</h3>

              <p>
                <strong>Type:</strong> {item.type}
              </p>

              <p>{item.description}</p>

              {item.link && (
                <Link to={item.link}>
                  <button type="button">Open</button>
                </Link>
              )}

              <button type="button" onClick={() => handleRemove(item.id)}>
                Remove
              </button>
            </div>
          ))
        )}
      </div>

      {!loading && filtered.length > visibleCount && (
        <div className="govdash-links">
          <button type="button" className="search-load-more" onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}>
            Show more
          </button>
        </div>
      )}
    </section>
  );
}

export default SavedItems;
