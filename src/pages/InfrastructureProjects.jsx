import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listPublicInfrastructureProjects } from "../services/infrastructureProjectsService";
import {
  PROJECT_STAGE_LABELS, infrastructureTypeLabel, projectStageBadgeSuffix,
} from "../services/infrastructureV9Types";
import ReportContentButton from "../components/ReportContentButton";
import "./Crisis.css";
import "./AdminCrisis.css";

// Public Project Transparency (Phase 26) + Citizen Following (Phase 27,
// reusing the generic savedItems collection exactly the way AgricultureHub.jsx
// already reuses it for "save a grant" — no new following infrastructure).
function InfrastructureProjects() {
  const [user, setUser] = useState(null);
  const [projects, setProjects] = useState([]);
  const [followedIds, setFollowedIds] = useState(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [province, setProvince] = useState("");
  const [stage, setStage] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listPublicInfrastructureProjects();
        setProjects(data);
        if (user) {
          const savedSnap = await getDocs(
            query(collection(db, "savedItems"), where("userEmail", "==", user.email), where("type", "==", "infrastructureProject"))
          );
          setFollowedIds(new Set(
            savedSnap.docs.filter((d) => d.data().removed !== true).map((d) => d.data().projectId)
          ));
        }
      } catch (err) {
        console.error("Failed to load infrastructure projects:", err);
        setError("We couldn't load infrastructure projects right now. Please try again.");
      } finally {
        setLoading(false);
      }
    })();
  }, [user]);

  const toggleFollow = async (project) => {
    if (!user) return;
    try {
      if (followedIds.has(project.id)) {
        const existing = await getDocs(
          query(collection(db, "savedItems"), where("userEmail", "==", user.email), where("type", "==", "infrastructureProject"), where("projectId", "==", project.id))
        );
        await Promise.all(existing.docs.map((d) => updateDoc(doc(db, "savedItems", d.id), { removed: true })));
        setFollowedIds((prev) => { const next = new Set(prev); next.delete(project.id); return next; });
      } else {
        await addDoc(collection(db, "savedItems"), {
          userEmail: user.email, type: "infrastructureProject", projectId: project.id,
          removed: false, createdAt: serverTimestamp(),
        });
        setFollowedIds((prev) => new Set(prev).add(project.id));
      }
    } catch (err) {
      console.error("Failed to toggle follow:", err);
      setError("Couldn't update your followed projects. Please try again.");
    }
  };

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (stage && p.stage !== stage) return false;
      if (province.trim() && !(p.province || "").toLowerCase().includes(province.trim().toLowerCase())) return false;
      if (search.trim() && !p.name.toLowerCase().includes(search.trim().toLowerCase())) return false;
      return true;
    });
  }, [projects, stage, province, search]);

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Infrastructure Projects</h1>
        <p>Public infrastructure project transparency across the DRC. Prototype/demo records are clearly marked.</p>
      </div>

      <div className="crisiscenter-filters">
        <input type="text" placeholder="Search by project name…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search projects" />
        <input type="text" placeholder="Province…" value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Filter by province" />
        <select value={stage} onChange={(e) => setStage(e.target.value)} aria-label="Filter by stage">
          <option value="">All Stages</option>
          {Object.entries(PROJECT_STAGE_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : filtered.length === 0 ? (
        <div className="card"><h3>No projects match your search</h3></div>
      ) : (
        <div className="cards">
          {filtered.map((p) => (
            <div className="card" key={p.id}>
              <span className="startup-badge">{infrastructureTypeLabel(p.infrastructureType)}</span>
              {p.isPrototype && <span className="startup-badge">Prototype/Demo Record</span>}
              <span className={`crisis-status-badge crisis-status-${projectStageBadgeSuffix(p.stage)}`}>{PROJECT_STAGE_LABELS[p.stage]}</span>
              <h3>{p.name}</h3>
              <p><strong>Location:</strong> {[p.territory, p.province].filter(Boolean).join(", ") || "Not specified"}</p>
              {p.description && <p>{p.description}</p>}
              {p.responsibleAuthority && <p><strong>Responsible Authority:</strong> {p.responsibleAuthority}</p>}
              {p.contractorName && <p><strong>Contractor:</strong> {p.contractorName}</p>}
              <p><strong>Progress:</strong> {p.progressPercentage}%</p>
              {(p.startDate || p.expectedCompletionDate) && (
                <p><strong>Timeline:</strong> {p.startDate || "—"} to {p.expectedCompletionDate || "—"}</p>
              )}
              {p.budgetAuthorized && p.budgetAmount && <p><strong>Authorized Budget:</strong> {p.budgetAmount}</p>}
              {p.publicUpdates?.length > 0 && (
                <div>
                  <strong>Recent Updates:</strong>
                  {p.publicUpdates.slice(-3).reverse().map((u, i) => <p key={i}>{u.date}: {u.message}</p>)}
                </div>
              )}
              {user && (
                <button type="button" onClick={() => toggleFollow(p)}>
                  {followedIds.has(p.id) ? "Unfollow" : "Follow"}
                </button>
              )}
              <ReportContentButton targetType="infrastructureProject" targetId={p.id} targetTitle={p.name} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default InfrastructureProjects;
