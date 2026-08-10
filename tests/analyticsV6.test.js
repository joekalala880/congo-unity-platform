import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Business/Economy Platform V6.0 Phase 14
 * (Analytics): contentViewCounters (best-effort +1-only view counter,
 * same shape as the counters collection) and jobs.applicationCount (a
 * denormalized aggregate any signed-in applicant can bump by exactly 1,
 * without ever touching individual jobApplications documents).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "analytics-owner-1";
const OWNER_EMAIL = "analyticsowner@example.com";

const VIEWER_UID = "analytics-viewer-1";
const VIEWER_EMAIL = "viewer@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-analytics",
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
    await setDoc(doc(db, "congoleseProfiles", OWNER_UID), {
      userId: OWNER_UID, email: OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", VIEWER_UID), {
      userId: VIEWER_UID, email: VIEWER_EMAIL, role: "citizen", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function viewerDb() { return testEnv.authenticatedContext(VIEWER_UID, { email: VIEWER_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

describe("contentViewCounters — best-effort, signed-in, +1-only", () => {
  it("a signed-in user can create the first-view counter at 1", async () => {
    await assertSucceeds(setDoc(doc(viewerDb(), "contentViewCounters", "businesses_biz-1"), { value: 1 }));
  });

  it("a signed-out user cannot record a view", async () => {
    await assertFails(setDoc(doc(anonDb(), "contentViewCounters", "businesses_biz-1"), { value: 1 }));
  });

  it("an existing counter can only be bumped by exactly +1, never jumped or reset", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "contentViewCounters", "jobs_job-1"), { value: 5 });
    });
    await assertSucceeds(updateDoc(doc(viewerDb(), "contentViewCounters", "jobs_job-1"), { value: 6 }));
    await assertFails(updateDoc(doc(ownerDb(), "contentViewCounters", "jobs_job-1"), { value: 50 }));
  });

  it("anyone (including signed-out) can read a view counter", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "contentViewCounters", "businesses_biz-1"), { value: 3 });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "contentViewCounters", "businesses_biz-1")));
  });
});

describe("jobs.applicationCount — any signed-in applicant can bump it by exactly 1", () => {
  function jobPayload(overrides = {}) {
    return {
      employerId: OWNER_UID, employerEmail: OWNER_EMAIL, companyName: "Test Co", title: "Backend Engineer",
      description: "Build things.", category: "", type: "", locationType: "", location: "",
      experienceLevel: "", salaryRange: "", status: "pending_approval", rejectionReason: "", applicationCount: 0,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), closedAt: null,
      ...overrides,
    };
  }

  it("a job is created with applicationCount 0", async () => {
    await assertSucceeds(addDoc(collection(ownerDb(), "jobs"), jobPayload()));
  });

  it("a non-owner applicant can bump applicationCount by exactly 1, but not by more, and not touch other fields", async () => {
    let jobId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "jobs"), jobPayload());
      jobId = ref.id;
    });

    await assertSucceeds(updateDoc(doc(viewerDb(), "jobs", jobId), { applicationCount: 1, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(viewerDb(), "jobs", jobId), { applicationCount: 3, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(viewerDb(), "jobs", jobId), { applicationCount: 2, title: "Hacked Title", updatedAt: serverTimestamp() }));
  });
});
