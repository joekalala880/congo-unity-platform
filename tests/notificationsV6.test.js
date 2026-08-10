import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, serverTimestamp, setDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the notifications rule widening added in
 * Business/Economy Platform V6.0 Phase 11: ministry staff (any ministry)
 * can now create arbitrary-type notifications (mirrors the existing
 * isGovStaff()/isAnyRegistryStaff() branches — a Commerce staffer issuing
 * a business license, or any ministry triaging a procurement interest,
 * needs the same "notify the affected party" ability those roles already
 * had), and the new self-service 'New Applicant Received' type (a
 * candidate notifying an employer they applied — mirrors the existing
 * 'Job Application Update' type, just in the other direction).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const MINISTRY_STAFF_UID = "notif-ministry-staff-1";
const MINISTRY_STAFF_EMAIL = "ministrystaff@example.com";

const CANDIDATE_UID = "notif-candidate-1";
const CANDIDATE_EMAIL = "candidate@example.com";

const CITIZEN_UID = "notif-citizen-1";
const CITIZEN_EMAIL = "citizen@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-notifications-v6",
    firestore: {
      rules: readFileSync("firestore.rules", "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "congoleseProfiles", MINISTRY_STAFF_UID), {
      userId: MINISTRY_STAFF_UID, email: MINISTRY_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "commerce", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", CANDIDATE_UID), {
      userId: CANDIDATE_UID, email: CANDIDATE_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_UID), {
      userId: CITIZEN_UID, email: CITIZEN_EMAIL, role: "citizen", status: "verified",
    });
  });
});

function ministryStaffDb() { return testEnv.authenticatedContext(MINISTRY_STAFF_UID, { email: MINISTRY_STAFF_EMAIL }).firestore(); }
function candidateDb() { return testEnv.authenticatedContext(CANDIDATE_UID, { email: CANDIDATE_EMAIL }).firestore(); }
function citizenDb() { return testEnv.authenticatedContext(CITIZEN_UID, { email: CITIZEN_EMAIL }).firestore(); }

describe("notifications — ministry staff can now notify (Phase 11 widening)", () => {
  it("ministry staff can create an arbitrary-type notification (e.g. Business License Update)", async () => {
    await assertSucceeds(
      addDoc(collection(ministryStaffDb(), "notifications"), {
        to: CITIZEN_EMAIL, from: MINISTRY_STAFF_EMAIL, fromUserId: MINISTRY_STAFF_UID,
        type: "Business License Update", message: "Your license is now active.", relatedRoute: "/business-portal",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });

  it("a regular citizen (non-staff) cannot create an arbitrary-type notification", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "notifications"), {
        to: MINISTRY_STAFF_EMAIL, from: CITIZEN_EMAIL, fromUserId: CITIZEN_UID,
        type: "Business License Update", message: "Forged staff notification.", relatedRoute: "/business-portal",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });
});

describe("notifications — New Applicant Received (self-service, notify-someone-else type)", () => {
  it("a candidate can notify an employer that they applied", async () => {
    await assertSucceeds(
      addDoc(collection(candidateDb(), "notifications"), {
        to: CITIZEN_EMAIL, from: CANDIDATE_EMAIL, fromUserId: CANDIDATE_UID,
        type: "New Applicant Received", message: "A candidate applied to your job.", relatedRoute: "/employer/jobs/job-1/applicants",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });

  it("a candidate cannot spoof fromUserId when sending a New Applicant Received notification", async () => {
    await assertFails(
      addDoc(collection(candidateDb(), "notifications"), {
        to: CITIZEN_EMAIL, from: CANDIDATE_EMAIL, fromUserId: CITIZEN_UID,
        type: "New Applicant Received", message: "Spoofed sender.", relatedRoute: "/employer/jobs/job-1/applicants",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });
});
