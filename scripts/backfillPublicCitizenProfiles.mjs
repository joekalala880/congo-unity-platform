#!/usr/bin/env node
/**
 * V12.0 "Public Profile Privacy Fix" — one-time backfill.
 *
 * Creates a sanitized publicCitizenProfiles/{uid} mirror for every existing
 * congoleseProfiles document that is currently visibility=="public" (or has
 * no `visibility` field at all — the same legacy-default-public convention
 * used throughout firestore.rules and the app code). Citizens who are
 * "verified-only" or "private" are skipped entirely: this script never
 * creates a mirror for them, and never touches their private document.
 *
 * Safe to run more than once — every write is a full-document `set()`
 * (not `create()`), so re-running just re-syncs the same allowlisted
 * fields from the current congoleseProfiles state. Nothing here deletes a
 * mirror for a profile that's since switched away from public visibility;
 * that's handled going forward by syncPublicCitizenProfile() in the app
 * itself (src/services/publicCitizenProfileService.js) whenever that
 * citizen next saves their profile. Run this script again after this
 * backfill lands if you want to catch anyone who was already private
 * before that live-sync code existed (skip-private already handles this
 * correctly — running twice is harmless either way).
 *
 * Usage:
 *   node scripts/backfillPublicCitizenProfiles.mjs                # dry run (default, writes nothing)
 *   node scripts/backfillPublicCitizenProfiles.mjs --live          # actually writes
 *   node scripts/backfillPublicCitizenProfiles.mjs --live --limit=500   # cap batch size for a first test run
 *
 * Requires FIREBASE_SERVICE_ACCOUNT_KEY (same env var api/push-sender.js
 * uses) or GOOGLE_APPLICATION_CREDENTIALS pointing at a service account
 * with Firestore access to the target project. This script uses the Admin
 * SDK, which bypasses firestore.rules entirely — it is NOT something this
 * session can run itself (no deployment credentials are available here),
 * and per the session's boundary, nothing in this repo has invoked it.
 * Only logs counts below — never a name, email, or citizenId value.
 */
import { initializeApp, cert, getApps } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const isLive = args.includes("--live");
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? Number(limitArg.split("=")[1]) : Infinity;

function getAdminApp() {
  if (getApps().length) return getApps()[0];
  if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
    const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY);
    return initializeApp({ credential: cert(serviceAccount) });
  }
  // Falls back to GOOGLE_APPLICATION_CREDENTIALS / ambient default
  // credentials (e.g. `gcloud auth application-default login`) when no
  // explicit service account JSON is provided.
  return initializeApp();
}

function isPublicVisibility(profile) {
  return !("visibility" in profile) || profile.visibility === "public";
}

// Mirrors buildPublicCitizenProfileDoc() in
// src/services/publicCitizenProfileService.js exactly — this script must
// never drift from the app's own allowlist, so if that function's field
// list ever changes, update this one to match in the same commit.
function buildPublicCitizenProfileDoc(profile) {
  return {
    userId: profile.userId,
    firstName: profile.firstName || "",
    lastName: profile.lastName || "",
    preferredName: profile.preferredName || "",
    profileImageUrl: profile.profileImageUrl || "",
    province: profile.province || "",
    currentCountry: profile.currentCountry || "",
    status: profile.status || "pending_verification",
  };
}

async function main() {
  console.log(`Mode: ${isLive ? "LIVE (will write)" : "DRY RUN (no writes)"}${limit !== Infinity ? `, limit=${limit}` : ""}`);

  const app = getAdminApp();
  const db = getFirestore(app);

  const snapshot = await db.collection("congoleseProfiles").get();

  let scanned = 0;
  let publicCount = 0;
  let skippedPrivate = 0;
  let alreadyMirrored = 0;
  let created = 0;
  let errors = 0;

  for (const docSnap of snapshot.docs) {
    if (scanned >= limit) break;
    scanned += 1;

    const profile = docSnap.data();
    const uid = docSnap.id;

    if (!isPublicVisibility(profile)) {
      skippedPrivate += 1;
      continue;
    }

    publicCount += 1;

    try {
      const mirrorRef = db.collection("publicCitizenProfiles").doc(uid);
      const mirrorSnap = await mirrorRef.get();
      if (mirrorSnap.exists) alreadyMirrored += 1;

      const payload = {
        ...buildPublicCitizenProfileDoc({ ...profile, userId: uid }),
        followerIds: mirrorSnap.exists ? mirrorSnap.data().followerIds || [] : [],
        updatedAt: new Date(),
      };

      if (isLive) {
        await mirrorRef.set(payload, { merge: false });
      }
      created += 1;
    } catch (err) {
      errors += 1;
      console.error(`Failed to sync mirror for uid ${uid}:`, err.message);
    }
  }

  console.log("---");
  console.log(`Scanned:          ${scanned}`);
  console.log(`Public profiles:  ${publicCount}`);
  console.log(`Skipped (private/verified-only): ${skippedPrivate}`);
  console.log(`Already had a mirror: ${alreadyMirrored}`);
  console.log(`${isLive ? "Written" : "Would write"}: ${created}`);
  console.log(`Errors:           ${errors}`);
  if (!isLive) {
    console.log("\nThis was a dry run — no documents were written. Re-run with --live to apply.");
  }
}

main().catch((err) => {
  console.error("Backfill failed:", err);
  process.exit(1);
});
