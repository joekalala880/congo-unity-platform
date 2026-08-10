import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Business/Economy Platform V6.0 Phase 13
 * (Fraud & Moderation): contentReports, a generic owner-submits/admin-
 * reviews collection for target types that didn't already have their own
 * report flow — investmentOpportunity, marketplaceListing, startup.
 * "Fake businesses" (businessReports) and "scam jobs" (jobReports) are
 * pre-existing and untouched; "abusive employers" reuses userReports
 * (Phase 12).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const REPORTER_UID = "content-report-reporter-1";
const REPORTER_EMAIL = "reporter@example.com";

const STRANGER_UID = "content-report-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const ADMIN_UID = "content-report-admin-1";
const ADMIN_EMAIL = "admin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-content-reports",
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
    await setDoc(doc(db, "congoleseProfiles", REPORTER_UID), {
      userId: REPORTER_UID, email: REPORTER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function reporterDb() { return testEnv.authenticatedContext(REPORTER_UID, { email: REPORTER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }

function reportPayload(overrides = {}) {
  return {
    reporterUserId: REPORTER_UID, targetType: "investmentOpportunity", targetId: "opp-1",
    targetTitle: "Suspicious Seed Round", reason: "Asks for an upfront fee before any funding is sent.",
    status: "pending", createdAt: serverTimestamp(),
    ...overrides,
  };
}

describe("contentReports — owner-submits, admin-reviews", () => {
  it("a signed-in user can report an investment opportunity, marketplace listing, or startup", async () => {
    await assertSucceeds(addDoc(collection(reporterDb(), "contentReports"), reportPayload()));
    await assertSucceeds(addDoc(collection(reporterDb(), "contentReports"), reportPayload({ targetType: "marketplaceListing", targetId: "listing-1", targetTitle: "Too-good-to-be-true tractors" })));
    await assertSucceeds(addDoc(collection(reporterDb(), "contentReports"), reportPayload({ targetType: "startup", targetId: "startup-1", targetTitle: "Fake Unicorn Inc." })));
  });

  it("a job target type is rejected — scam jobs already have their own jobReports flow", async () => {
    await assertFails(addDoc(collection(reporterDb(), "contentReports"), reportPayload({ targetType: "job", targetId: "job-1", targetTitle: "Fake Job" })));
  });

  it("a user cannot submit a report on someone else's behalf", async () => {
    await assertFails(addDoc(collection(strangerDb(), "contentReports"), reportPayload({ reporterUserId: REPORTER_UID })));
  });

  it("only admin (or the reporter) can read a report; only admin can update its status", async () => {
    let reportId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "contentReports"), reportPayload());
      reportId = ref.id;
    });

    await assertSucceeds(getDoc(doc(reporterDb(), "contentReports", reportId)));
    await assertFails(getDoc(doc(strangerDb(), "contentReports", reportId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(adminDb(), "contentReports", reportId)));

    await assertFails(updateDoc(doc(reporterDb(), "contentReports", reportId), { status: "dismissed", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "contentReports", reportId), { status: "actioned", updatedAt: serverTimestamp() }));
  });
});
