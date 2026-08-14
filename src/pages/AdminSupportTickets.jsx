import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import {
  addStaffResponse,
  assignTicket,
  listAllTickets,
  setTicketStatus,
} from "../services/supportTicketsService";
import {
  TICKET_STATUSES,
  ticketCategoryLabel,
  ticketSeverityLabel,
} from "../services/supportTicketTypes";
import { usePageMeta } from "../seo/pageMeta";
import "./Crisis.css";

// V12.0 Phase 33/42 — reachable by admin OR support_staff only (see
// firestore.rules' canStaffSupportTickets()). Support staff never see any
// OTHER sensitive-sector collection through this page — only ticket
// metadata and replies, per the spec's "must not automatically gain
// access to sensitive sector data" requirement.
function TicketRow({ ticket, staffUser, staffName, onChanged }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const handleAssignToMe = async () => {
    await assignTicket(ticket.id, staffUser, staffName);
    onChanged();
  };

  const handleStatusChange = async (e) => {
    await setTicketStatus(ticket.id, e.target.value);
    onChanged();
  };

  const handleReply = async (e) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    try {
      await addStaffResponse(ticket.id, staffUser, staffName, message);
      setMessage("");
      onChanged();
    } catch (err) {
      console.error("Failed to send staff reply:", err);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="card">
      <h3>{ticket.subject}</h3>
      <p>
        <strong>{ticketCategoryLabel(ticket.category)}</strong> · {ticketSeverityLabel(ticket.severity)} ·{" "}
        {ticket.userEmail}
      </p>
      <p>Assigned to: {ticket.assignedToName || "Unassigned"}</p>

      <select value={ticket.status} onChange={handleStatusChange} aria-label="Status">
        {TICKET_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>
      {!ticket.assignedTo && (
        <button type="button" onClick={handleAssignToMe}>Assign to me</button>
      )}
      <button type="button" onClick={() => setExpanded((v) => !v)}>
        {expanded ? "Hide thread" : `View thread (${(ticket.responses || []).length})`}
      </button>

      {expanded && (
        <>
          <p>{ticket.description}</p>
          {(ticket.responses || []).map((r, i) => (
            <p key={i}>
              <strong>{r.authorRole === "support" ? "Support" : "Citizen"}:</strong> {r.message}
            </p>
          ))}
          <form className="register-form" onSubmit={handleReply}>
            <textarea
              placeholder="Reply to citizen…"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={2000}
            />
            <button type="submit" disabled={sending}>{sending ? "Sending…" : "Reply"}</button>
          </form>
        </>
      )}
    </div>
  );
}

function AdminSupportTickets() {
  usePageMeta({ title: "Support Ticket Dashboard", noindex: true });
  const [user, setUser] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    setTickets(await listAllTickets());
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser) {
        try {
          await refresh();
        } catch (err) {
          console.error("Failed to load support tickets:", err);
        }
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const filtered = useMemo(() => {
    if (statusFilter === "all") return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  const metrics = useMemo(() => {
    const open = tickets.filter((t) => !["resolved", "closed"].includes(t.status)).length;
    const resolved = tickets.filter((t) => t.status === "resolved").length;
    const closed = tickets.filter((t) => t.status === "closed").length;
    return { total: tickets.length, open, resolved, closed };
  }, [tickets]);

  if (loading) return <p className="id-generating">Loading…</p>;
  if (!user) return <p>Please log in.</p>;

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Support Ticket Dashboard</h1>
        <p>{metrics.total} total · {metrics.open} open · {metrics.resolved} resolved · {metrics.closed} closed</p>
      </div>

      <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status">
        <option value="all">All statuses</option>
        {TICKET_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
      </select>

      {filtered.length === 0 ? (
        <p>No tickets match this filter.</p>
      ) : (
        <div className="cards">
          {filtered.map((t) => (
            <TicketRow
              key={t.id}
              ticket={t}
              staffUser={user}
              staffName={user.email}
              onChanged={refresh}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export default AdminSupportTickets;
