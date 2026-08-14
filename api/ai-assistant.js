import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

// Vercel serverless function (Node runtime), deployed alongside the Vite
// frontend at /api/ai-assistant — same shape as api/cloudinary-sign.js:
// verifies the caller's Firebase session server-side and never ships any
// secret (here, the LLM API key) to the browser.
//
// V10.0 Phase 11/12 — Congo Unity AI Assistant. Three things this endpoint
// is deliberately built to NOT do, because the platform spec is explicit
// about them:
//   1. It never lets the client hand it "here's my data" — the personal
//      context injected into the model's prompt is fetched HERE, using
//      the verified uid from the ID token, the same way every other
//      server-trusted read in this app works. A caller cannot ask about
//      or receive another user's application/wallet/notification data by
//      spoofing a payload, because the payload is never used for that.
//   2. It never gives the model direct Firestore write access. The model
//      can only ever suggest navigating to a page — never submit,
//      approve, or delete anything — and even that suggestion is
//      re-validated against ALLOWED_ACTIONS below before being returned,
//      so a prompt-injected or hallucinated route never reaches the
//      client as something clickable.
//   3. It never asks the model to state official DRC government policy,
//      fees, or deadlines as fact — the system prompt below forbids it
//      explicitly, and platform-verified facts (the user's own
//      applications/documents) are the only "facts" it's allowed to
//      assert about anything account-specific.

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
  return initializeApp({ credential: cert(serviceAccount) });
}

// Every destination the assistant is allowed to point a user toward.
// Deliberately a fixed list, not derived from route params or model
// output — this IS the "controlled action wrapper" the spec asks for.
const ALLOWED_ACTIONS = [
  { key: "dashboard", label: "Your Dashboard", route: "/dashboard" },
  { key: "applications", label: "My Applications", route: "/government/applications" },
  { key: "wallet", label: "Document Wallet", route: "/government/wallet" },
  { key: "notifications", label: "Notifications", route: "/notifications" },
  { key: "messages", label: "Messages", route: "/direct-messages" },
  { key: "saved", label: "Saved Items", route: "/saved" },
  { key: "search", label: "Global Search", route: "/global-search" },
  { key: "services", label: "Request a Government Service", route: "/government/services" },
  { key: "jobs", label: "Jobs", route: "/jobs" },
  { key: "scholarships", label: "Scholarships", route: "/scholarships" },
  { key: "businesses", label: "Business Directory", route: "/businesses" },
  { key: "health", label: "Health Platform", route: "/health" },
  { key: "hospitals", label: "Hospitals", route: "/health/facilities" },
  { key: "education", label: "Education Platform", route: "/education" },
  { key: "schools", label: "Schools", route: "/schools" },
  { key: "legal_aid", label: "Legal Aid Directory", route: "/legal-aid" },
  { key: "court_directory", label: "Court Directory", route: "/court-directory" },
  { key: "public_safety", label: "Public Safety Directory", route: "/public-safety" },
  { key: "agriculture", label: "Agriculture Business Hub", route: "/agriculture" },
  { key: "infrastructure", label: "Infrastructure Registry", route: "/infrastructure" },
  { key: "transport", label: "Public Transportation Portal", route: "/transport" },
  { key: "crisis", label: "Crisis & Emergency Center", route: "/crisis" },
];

const SYSTEM_PROMPT = `You are the Congo Unity Platform Assistant, embedded in a civic platform for the Democratic Republic of the Congo (DRC).

Rules you must always follow:
1. Only state facts about the signed-in user's OWN account (applications, documents, notifications) from the "USER CONTEXT" block below. Never claim to know anything about any other user.
2. Never state official DRC government policy, fees, processing times, or legal requirements as verified fact — you do not have access to official government sources. If asked, say so plainly and suggest the user check the relevant platform page or an official government source, and clearly label that guidance as general, not platform-verified.
3. You may only recommend navigating to a page. To do that, respond with an action using ONLY a "key" from the ALLOWED ACTIONS list below, exactly as given. Never invent a route or key. You cannot submit, approve, cancel, or delete anything — only suggest where the user could go to do that themselves.
4. Keep answers short and concrete.
5. If you suggest an action, end your reply with a line formatted EXACTLY as: ACTION: <key> — using one key from the list, or omit this line entirely if no navigation is relevant.

ALLOWED ACTIONS (key — label):
${ALLOWED_ACTIONS.map((a) => `${a.key} — ${a.label}`).join("\n")}`;

async function buildUserContext(db, uid, email) {
  const [profileSnap, applicationsSnap, licensesSnap, notificationsSnap, savedSnap] = await Promise.all([
    db.collection("congoleseProfiles").doc(uid).get(),
    db.collection("serviceApplications").where("applicantUserId", "==", uid).get(),
    db.collection("driverLicenses").where("userId", "==", uid).get(),
    db.collection("notifications").where("to", "==", email).where("read", "==", false).get(),
    db.collection("savedItems").where("userEmail", "==", email).get(),
  ]);

  const profile = profileSnap.exists ? profileSnap.data() : null;
  const applications = applicationsSnap.docs.map((d) => d.data());
  const needsAttention = applications.filter((a) => a.status === "more_information_required").length;
  const drafts = applications.filter((a) => a.status === "draft").length;
  const activeLicenses = licensesSnap.docs.map((d) => d.data()).filter((l) => l.status === "active").length;
  const savedCount = savedSnap.docs.filter((d) => d.data().removed !== true).length;

  return [
    `Name: ${profile?.firstName || "Unknown"} ${profile?.lastName || ""}`.trim(),
    `Profile verification status: ${profile?.status || "unknown"}`,
    `Total government service applications: ${applications.length} (${drafts} draft, ${needsAttention} awaiting your response)`,
    `Active driver's licenses on file: ${activeLicenses}`,
    `Unread notifications: ${notificationsSnap.size}`,
    `Saved items: ${savedCount}`,
  ].join("\n");
}

// V12.0 Phase 9 — usage/error volume only, for abuse and reliability
// monitoring (Phase 22/23). Never the message text, reply text, or any
// field from buildUserContext's output. Fire-and-forget: a logging
// failure must never fail or slow down the user's actual request.
function logAiUsage(db, { uid, outcome, hadAction }) {
  db.collection("aiUsageLogs")
    .add({ uid, outcome, hadAction: Boolean(hadAction), createdAt: FieldValue.serverTimestamp() })
    .catch((err) => console.error("Failed to write AI usage log:", err));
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
    res.status(500).json({ error: "The AI Assistant isn't configured on the server yet." });
    return;
  }

  if (!process.env.ANTHROPIC_API_KEY) {
    res.status(500).json({ error: "The AI Assistant isn't configured on the server yet." });
    return;
  }

  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;

  if (!idToken) {
    res.status(401).json({ error: "Missing Authorization header." });
    return;
  }

  const app = getAdminApp();

  let decodedToken;
  try {
    decodedToken = await getAuth(app).verifyIdToken(idToken);
  } catch {
    res.status(401).json({ error: "Your session has expired. Please sign in again." });
    return;
  }

  const { message, history } = req.body || {};
  if (!message || typeof message !== "string" || !message.trim()) {
    res.status(400).json({ error: "A message is required." });
    return;
  }

  // Bounded, server-trusted turn count — an unbounded client-supplied
  // history would otherwise let a caller balloon the token cost per
  // request indefinitely.
  const trimmedHistory = Array.isArray(history)
    ? history
        .filter((turn) => turn && typeof turn.role === "string" && typeof turn.text === "string")
        .slice(-8)
    : [];

  try {
    const db = getFirestore(app);
    const userContext = await buildUserContext(db, decodedToken.uid, decodedToken.email || "");

    const messages = [
      ...trimmedHistory.map((turn) => ({
        role: turn.role === "assistant" ? "assistant" : "user",
        content: turn.text.slice(0, 2000),
      })),
      { role: "user", content: message.slice(0, 2000) },
    ];

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 512,
        system: `${SYSTEM_PROMPT}\n\nUSER CONTEXT (this signed-in user's own data only):\n${userContext}`,
        messages,
      }),
    });

    if (!response.ok) {
      console.error("Anthropic API error:", response.status, await response.text());
      logAiUsage(db, { uid: decodedToken.uid, outcome: "upstream_error" });
      res.status(502).json({ error: "The AI Assistant couldn't respond right now. Please try again." });
      return;
    }

    const data = await response.json();
    const rawText = (data.content || []).map((block) => block.text || "").join("");

    const actionMatch = rawText.match(/ACTION:\s*(\S+)\s*$/i);
    const reply = actionMatch ? rawText.slice(0, actionMatch.index).trim() : rawText.trim();
    // Server-side allowlist check — the model's raw output is never
    // trusted directly, even though the system prompt constrains it.
    const suggestedAction = actionMatch
      ? ALLOWED_ACTIONS.find((a) => a.key === actionMatch[1].toLowerCase()) || null
      : null;

    logAiUsage(db, { uid: decodedToken.uid, outcome: "success", hadAction: Boolean(suggestedAction) });
    res.status(200).json({
      reply,
      suggestedAction: suggestedAction ? { label: suggestedAction.label, route: suggestedAction.route } : null,
    });
  } catch (err) {
    console.error("AI Assistant request failed:", err);
    logAiUsage(getFirestore(app), { uid: decodedToken.uid, outcome: "exception" });
    res.status(500).json({ error: "We couldn't process that request right now. Please try again." });
  }
}
