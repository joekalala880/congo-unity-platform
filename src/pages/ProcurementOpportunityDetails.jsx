import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, updateDoc, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { getOpportunity, expressInterest } from "../services/procurementService";
import { listMyRegistrations } from "../services/businessRegistryService";
import { procurementCategoryLabel } from "../services/procurementTypes";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function ProcurementOpportunityDetails() {
  const { id } = useParams();
  const [user, setUser] = useState(null);
  const [opportunity, setOpportunity] = useState(null);
  const [registrations, setRegistrations] = useState([]);
  const [selectedRegistration, setSelectedRegistration] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [savedItemId, setSavedItemId] = useState(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          const regs = await listMyRegistrations(currentUser.uid);
          const active = regs.filter((r) => r.status === "active");
          setRegistrations(active);
          if (active.length > 0) setSelectedRegistration(active[0].registrationNumber);
        } catch (err) {
          console.error("Failed to load your business registrations:", err);
        }

        try {
          const savedSnap = await getDocs(
            query(
              collection(db, "savedItems"),
              where("userEmail", "==", currentUser.email),
              where("type", "==", "procurement"),
              where("opportunityId", "==", id)
            )
          );
          const activeSaved = savedSnap.docs.find((d) => d.data().removed !== true);
          if (activeSaved) {
            setIsSaved(true);
            setSavedItemId(activeSaved.id);
          }
        } catch (err) {
          console.error("Failed to check saved status:", err);
        }
      }
    });
    return () => unsubscribe();
  }, [id]);

  const toggleSave = async () => {
    if (!user) {
      alert("Please log in to save procurement opportunities.");
      return;
    }
    try {
      if (isSaved && savedItemId) {
        await updateDoc(doc(db, "savedItems", savedItemId), { removed: true });
        setIsSaved(false);
        setSavedItemId(null);
      } else {
        const ref = await addDoc(collection(db, "savedItems"), {
          userEmail: user.email,
          type: "procurement",
          opportunityId: id,
          title: opportunity.title,
          description: `${procurementCategoryLabel(opportunity.category)} · ${opportunity.ministryCode}`,
          link: `/procurement/${id}`,
          removed: false,
          createdAt: serverTimestamp(),
        });
        setIsSaved(true);
        setSavedItemId(ref.id);
      }
    } catch (err) {
      console.error("Failed to toggle save:", err);
      setError("Couldn't update your saved items. Please try again.");
    }
  };

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getOpportunity(id);
        setOpportunity(data);
      } catch (err) {
        console.error("Failed to load procurement opportunity:", err);
        setError("We couldn't load this opportunity. It may not exist or isn't public.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const submitInterest = async (e) => {
    e.preventDefault();
    if (!selectedRegistration) {
      setError("Select a verified business registration first.");
      return;
    }
    if (!message.trim()) {
      setError("Please include a short message before sending.");
      return;
    }
    const registration = registrations.find((r) => r.registrationNumber === selectedRegistration);
    setSending(true);
    setError("");
    try {
      await expressInterest(user, opportunity, registration, message.trim());
      setSent(true);
    } catch (err) {
      console.error("Failed to express interest:", err);
      setError("Couldn't send your interest. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (loading) {
    return <section className="register-section"><p>Loading…</p></section>;
  }

  if (error && !opportunity) {
    return (
      <section className="register-section">
        <div className="card">
          <h3>Opportunity not found</h3>
          <p>{error}</p>
          <Link to="/procurement"><button type="button">Back to Procurement Portal</button></Link>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <span className="startup-badge">{procurementCategoryLabel(opportunity.category)}</span>
        <h1>{opportunity.title}</h1>
        {user && <button type="button" onClick={toggleSave}>{isSaved ? "Unsave" : "Save"}</button>}
      </div>

      <div className="card">
        <p>{opportunity.description}</p>
        <p><strong>Publishing Ministry:</strong> {opportunity.ministryCode}</p>
        {opportunity.province && <p><strong>Province:</strong> {opportunity.province}</p>}
        {opportunity.budget && <p><strong>Budget:</strong> {opportunity.budget}</p>}
        {opportunity.deadline && <p><strong>Deadline:</strong> {opportunity.deadline}</p>}
        {opportunity.requirements && <p><strong>Requirements:</strong> {opportunity.requirements}</p>}
      </div>

      <div className="card">
        <h3>Express Interest</h3>
        {!user ? (
          <p><Link to="/login">Log in</Link> to express interest in this opportunity.</p>
        ) : sent ? (
          <p>Your interest has been sent to the publishing ministry.</p>
        ) : registrations.length === 0 ? (
          <p>
            Only verified, active business registrations can express interest. Register or verify your
            business through the <Link to="/business-portal">Business Owner Portal</Link> first.
          </p>
        ) : (
          <form className="register-form crisisform" onSubmit={submitInterest}>
            {error && <p className="register-form__error" role="alert">{error}</p>}
            <label><span>Registered Business</span>
              <select value={selectedRegistration} onChange={(e) => setSelectedRegistration(e.target.value)}>
                {registrations.map((r) => (
                  <option key={r.registrationNumber} value={r.registrationNumber}>{r.businessName}</option>
                ))}
              </select>
            </label>
            <label className="crisisform-full">
              <span>Message</span>
              <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Briefly explain your interest and relevant experience…" />
            </label>
            <div className="crisisform-actions">
              <button type="submit" disabled={sending}>{sending ? "Sending…" : "Send Interest"}</button>
            </div>
          </form>
        )}
      </div>

      <Link to="/procurement"><button type="button">Back to Procurement Portal</button></Link>
    </section>
  );
}

export default ProcurementOpportunityDetails;
