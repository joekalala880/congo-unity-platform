import { arrayRemove, arrayUnion, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";

// V12.0 "Public Profile Privacy Fix" — sanitized public mirror of
// congoleseProfiles, keyed by the same uid. See the publicCitizenProfiles
// block in firestore.rules for the security rationale. This file is the
// ONLY place that should ever construct a publicCitizenProfiles payload —
// every caller goes through buildPublicCitizenProfileDoc() so the
// allowlist lives in exactly one place, never re-implemented ad hoc at
// each call site.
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
    updatedAt: serverTimestamp(),
  };
}

function isPublicVisibility(profile) {
  // Mirrors congoleseProfiles' own read rule convention: a missing
  // `visibility` field is legacy-default-public.
  return !("visibility" in profile) || profile.visibility === "public";
}

// Call after any congoleseProfiles create/update that could change display
// fields, verification status, or visibility. Creates/updates the mirror
// while the profile is public; deletes it the moment visibility moves
// away from "public" (or was never public). Safe to call unconditionally —
// this is the single source of truth for "does this profile currently
// have a public mirror".
export async function syncPublicCitizenProfile(uid, profile) {
  const ref = doc(db, "publicCitizenProfiles", uid);

  if (!isPublicVisibility(profile)) {
    try {
      await deleteDoc(ref);
    } catch (err) {
      // Most common case: the mirror never existed (profile was never
      // public), which errors as permission-denied under these rules
      // rather than a no-op — not a real failure.
      console.error("Failed to remove public citizen profile mirror:", err);
    }
    return;
  }

  // merge:true + omitting followerIds here is deliberate: this function
  // only ever touches display fields, never the follower list, so an
  // existing mirror's followerIds (maintained exclusively by
  // toggleMirrorFollow() below) survives untouched. A brand-new mirror
  // simply has no followerIds field yet — every read site treats that the
  // same as an empty array.
  await setDoc(ref, buildPublicCitizenProfileDoc(profile), { merge: true });
}

// Best-effort, one-field sync after an admin verify/reject/suspend action
// changes congoleseProfiles.status — mirrors syncPublicVerificationStatus()
// in identityService.js. No-ops silently if the citizen has no mirror
// (never opted into public visibility), matching that function's pattern.
export async function syncPublicCitizenProfileStatus(uid, status) {
  try {
    await updateDoc(doc(db, "publicCitizenProfiles", uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    console.error("Failed to sync public citizen profile status:", err);
  }
}

// Called immediately after a follow/unfollow action on congoleseProfiles.
// Best-effort and silent: a citizen who isn't publicly visible has no
// mirror to update, which is the expected common case, not an error.
export async function toggleMirrorFollow(targetUid, viewerUid, isNowFollowing) {
  try {
    await updateDoc(doc(db, "publicCitizenProfiles", targetUid), {
      followerIds: isNowFollowing ? arrayUnion(viewerUid) : arrayRemove(viewerUid),
    });
  } catch (err) {
    console.error("Failed to update public citizen profile follower list:", err);
  }
}

// Used by the follow/unfollow flow to resolve a target's email for the
// "New Follower" notification without ever reading it from the (email-free)
// public mirror. Safe: the caller is always signed in, and congoleseProfiles'
// own read rule already grants any signed-in caller a full read of a
// visibility=="public" profile — this is a single-document get, not the
// unfiltered list query that caused the original PII-leak bug.
export async function getPrivateProfileEmail(targetUid) {
  try {
    const snap = await getDoc(doc(db, "congoleseProfiles", targetUid));
    return snap.exists() ? snap.data().email || null : null;
  } catch (err) {
    console.error("Failed to resolve profile email:", err);
    return null;
  }
}
