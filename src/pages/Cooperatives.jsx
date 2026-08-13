import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { listPublicCooperatives } from "../services/cooperativesService";
import ReportContentButton from "../components/ReportContentButton";
import "./Crisis.css";

function Cooperatives() {
  const [cooperatives, setCooperatives] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        setCooperatives(await listPublicCooperatives());
      } catch (err) {
        console.error("Failed to load cooperatives:", err);
        setError("We couldn't load the cooperative directory right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    return cooperatives.filter((c) => {
      if (province.trim() && !(c.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${c.name} ${(c.mainProducts || []).join(" ")} ${c.city}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [cooperatives, search, province]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Agricultural Cooperatives</h1>
        <p>Verified agricultural cooperatives across the DRC.</p>
      </div>

      <div className="card">
        <p>Run or belong to a cooperative? Manage your cooperative or request to join one.</p>
        <Link to="/agriculture/cooperatives/mine"><button type="button">My Cooperatives</button></Link>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by name or product…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search cooperatives" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card">
          <h3>No cooperatives match your search</h3>
          <p>Try adjusting your filters, or check back soon.</p>
        </div>
      ) : (
        <div className="cards">
          {filtered.map((c) => (
            <div className="card" key={c.id}>
              <h3>{c.name}</h3>
              {c.status === "closed" && <p><strong>Closed</strong></p>}
              <p><strong>Location:</strong> {[c.city, c.territory, c.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {c.description && <p>{c.description}</p>}
              {c.mainProducts?.length > 0 && <p><strong>Main Products:</strong> {c.mainProducts.join(", ")}</p>}
              <p><strong>Members:</strong> {c.memberCount}</p>
              {c.leadership && <p><strong>Leadership:</strong> {c.leadership}</p>}
              {c.contactPhone && <p><strong>Phone:</strong> {c.contactPhone}</p>}
              {c.contactEmail && <p><strong>Email:</strong> {c.contactEmail}</p>}
              <ReportContentButton targetType="cooperative" targetId={c.id} targetTitle={c.name} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default Cooperatives;
