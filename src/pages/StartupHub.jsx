import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { listApprovedStartups } from "../services/startupsService";
import { listActivePrograms } from "../services/startupProgramsService";
import { listActiveOpportunities } from "../services/startupOpportunitiesService";
import { getMyMentorProfile, listActiveMentors, saveMyMentorProfile } from "../services/mentorsService";
import { listMentorshipRequestsForMentor, respondToMentorshipRequest } from "../services/startupMentorshipService";
import { listMyFounderInvites, respondToFounderInvite } from "../services/startupFounderLinksService";
import {
  STARTUP_STAGES,
  programTypeLabel,
  opportunityTypeLabel,
  stageLabel,
} from "../services/startupTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";

function StartupHub() {
  const [user, setUser] = useState(null);
  const [startups, setStartups] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [opportunities, setOpportunities] = useState([]);
  const [mentors, setMentors] = useState([]);
  const [myMentorProfile, setMyMentorProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [industryFilter, setIndustryFilter] = useState("");
  const [provinceFilter, setProvinceFilter] = useState("");
  const [stageFilter, setStageFilter] = useState("all");

  const [mentorName, setMentorName] = useState("");
  const [mentorExpertise, setMentorExpertise] = useState("");
  const [mentorBio, setMentorBio] = useState("");
  const [mentorContact, setMentorContact] = useState("");
  const [showMentorForm, setShowMentorForm] = useState(false);
  const [savingMentor, setSavingMentor] = useState(false);

  const [mentorshipRequests, setMentorshipRequests] = useState([]);
  const [founderInvites, setFounderInvites] = useState([]);
  const [savedOpportunityIds, setSavedOpportunityIds] = useState({});

  const loadAll = useCallback(async (uid) => {
    setLoading(true);
    setError("");
    try {
      const [startupsData, programsData, opportunitiesData, mentorsData] = await Promise.all([
        listApprovedStartups(),
        listActivePrograms(),
        listActiveOpportunities(),
        listActiveMentors(),
      ]);
      setStartups(startupsData);
      setPrograms(programsData);
      setOpportunities(opportunitiesData);
      setMentors(mentorsData);

      if (uid) {
        const mentorProfile = await getMyMentorProfile(uid);
        if (mentorProfile) {
          setMyMentorProfile(mentorProfile);
          setMentorName(mentorProfile.name || "");
          setMentorExpertise(mentorProfile.expertise || "");
          setMentorBio(mentorProfile.bio || "");
          setMentorContact(mentorProfile.contactMethod || "");
          setMentorshipRequests(await listMentorshipRequestsForMentor(uid));
        }
        setFounderInvites((await listMyFounderInvites(uid)).filter((i) => i.status === "pending"));

        const savedSnap = await getDocs(
          query(collection(db, "savedItems"), where("userEmail", "==", auth.currentUser.email), where("type", "==", "startup_opportunity"))
        );
        const savedMap = {};
        savedSnap.docs.forEach((d) => {
          const data = d.data();
          if (data.removed !== true) savedMap[data.opportunityId] = d.id;
        });
        setSavedOpportunityIds(savedMap);
      }
    } catch (err) {
      console.error("Failed to load Startup Hub:", err);
      setError("We couldn't load the Startup Hub right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      loadAll(currentUser?.uid);
    });
    return () => unsubscribe();
  }, [loadAll]);

  const filteredStartups = useMemo(() => {
    return startups.filter((s) => {
      if (stageFilter !== "all" && s.stage !== stageFilter) return false;
      if (industryFilter.trim() && !(s.industry || "").toLowerCase().includes(industryFilter.trim().toLowerCase())) return false;
      if (provinceFilter.trim() && !(s.province || "").toLowerCase().includes(provinceFilter.trim().toLowerCase())) return false;
      if (search.trim()) {
        const haystack = `${s.name} ${s.tagline} ${s.description}`.toLowerCase();
        if (!haystack.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [startups, search, industryFilter, provinceFilter, stageFilter]);

  const toggleSaveOpportunity = async (opportunity) => {
    if (!user) {
      alert("Please log in to save opportunities.");
      return;
    }
    try {
      const savedId = savedOpportunityIds[opportunity.id];
      if (savedId) {
        await updateDoc(doc(db, "savedItems", savedId), { removed: true });
        setSavedOpportunityIds((prev) => {
          const next = { ...prev };
          delete next[opportunity.id];
          return next;
        });
      } else {
        const ref = await addDoc(collection(db, "savedItems"), {
          userEmail: user.email,
          type: "startup_opportunity",
          opportunityId: opportunity.id,
          title: opportunity.name,
          description: opportunityTypeLabel(opportunity.opportunityType),
          link: "/startups",
          removed: false,
          createdAt: serverTimestamp(),
        });
        setSavedOpportunityIds((prev) => ({ ...prev, [opportunity.id]: ref.id }));
      }
    } catch (err) {
      console.error("Failed to save/unsave opportunity:", err);
      setError("Couldn't update your saved items. Please try again.");
    }
  };

  const respondMentorship = async (mentorshipRequest, accept) => {
    try {
      await respondToMentorshipRequest(user, mentorshipRequest, accept);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to respond to mentorship request:", err);
      setError("Couldn't update this request. Please try again.");
    }
  };

  const respondFounderInvite = async (invite, accept) => {
    try {
      await respondToFounderInvite(invite.startupId, user.uid, accept);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to respond to founder invite:", err);
      setError("Couldn't update this invite. Please try again.");
    }
  };

  const submitMentorProfile = async (e) => {
    e.preventDefault();
    if (!mentorName.trim() || !mentorExpertise.trim() || !mentorContact.trim()) {
      setError("Name, expertise, and a contact method are required to become a mentor.");
      return;
    }
    setSavingMentor(true);
    try {
      await saveMyMentorProfile(user.uid, {
        name: mentorName.trim(), expertise: mentorExpertise.trim(),
        bio: mentorBio.trim(), contactMethod: mentorContact.trim(),
      });
      setShowMentorForm(false);
      await loadAll(user.uid);
    } catch (err) {
      console.error("Failed to save mentor profile:", err);
      setError("Couldn't save your mentor profile. Please try again.");
    } finally {
      setSavingMentor(false);
    }
  };

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Startup Hub</h1>
        <p>Discover Congolese startups, incubators, accelerators, grants, competitions, and mentors.</p>
      </div>

      <div className="startup-actions">
        {user ? (
          <Link to="/startups/create"><button>List Your Startup</button></Link>
        ) : (
          <Link to="/login"><button>Log In to List a Startup</button></Link>
        )}
        {user && <Link to="/my-startups"><button type="button">My Startups</button></Link>}
        {user && !myMentorProfile && (
          <button type="button" onClick={() => setShowMentorForm((v) => !v)}>
            {showMentorForm ? "Cancel" : "Become a Mentor"}
          </button>
        )}
      </div>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {founderInvites.length > 0 && (
        <div className="card">
          <h3>Founder Invites</h3>
          {founderInvites.map((invite) => (
            <div className="startup-actions" key={invite.id}>
              <span>You've been invited as a founder of a startup.</span>
              <button type="button" onClick={() => respondFounderInvite(invite, true)}>Accept</button>
              <button type="button" onClick={() => respondFounderInvite(invite, false)}>Decline</button>
            </div>
          ))}
        </div>
      )}

      {myMentorProfile && mentorshipRequests.filter((r) => r.status === "pending").length > 0 && (
        <div className="card">
          <h3>Mentorship Requests</h3>
          {mentorshipRequests.filter((r) => r.status === "pending").map((req) => (
            <div className="startup-actions" key={req.id}>
              <span>{req.startupName} requested mentorship: "{req.message}"</span>
              <button type="button" onClick={() => respondMentorship(req, true)}>Accept</button>
              <button type="button" onClick={() => respondMentorship(req, false)}>Decline</button>
            </div>
          ))}
        </div>
      )}

      {showMentorForm && (
        <form className="register-form crisisform" onSubmit={submitMentorProfile}>
          <label><span>Name</span><input value={mentorName} onChange={(e) => setMentorName(e.target.value)} /></label>
          <label><span>Area of Expertise</span><input value={mentorExpertise} onChange={(e) => setMentorExpertise(e.target.value)} placeholder="e.g. Fundraising, Product, Marketing" /></label>
          <label className="crisisform-full"><span>Bio</span><textarea value={mentorBio} onChange={(e) => setMentorBio(e.target.value)} /></label>
          <label className="crisisform-full"><span>Contact Method</span><input value={mentorContact} onChange={(e) => setMentorContact(e.target.value)} placeholder="e.g. LinkedIn URL or email" /></label>
          <div className="crisisform-actions">
            <button type="submit" disabled={savingMentor}>{savingMentor ? "Saving…" : "Save Mentor Profile"}</button>
          </div>
        </form>
      )}

      <h2>Startups</h2>
      <div className="startup-filters">
        <input type="text" placeholder="Search startups…" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search startups" />
        <input type="text" placeholder="Industry…" value={industryFilter} onChange={(e) => setIndustryFilter(e.target.value)} aria-label="Filter by industry" />
        <input type="text" placeholder="Province…" value={provinceFilter} onChange={(e) => setProvinceFilter(e.target.value)} aria-label="Filter by province" />
        <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)} aria-label="Filter by stage">
          <option value="all">All Stages</option>
          {STARTUP_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>

      {loading ? (
        <p>Loading…</p>
      ) : filteredStartups.length === 0 ? (
        <p className="startup-empty">No startups match your search.</p>
      ) : (
        <div className="cards">
          {filteredStartups.map((s) => (
            <div className="card" key={s.id}>
              <span className="startup-badge">{stageLabel(s.stage)}</span>
              <span className="startup-badge">✓ Verified</span>
              <h3>{s.name}</h3>
              <p>{s.tagline}</p>
              <p><strong>Industry:</strong> {s.industry} {s.city && `· ${s.city}, ${s.province}`}</p>
              <Link to={`/startups/${s.id}`}><button type="button">View Details</button></Link>
            </div>
          ))}
        </div>
      )}

      <h2>Incubators &amp; Accelerators</h2>
      {programs.length === 0 ? (
        <p className="startup-empty">None listed yet.</p>
      ) : (
        <div className="cards">
          {programs.map((p) => (
            <div className="card" key={p.id}>
              <span className="startup-badge">{programTypeLabel(p.programType)}</span>
              <h3>{p.name}</h3>
              <p>{p.description}</p>
              {p.organization && <p><strong>Organization:</strong> {p.organization}</p>}
              {p.applicationUrl && <p><a href={p.applicationUrl} target="_blank" rel="noopener noreferrer">Apply / Learn More</a></p>}
            </div>
          ))}
        </div>
      )}

      <h2>Grants &amp; Competitions</h2>
      {opportunities.length === 0 ? (
        <p className="startup-empty">None listed yet.</p>
      ) : (
        <div className="cards">
          {opportunities.map((o) => (
            <div className="card" key={o.id}>
              <span className="startup-badge">{opportunityTypeLabel(o.opportunityType)}</span>
              <h3>{o.name}</h3>
              <p>{o.description}</p>
              {o.deadline && <p><strong>Deadline:</strong> {o.deadline}</p>}
              {o.applicationUrl && <p><a href={o.applicationUrl} target="_blank" rel="noopener noreferrer">Apply / Learn More</a></p>}
              {user && (
                <button type="button" onClick={() => toggleSaveOpportunity(o)}>
                  {savedOpportunityIds[o.id] ? "Unsave" : "Save"}
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <h2>Mentors</h2>
      {mentors.length === 0 ? (
        <p className="startup-empty">No mentors listed yet.</p>
      ) : (
        <div className="cards">
          {mentors.map((m) => (
            <div className="card" key={m.id}>
              <h3>{m.name}</h3>
              <p><strong>Expertise:</strong> {m.expertise}</p>
              {m.bio && <p>{m.bio}</p>}
              <p><strong>Contact:</strong> {m.contactMethod}</p>
            </div>
          ))}
        </div>
      )}

      <h2>Startup Events</h2>
      <p>Pitch nights, founder meetups, and demo days are hosted through the existing Events &amp; Meetups module.</p>
      <Link to="/events"><button type="button">Browse Events</button></Link>
    </section>
  );
}

export default StartupHub;
