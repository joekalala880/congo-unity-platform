import { useCallback, useEffect, useState } from "react";
import { listActiveMentors } from "../services/mentorsService";
import { listMentorshipRequestsForStartupOwner, requestMentorship } from "../services/startupMentorshipService";

// Owner-side mentorship panel — request mentorship from an active mentor;
// only the mentor can accept/decline (see MentorDashboard-style panel on
// their side, StartupHub.jsx's "Mentorship Requests" section).
function StartupMentorshipPanel({ startup, owner }) {
  const [mentors, setMentors] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selectedMentorId, setSelectedMentorId] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [mentorsData, requestsData] = await Promise.all([
        listActiveMentors(),
        listMentorshipRequestsForStartupOwner(owner.uid),
      ]);
      setMentors(mentorsData);
      setRequests(requestsData.filter((r) => r.startupId === startup.id));
      if (mentorsData.length > 0) setSelectedMentorId(mentorsData[0].id);
    } catch (err) {
      console.error("Failed to load mentorship data:", err);
    }
  }, [owner.uid, startup.id]);

  useEffect(() => {
    (async () => {
      await loadAll();
    })();
  }, [loadAll]);

  const submit = async (e) => {
    e.preventDefault();
    if (!selectedMentorId || !message.trim()) {
      setError("Select a mentor and include a message.");
      return;
    }
    const mentor = mentors.find((m) => m.id === selectedMentorId);
    setSending(true);
    setError("");
    try {
      await requestMentorship(owner, startup, mentor, message.trim());
      setMessage("");
      await loadAll();
    } catch (err) {
      console.error("Failed to request mentorship:", err);
      setError("Couldn't send this request. Please try again — you may have already requested this mentor.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="admcrisis-section">
      <h2>Mentorship</h2>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      {requests.length > 0 && (
        <div className="admcrisis-list">
          {requests.map((r) => (
            <div className="admcrisis-row-inline" key={r.id}>
              <span>{r.mentorName}</span>
              <span>{r.status}</span>
            </div>
          ))}
        </div>
      )}

      {mentors.length === 0 ? (
        <p className="admcrisis-empty">No mentors available yet.</p>
      ) : (
        <form className="register-form crisisform" onSubmit={submit}>
          <label><span>Mentor</span>
            <select value={selectedMentorId} onChange={(e) => setSelectedMentorId(e.target.value)}>
              {mentors.map((m) => <option key={m.id} value={m.id}>{m.name} — {m.expertise}</option>)}
            </select>
          </label>
          <label className="crisisform-full"><span>Message</span><textarea value={message} onChange={(e) => setMessage(e.target.value)} placeholder="What would you like help with?" /></label>
          <div className="crisisform-actions">
            <button type="submit" disabled={sending}>{sending ? "Sending…" : "Request Mentorship"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default StartupMentorshipPanel;
