// V12.0 Phase 1/31 — thin client for /api/push-sender, same shape as
// aiAssistantService.js. The caller's own ID token authorizes the
// request; the server independently re-checks their role before sending
// anything (see api/push-sender.js) — this client-side call is a
// convenience, not the security boundary.
export async function sendPushNotification(user, { targetUserId, notificationType, title, body, relatedRoute }) {
  const idToken = await user.getIdToken();

  const response = await fetch("/api/push-sender", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ targetUserId, notificationType, title, body, relatedRoute }),
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Couldn't send that notification right now. Please try again.");
  }

  return data;
}
