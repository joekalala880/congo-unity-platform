import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { getMessaging } from "firebase-admin/messaging";

// Vercel serverless function (Node runtime), same shape as
// api/cloudinary-sign.js and api/ai-assistant.js — verifies the caller's
// Firebase session and their role server-side, holds no secret the
// browser ever sees, and is the ONLY thing in this codebase that can
// actually call FCM (V11.0 registered device tokens but nothing sent to
// them — this closes that gap, per the V12.0 spec's Phase 1 blocker #2).
//
// Deliberately conservative scope for this first version: only
// privileged staff (admin, embassy officer/supervisor, ministry staff,
// support staff) may trigger a push, and only for a fixed set of
// official/status-update notification types — never an arbitrary
// citizen-to-citizen push. The existing in-app `notifications` collection
// still has a known, tracked gap allowing a citizen to address certain
// notification types to any other citizen (see firestore.rules' own
// comment on the `notifications` collection); layering push delivery on
// top of that same gap would only make it worse, so this endpoint does
// NOT read from or trust that collection's looser rules at all — it has
// its own, narrower authorization check.

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  return initializeApp({ credential: cert(serviceAccount) });
}

// Every notification type this endpoint will ever send — a fixed
// allowlist, not client-supplied free text, so a caller can't invent a
// type that isn't accounted for in future analytics/logging assumptions.
const ALLOWED_TYPES = [
  "application_approved",
  "application_rejected",
  "application_more_info_needed",
  "document_expiring",
  "license_expiring",
  "appointment_reminder",
  "support_ticket_update",
  "verification_complete",
];

function isPrivilegedCaller(profile) {
  if (!profile) return false;
  return (
    profile.role === "admin" ||
    profile.role === "embassy_officer" ||
    profile.role === "embassy_supervisor" ||
    profile.role === "support_staff" ||
    profile.ministryRole === "ministry_staff" ||
    profile.ministryRole === "ministry_admin"
  );
}

function logPushSend(db, { actorUid, targetUserId, notificationType, outcome, tokensAttempted, tokensSucceeded }) {
  db.collection("pushSendLogs")
    .add({
      actorUid,
      targetUserId,
      notificationType,
      outcome,
      tokensAttempted,
      tokensSucceeded,
      createdAt: FieldValue.serverTimestamp(),
    })
    .catch((err) => console.error("Failed to write push send log:", err));
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.status(204).end();
    return;
  }

  if (req.method !== "POST") {
    res.status(405).json({ error: "Method not allowed" });
    return;
  }

  if (!process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    res.status(500).json({ error: "Push sending isn't configured on the server yet." });
    return;
  }

  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!idToken) {
    res.status(401).json({ error: "Missing Authorization header." });
    return;
  }

  const app = getAdminApp();
  const db = getFirestore(app);

  let decodedToken;
  try {
    decodedToken = await getAuth(app).verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }

  const { targetUserId, notificationType, title, body, relatedRoute } = req.body || {};

  if (!targetUserId || typeof targetUserId !== "string") {
    res.status(400).json({ error: "targetUserId is required." });
    return;
  }
  if (!ALLOWED_TYPES.includes(notificationType)) {
    res.status(400).json({ error: "Unrecognized notificationType." });
    return;
  }
  if (!title || typeof title !== "string" || title.length > 80) {
    res.status(400).json({ error: "title is required and must be 80 characters or fewer." });
    return;
  }
  // Body length cap is a blunt instrument against accidentally embedding
  // a full document number, case detail, or address in a push payload —
  // it can't guarantee the CONTENT is safe, only that it's short. Callers
  // must still write a body that names the situation, not the specifics
  // (e.g. "Your application status changed" — not "Your passport
  // application CU-2026-000123 for [details] was rejected because...").
  if (!body || typeof body !== "string" || body.length > 140) {
    res.status(400).json({ error: "body is required and must be 140 characters or fewer." });
    return;
  }

  try {
    const callerSnap = await db.collection("congoleseProfiles").doc(decodedToken.uid).get();
    if (!isPrivilegedCaller(callerSnap.exists ? callerSnap.data() : null)) {
      res.status(403).json({ error: "You don't have permission to send push notifications." });
      return;
    }

    const tokensSnap = await db.collection("pushTokens").where("userId", "==", targetUserId).get();
    if (tokensSnap.empty) {
      logPushSend(db, {
        actorUid: decodedToken.uid, targetUserId, notificationType,
        outcome: "no_tokens", tokensAttempted: 0, tokensSucceeded: 0,
      });
      res.status(200).json({ sent: 0, message: "Recipient has no registered devices." });
      return;
    }

    const tokens = tokensSnap.docs.map((d) => ({ id: d.id, token: d.data().token }));
    const message = {
      notification: { title, body },
      data: relatedRoute ? { relatedRoute } : {},
      tokens: tokens.map((t) => t.token),
    };

    const response = await getMessaging(app).sendEachForMulticast(message);

    // Self-cleaning: a token FCM reports as no-longer-registered is dead
    // weight (and, if left in place, a future send would keep failing on
    // it) — remove it the same way the app itself would if it re-registered.
    const staleTokenIds = [];
    response.responses.forEach((r, i) => {
      if (!r.success && r.error?.code === "messaging/registration-token-not-registered") {
        staleTokenIds.push(tokens[i].id);
      }
    });
    await Promise.all(staleTokenIds.map((id) => db.collection("pushTokens").doc(id).delete()));

    logPushSend(db, {
      actorUid: decodedToken.uid, targetUserId, notificationType,
      outcome: "sent", tokensAttempted: tokens.length, tokensSucceeded: response.successCount,
    });

    res.status(200).json({ sent: response.successCount, failed: response.failureCount });
  } catch (err) {
    console.error("Push send failed:", err);
    logPushSend(db, {
      actorUid: decodedToken.uid, targetUserId, notificationType,
      outcome: "exception", tokensAttempted: 0, tokensSucceeded: 0,
    });
    res.status(500).json({ error: "We couldn't send that notification right now. Please try again." });
  }
}
