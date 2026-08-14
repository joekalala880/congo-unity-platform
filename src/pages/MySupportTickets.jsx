import { useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { addCitizenResponse, createTicket, listMyTickets } from "../services/supportTicketsService";
import {
  TICKET_CATEGORIES,
  TICKET_SEVERITIES,
  ticketCategoryLabel,
  ticketSeverityLabel,
  ticketStatusLabel,
} from "../services/supportTicketTypes";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";

function NewTicketForm({ user, onCreated }) {
  const [category, setCategory] = useState(TICKET_CATEGORIES[0].value);
  const [severity, setSeverity] = useState("medium");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!subject.trim() || !description.trim()) {
      setError("Please fill in a subject and description.");
      return;
    }
    setStatus("saving");
    try {
      await createTicket(user, { category, severity, subject, description });
      setSubject("");
      setDescription("");
      setStatus("done");
      onCreated();
      setTimeout(() => setStatus("idle"), 2000);
    } catch (err) {
      console.error("Failed to create support ticket:", err);
      setError("Couldn't submit your ticket. Please try again.");
      setStatus("idle");
    }
  };

  return (
    <form className="register-form" onSubmit={handleSubmit}>
      {error && <p className="register-form__error" role="alert">{error}</p>}
      {status === "done" && <p className="register-form__success" role="status">Ticket submitted.</p>}

      <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
        {TICKET_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
      </select>
      <select value={severity} onChange={(e) => setSeverity(e.target.value)} aria-label="Severity">
        {TICKET_SEVERITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      <input
        type="text"
        placeholder="Subject"
        value={subject}
        onChange={(e) => setSubject(e.target.value)}
        maxLength={200}
        required
      />
      <textarea
        placeholder="Describe the problem or your feedback…"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={5000}
        required
      />
      <button type="submit" disabled={status === "saving"}>
        {status === "saving" ? "Submitting…" : "Submit Ticket"}
      </button>
    </form>
  );
}

function TicketThread({ ticket, user, onReplied }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  const handleReply = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await addCitizenResponse(ticket.id, user, message);
      setMessage("");
      onReplied();
    } catch (err) {
      console.error("Failed to send reply:", err);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card">
      <h3>{ticket.subject}</h3>
      <p>
        <strong>{ticketCategoryLabel(ticket.category)}</strong> · {ticketSeverityLabel(ticket.severity)} ·{" "}
        {ticketStatusLabel(ticket.status)}
      </p>
      <p>{ticket.description}</p>

      {(ticket.responses || []).map((r, i) => (
        <p key={i}>
          <strong>{r.authorRole === "support" ? "Support" : "You"}:</strong> {r.message}
        </p>
      ))}

      {ticket.status !== "closed" ? (
        <form className="register-form" onSubmit={handleReply}>
          <textarea
            placeholder="Add a reply…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={2000}
          />
          <button type="submit" disabled={sending}>{sending ? "Sending…" : "Reply"}</button>
        </form>
      ) : (
        <p>This ticket is closed.</p>
      )}
    </div>
  );
}

function MySupportTickets() {
  usePageMeta({ title: "My Support Tickets", noindex: true });
  const [user, setUser] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);

  const refresh = async (uid) => {
    setTickets(await listMyTickets(uid));
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          await refresh(currentUser.uid);
        } catch (err) {
          console.error("Failed to load support tickets:", err);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  if (loading) return <p className="id-generating">Loading…</p>;
  if (!user) return <p>Please log in to view your support tickets.</p>;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>My Support Tickets</h1>
        <p>Report a problem, ask for help, or share feedback. A support team member will respond here.</p>
      </div>

      <div className="card">
        <h3>New Ticket</h3>
        <NewTicketForm user={user} onCreated={() => refresh(user.uid)} />
      </div>

      {tickets.length === 0 ? (
        <p>You haven't submitted any support tickets yet.</p>
      ) : (
        <div className="cards">
          {tickets.map((t) => (
            <TicketThread key={t.id} ticket={t} user={user} onReplied={() => refresh(user.uid)} />
          ))}
        </div>
      )}
    </section>
  );
}

export default MySupportTickets;
