import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { getOpportunity } from "../services/investmentOpportunitiesService";
import { expressInterest } from "../services/investmentInterestsService";
import { fundingTypeLabel } from "../services/investmentTypes";
import ReportContentButton from "../components/ReportContentButton";
import "./CrisisForms.css";
import "./StartupHubPlatform.css";
import "./InvestmentPortal.css";

function InvestmentOpportunityDetails() {
  const { id } = useParams();
  const [user, setUser] = useState(null);
  const [opportunity, setOpportunity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => setUser(currentUser));
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getOpportunity(id);
        setOpportunity(data);
      } catch (err) {
        console.error("Failed to load investment opportunity:", err);
        setError("We couldn't load this opportunity. It may not exist or isn't public.");
      } finally {
        setLoading(false);
      }
    })();
  }, [id]);

  const submitInterest = async (e) => {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please include a short message before sending.");
      return;
    }
    setSending(true);
    setError("");
    try {
      await expressInterest(user, opportunity, message.trim());
      setSent(true);
    } catch (err) {
      console.error("Failed to express interest:", err);
      setError("Couldn't send your request. Please try again.");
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
          <Link to="/investment"><button type="button">Back to Investment Portal</button></Link>
        </div>
      </section>
    );
  }

  const isOwner = user && opportunity.ownerUserId === user.uid;

  return (
    <section className="register-section">
      <div className="register-header">
        <span className="startup-badge">{fundingTypeLabel(opportunity.fundingType)}</span>
        <h1>{opportunity.title}</h1>
      </div>

      <div className="card">
        <p>{opportunity.description}</p>
        <p><strong>Industry:</strong> {opportunity.industry}</p>
        {opportunity.province && <p><strong>Province:</strong> {opportunity.province}</p>}
        {opportunity.amountSought && <p><strong>Amount Sought:</strong> {opportunity.amountSought}</p>}
        {opportunity.useOfFunds && <p><strong>Use of Funds:</strong> {opportunity.useOfFunds}</p>}
        {opportunity.contactPreference && <p><strong>Preferred Contact:</strong> {opportunity.contactPreference}</p>}
      </div>

      {!isOwner && (
        <div className="card">
          <h3>Request Information / Express Interest</h3>
          {!user ? (
            <p>
              <Link to="/login">Log in</Link> to contact this opportunity's owner.
            </p>
          ) : sent ? (
            <p>
              Your interest has been sent. The owner can now reach out to you directly, or{" "}
              <Link to={`/direct-messages?with=${opportunity.ownerUserId}`}>message them</Link> yourself.
            </p>
          ) : (
            <form className="register-form crisisform" onSubmit={submitInterest}>
              {error && <p className="register-form__error" role="alert">{error}</p>}
              <label className="crisisform-full">
                <span>Message</span>
                <textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Introduce yourself and explain your interest…" />
              </label>
              <div className="crisisform-actions">
                <button type="submit" disabled={sending}>{sending ? "Sending…" : "Send Interest"}</button>
              </div>
            </form>
          )}
        </div>
      )}

      <ReportContentButton targetType="investmentOpportunity" targetId={id} targetTitle={opportunity.title} />

      <Link to="/investment"><button type="button">Back to Investment Portal</button></Link>
    </section>
  );
}

export default InvestmentOpportunityDetails;
