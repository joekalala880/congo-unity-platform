import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";

const COLLECTION = "startupFounderLinks";

// Deliberately returns ONLY display-safe fields — never email, phone,
// citizenId, or any other sensitive congoleseProfiles field — even though
// the underlying document read may return more. "Do not duplicate
// sensitive profile data" means this stays a live lookup, not a copy.
// congoleseProfiles doc IDs are auto-generated (not the Auth uid), so this
// looks the profile up by its userId field — same pattern BusinessDetails.jsx
// already uses to resolve an owner's display profile.
export async function getPublicFounderSummary(uid) {
  const snap = await getDocs(query(collection(db, "congoleseProfiles"), where("userId", "==", uid)));
  if (snap.empty) return null;
  const data = snap.docs[0].data();
  return {
    uid,
    firstName: data.firstName || "",
    lastName: data.lastName || "",
    profileImageUrl: data.profileImageUrl || "",
  };
}

function linkDocId(startupId, founderUserId) {
  return `${startupId}_${founderUserId}`;
}

// Consent-based — creating this doc only sends an invite. The founder
// themselves has to accept before they show up publicly on the startup's
// page (see listAcceptedFoundersForStartup, used by StartupDetails.jsx).
export async function inviteFounder(owner, startupId, founderUserId) {
  const id = linkDocId(startupId, founderUserId);
  await setDoc(doc(db, COLLECTION, id), {
    startupId,
    founderUserId,
    invitedBy: owner.uid,
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function respondToFounderInvite(startupId, founderUserId, accept) {
  await updateDoc(doc(db, COLLECTION, linkDocId(startupId, founderUserId)), {
    status: accept ? "accepted" : "declined",
    updatedAt: serverTimestamp(),
  });
}

export async function getFounderLink(startupId, founderUserId) {
  const snap = await getDoc(doc(db, COLLECTION, linkDocId(startupId, founderUserId)));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function listAcceptedFoundersForStartup(startupId) {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("startupId", "==", startupId), where("status", "==", "accepted"))
  );
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// A citizen's own pending/accepted/declined founder invites, across every
// startup — powers a "Founder Invites" panel on their side.
export async function listMyFounderInvites(uid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("founderUserId", "==", uid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}
