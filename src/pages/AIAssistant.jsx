import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { onAuthStateChanged } from "firebase/auth";
import { auth } from "../firebase";
import { askAssistant } from "../services/aiAssistantService";
import "./DirectMessages.css";
import "./AIAssistant.css";

function AIAssistant() {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [history, setHistory] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const bottomRef = useRef(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [history]);

  const handleSend = async () => {
    const message = text.trim();
    if (!message || sending || !user) return;

    setSending(true);
    setError("");
    const nextHistory = [...history, { role: "user", text: message }];
    setHistory(nextHistory);
    setText("");

    try {
      const { reply, suggestedAction } = await askAssistant(user, message, history);
      setHistory((prev) => [...prev, { role: "assistant", text: reply, suggestedAction }]);
    } catch (err) {
      console.error("AI Assistant request failed:", err);
      setError(err.message || "The AI Assistant couldn't respond right now. Please try again.");
      // Roll back the optimistic user turn so a retry doesn't duplicate it
      // in the history sent to the server next time.
      setHistory(history);
    } finally {
      setSending(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (authLoading) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Congo Unity Assistant</h1>
          <p>Loading…</p>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="register-section">
        <div className="register-header">
          <h1>Congo Unity Assistant</h1>
          <p>Please <Link to="/login">log in</Link> to use the assistant — it looks up your own account data to answer questions.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="register-section">
      <div className="register-header">
        <h1>Congo Unity Assistant</h1>
        <p>Ask about your applications, documents, or where to find something on the platform.</p>
      </div>

      <p className="ai-disclaimer">
        General guidance based on your own account data and platform navigation only — not official
        Democratic Republic of the Congo government advice. Always confirm official requirements, fees,
        and deadlines on the relevant service page. <Link to="/ai-disclosure">Learn more</Link>.
      </p>

      {error && <p className="register-form__error" role="alert">{error}</p>}

      <div className="ai-assistant-panel">
        <div className="dm-thread-messages">
          {history.length === 0 ? (
            <p className="dm-empty">
              Try asking: "What's the status of my applications?" or "Where do I apply for a passport?"
            </p>
          ) : (
            history.map((turn, index) => (
              <div
                key={`${turn.role}-${index}`}
                className={`dm-bubble ${turn.role === "user" ? "dm-bubble-mine" : "dm-bubble-theirs"}`}
              >
                <p>{turn.text}</p>
                {turn.suggestedAction && (
                  <button
                    type="button"
                    className="ai-action-button"
                    onClick={() => navigate(turn.suggestedAction.route)}
                  >
                    Go to {turn.suggestedAction.label}
                  </button>
                )}
              </div>
            ))
          )}
          {sending && (
            <div className="dm-bubble dm-bubble-theirs">
              <p>Thinking…</p>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        <div className="dm-composer">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask the assistant… (Enter to send, Shift+Enter for a new line)"
            aria-label="Message to the Congo Unity Assistant"
            disabled={sending}
          />
          <button type="button" onClick={handleSend} disabled={sending || !text.trim()}>
            {sending ? "Sending…" : "Send"}
          </button>
        </div>
      </div>
    </section>
  );
}

export default AIAssistant;
