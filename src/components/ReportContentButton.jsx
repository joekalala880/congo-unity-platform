import { useState } from "react";
import { auth } from "../firebase";
import { reportContent } from "../services/contentReportsService";

// Small reusable "Report this listing" widget — used identically across
// Job/Investment/Marketplace/Startup detail pages (Business/Economy
// Platform V6.0 Phase 13: Fraud & Moderation) rather than duplicating the
// same inline form four times.
function ReportContentButton({ targetType, targetId, targetTitle }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  const user = auth.currentUser;
  if (!user) return null;

  const submit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) return;
    setSending(true);
    setError("");
    try {
      await reportContent(user, { targetType, targetId, targetTitle, reason: reason.trim() });
      setSent(true);
    } catch (err) {
      console.error("Failed to submit report:", err);
      setError("Couldn't submit your report. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (sent) {
    return <p>Thanks — this listing was reported for review.</p>;
  }

  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)}>{open ? "Cancel" : "Report this listing"}</button>
      {open && (
        <form onSubmit={submit} style={{ marginTop: 10 }}>
          {error && <p className="register-form__error" role="alert">{error}</p>}
          <label>
            <span>Why are you reporting this?</span>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} required />
          </label>
          <div style={{ marginTop: 8 }}>
            <button type="submit" disabled={sending}>{sending ? "Sending…" : "Submit Report"}</button>
          </div>
        </form>
      )}
    </div>
  );
}

export default ReportContentButton;
