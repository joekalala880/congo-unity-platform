import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the V10.0 Phase 19 full security audit
 * findings and fixes:
 *  - congoleseProfiles.followers: a signed-in user could previously
 *    overwrite ANY other user's entire followers array (forge/wipe
 *    followers) since only the changed-key NAME was checked, not the
 *    diff's content. Fixed to only allow adding/removing the caller's
 *    own email.
 *  - notifications: message/from length caps and a same-origin-only
 *    relatedRoute, closing the large-payload / external-link vector.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const VICTIM_UID = "sec-victim-1";
const VICTIM_EMAIL = "secvictim@example.com";

const ATTACKER_UID = "sec-attacker-1";
const ATTACKER_EMAIL = "secattacker@example.com";

const OTHER_UID = "sec-other-1";
const OTHER_EMAIL = "secother@example.com";

const ADMIN_UID = "sec-admin-1";
const ADMIN_EMAIL = "secadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-security-audit-v10",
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

  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "congoleseProfiles", VICTIM_UID), {
      firstName: "Victim", lastName: "User", email: VICTIM_EMAIL,
      role: null, status: "verified", followers: [OTHER_EMAIL],
    });
    await setDoc(doc(db, "congoleseProfiles", ATTACKER_UID), {
      firstName: "Attacker", lastName: "User", email: ATTACKER_EMAIL,
      role: null, status: "verified", followers: [],
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_UID), {
      firstName: "Other", lastName: "User", email: OTHER_EMAIL,
      role: null, status: "verified", followers: [],
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      firstName: "Admin", lastName: "User", email: ADMIN_EMAIL,
      role: "admin", status: "verified", followers: [],
    });
  });
});

describe("congoleseProfiles.followers — cross-user forgery closed", () => {
  it("an attacker cannot overwrite another user's entire followers array", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      updateDoc(doc(attacker.firestore(), "congoleseProfiles", VICTIM_UID), {
        followers: ["fake1@example.com", "fake2@example.com"],
      })
    );
  });

  it("an attacker cannot wipe another user's followers array", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      updateDoc(doc(attacker.firestore(), "congoleseProfiles", VICTIM_UID), { followers: [] })
    );
  });

  it("an attacker cannot remove someone ELSE's email from a victim's followers", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    // OTHER_EMAIL is already following VICTIM — attacker tries to unfollow
    // on OTHER's behalf without being OTHER themselves.
    await assertFails(
      updateDoc(doc(attacker.firestore(), "congoleseProfiles", VICTIM_UID), { followers: [] })
    );
  });

  it("a user CAN still add their own email to someone else's followers (a real follow)", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertSucceeds(
      updateDoc(doc(attacker.firestore(), "congoleseProfiles", VICTIM_UID), {
        followers: [OTHER_EMAIL, ATTACKER_EMAIL],
      })
    );
  });

  it("a user CAN still remove their own email from someone else's followers (a real unfollow)", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "congoleseProfiles", VICTIM_UID), {
        followers: [OTHER_EMAIL, ATTACKER_EMAIL],
      });
    });
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertSucceeds(
      updateDoc(doc(attacker.firestore(), "congoleseProfiles", VICTIM_UID), {
        followers: [OTHER_EMAIL],
      })
    );
  });
});

describe("notifications — payload hardening", () => {
  it("rejects a message over 500 characters", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      setDoc(doc(attacker.firestore(), "notifications", "spam-1"), {
        to: VICTIM_EMAIL,
        from: "Attacker",
        fromUserId: ATTACKER_UID,
        type: "New Follower",
        message: "x".repeat(501),
        relatedRoute: "/followers",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("rejects a from field over 120 characters", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      setDoc(doc(attacker.firestore(), "notifications", "spam-2"), {
        to: VICTIM_EMAIL,
        from: "x".repeat(121),
        fromUserId: ATTACKER_UID,
        type: "New Follower",
        message: "Hello",
        relatedRoute: "/followers",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("rejects a relatedRoute that isn't a same-origin path", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      setDoc(doc(attacker.firestore(), "notifications", "spam-3"), {
        to: VICTIM_EMAIL,
        from: "Attacker",
        fromUserId: ATTACKER_UID,
        type: "New Follower",
        message: "Hello",
        relatedRoute: "https://evil.example.com/phish",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("still allows a normal, well-formed self-service notification", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertSucceeds(
      setDoc(doc(attacker.firestore(), "notifications", "legit-1"), {
        to: VICTIM_EMAIL,
        from: "Attacker User",
        fromUserId: ATTACKER_UID,
        type: "New Follower",
        message: "Attacker User started following you.",
        relatedRoute: "/followers",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("still allows omitting relatedRoute entirely", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertSucceeds(
      setDoc(doc(attacker.firestore(), "notifications", "legit-2"), {
        to: VICTIM_EMAIL,
        from: "Attacker User",
        fromUserId: ATTACKER_UID,
        type: "New Follower",
        message: "Attacker User started following you.",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });
});

// V12.0 Phase 9 — AI usage logs are written server-side only (Admin SDK,
// api/ai-assistant.js), never carry message/reply content, and must not
// be writable by any client — this proves both halves of that boundary.
describe("aiUsageLogs — server-write-only, admin-read-only", () => {
  it("no signed-in client can create an AI usage log directly", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      addDoc(collection(attacker.firestore(), "aiUsageLogs"), {
        uid: ATTACKER_UID,
        outcome: "success",
        hadAction: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("an anonymous client cannot create an AI usage log", async () => {
    const anon = testEnv.unauthenticatedContext();
    await assertFails(
      addDoc(collection(anon.firestore(), "aiUsageLogs"), {
        uid: "nobody",
        outcome: "success",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a non-admin signed-in user cannot read AI usage logs", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "aiUsageLogs"), {
        uid: VICTIM_UID, outcome: "success", hadAction: false, createdAt: serverTimestamp(),
      });
    });
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(getDocs(collection(attacker.firestore(), "aiUsageLogs")));
  });

  it("an admin can read AI usage logs", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "aiUsageLogs"), {
        uid: VICTIM_UID, outcome: "success", hadAction: false, createdAt: serverTimestamp(),
      });
    });
    const admin = testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL });
    await assertSucceeds(getDocs(collection(admin.firestore(), "aiUsageLogs")));
  });
});
