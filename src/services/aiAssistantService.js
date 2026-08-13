// V10.0 Phase 11/12 — thin client for /api/ai-assistant. Every request
// carries the caller's own Firebase ID token; the server derives all
// personal context from that token itself (see api/ai-assistant.js) —
// this client never sends "here's my data," only the message text and a
// short recent-turn history for conversational context.
export async function askAssistant(user, message, history = []) {
  const idToken = await user.getIdToken();

  const response = await fetch("/api/ai-assistant", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ message, history }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "The AI Assistant couldn't respond right now. Please try again.");
  }

  return { reply: data.reply || "", suggestedAction: data.suggestedAction || null };
}
