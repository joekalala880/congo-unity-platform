import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Business/Economy Platform V6.0 Phase 12
 * (Messaging safety): blockedUsers (deterministic-ID `blockerUid_
 * blockedUid`, blocks new messages from the blocked user) and
 * userReports (owner-submits/admin-reviews, same shape as
 * businessReports/crisisReports). Candidate<->Employer, Business<->
 * Commerce Ministry, and Investor<->Business messaging itself is
 * unchanged — it already worked via the existing generic conversations/
 * messages collections (any two signed-in users), so this suite only
 * covers what's new.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const ALICE_UID = "msgsafety-alice-1";
const ALICE_EMAIL = "alice@example.com";

const BOB_UID = "msgsafety-bob-1";
const BOB_EMAIL = "bob@example.com";

const ADMIN_UID = "msgsafety-admin-1";
const ADMIN_EMAIL = "admin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-messaging-safety",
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
    await setDoc(doc(db, "congoleseProfiles", ALICE_UID), {
      userId: ALICE_UID, email: ALICE_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", BOB_UID), {
      userId: BOB_UID, email: BOB_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function aliceDb() { return testEnv.authenticatedContext(ALICE_UID, { email: ALICE_EMAIL }).firestore(); }
function bobDb() { return testEnv.authenticatedContext(BOB_UID, { email: BOB_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }

function messagePayload(overrides = {}) {
  return {
    conversationId: [ALICE_UID, BOB_UID].sort().join("_"),
    senderId: BOB_UID, recipientId: ALICE_UID, text: "Hi Alice!",
    read: false, createdAt: serverTimestamp(),
    ...overrides,
  };
}

describe("blockedUsers — deterministic ID, blocker-managed", () => {
  it("a user can block another user; the doc ID must be blockerUid_blockedUid", async () => {
    await assertSucceeds(
      setDoc(doc(aliceDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`), {
        blockerUserId: ALICE_UID, blockedUserId: BOB_UID, createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(aliceDb(), "blockedUsers", "wrong-id"), {
        blockerUserId: ALICE_UID, blockedUserId: BOB_UID, createdAt: serverTimestamp(),
      })
    );
  });

  it("a user cannot create a block record on someone else's behalf", async () => {
    await assertFails(
      setDoc(doc(bobDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`), {
        blockerUserId: ALICE_UID, blockedUserId: BOB_UID, createdAt: serverTimestamp(),
      })
    );
  });

  it("only the blocker can read or delete (unblock) their own block record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`), {
        blockerUserId: ALICE_UID, blockedUserId: BOB_UID, createdAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(aliceDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`)));
    await assertFails(getDoc(doc(bobDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(deleteDoc(doc(bobDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`)));
    await assertSucceeds(deleteDoc(doc(aliceDb(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`)));
  });
});

describe("messages — a blocked sender cannot send new messages to the blocker", () => {
  it("Bob can message Alice normally", async () => {
    await assertSucceeds(addDoc(collection(bobDb(), "messages"), messagePayload()));
  });

  it("once Alice blocks Bob, Bob can no longer send Alice a message", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "blockedUsers", `${ALICE_UID}_${BOB_UID}`), {
        blockerUserId: ALICE_UID, blockedUserId: BOB_UID, createdAt: serverTimestamp(),
      });
    });
    await assertFails(addDoc(collection(bobDb(), "messages"), messagePayload()));
    // The reverse direction (Alice -> Bob) is untouched by Alice's block.
    await assertSucceeds(addDoc(collection(aliceDb(), "messages"), messagePayload({ senderId: ALICE_UID, recipientId: BOB_UID })));
  });
});

describe("userReports — owner-submits, admin-reviews", () => {
  it("a user can report another user; a self-report is rejected", async () => {
    await assertSucceeds(
      addDoc(collection(bobDb(), "userReports"), {
        reporterUserId: BOB_UID, reportedUserId: ALICE_UID, conversationId: "", reason: "Sending spam links.",
        status: "pending", createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(bobDb(), "userReports"), {
        reporterUserId: BOB_UID, reportedUserId: BOB_UID, conversationId: "", reason: "Self report.",
        status: "pending", createdAt: serverTimestamp(),
      })
    );
  });

  it("only admin (or the reporter) can read a report; only admin can update its status", async () => {
    let reportId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "userReports"), {
        reporterUserId: BOB_UID, reportedUserId: ALICE_UID, conversationId: "", reason: "Abusive language.",
        status: "pending", createdAt: serverTimestamp(),
      });
      reportId = ref.id;
    });

    await assertSucceeds(getDoc(doc(bobDb(), "userReports", reportId)));
    await assertFails(getDoc(doc(aliceDb(), "userReports", reportId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(adminDb(), "userReports", reportId)));

    await assertFails(updateDoc(doc(bobDb(), "userReports", reportId), { status: "dismissed", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "userReports", reportId), { status: "reviewed", updatedAt: serverTimestamp() }));
  });
});
