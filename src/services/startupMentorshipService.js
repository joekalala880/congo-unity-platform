import { collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { createNotification } from "./notificationService";

const COLLECTION = "startupMentorshipRequests";

function requestDocId(startupId, mentorUserId) {
  return `${startupId}_${mentorUserId}`;
}

export async function requestMentorship(owner, startup, mentor, message) {
  const id = requestDocId(startup.id, mentor.id);
  await setDoc(doc(db, COLLECTION, id), {
    startupId: startup.id,
    startupName: startup.name,
    startupOwnerUserId: owner.uid,
    startupOwnerEmail: owner.email,
    mentorUserId: mentor.id,
    mentorName: mentor.name,
    message,
    status: "pending",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Mentors are contactable via a free-text contactMethod (Startup Hub,
  // Phase 5 V1) that isn't guaranteed to be an email — best-effort only.
  if (mentor.contactMethod && mentor.contactMethod.includes("@")) {
    await createNotification({
      to: mentor.contactMethod,
      from: owner.email,
      fromUserId: owner.uid,
      type: "Mentorship Request",
      message: `${startup.name} requested mentorship from you.`,
      relatedRoute: "/startups/mentorship-requests",
    }).catch((err) => console.error("Failed to notify mentor of request:", err));
  }
}

export async function respondToMentorshipRequest(mentorUser, request, accept) {
  await updateDoc(doc(db, COLLECTION, request.id), {
    status: accept ? "accepted" : "declined",
    updatedAt: serverTimestamp(),
  });

  await createNotification({
    to: request.startupOwnerEmail,
    from: mentorUser.displayName || mentorUser.email,
    fromUserId: mentorUser.uid,
    type: "Mentorship Update",
    message: `Your mentorship request for ${request.startupName || "your startup"} was ${accept ? "accepted" : "declined"}.`,
    relatedRoute: "/my-startups",
  }).catch((err) => console.error("Failed to notify startup owner of response:", err));
}

export async function listMentorshipRequestsForMentor(mentorUserId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("mentorUserId", "==", mentorUserId)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

export async function listMentorshipRequestsForStartupOwner(ownerUid) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("startupOwnerUserId", "==", ownerUid)));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
}

// Admin/Commerce ministry staff only, per firestore.rules — powers the
// Commerce Ministry Startup Dashboard's mentorship activity stats.
export async function listAllMentorshipRequests() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
}
