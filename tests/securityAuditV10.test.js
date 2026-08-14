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

// V12.0 Phase 4/5 — before this fix, identityDocuments/serviceApplications'
// create rules compared request.resource.data.citizenId against a BARE
// (unsafe) `.data.citizenId` dot-access on the caller's own profile. For
// any citizen whose profile predates generateCitizenIdentity() running
// (i.e. citizenId not yet a field on that document at all), that bare
// access throws a rules evaluation error rather than a clean comparison —
// so a wholly legitimate, correctly-shaped request would fail with
// permission-denied instead of succeeding. Fixed to use the same
// `.get(field, default)` safe-accessor pattern already established for
// congoleseProfiles.ministryRole/ministryCode elsewhere in this file.
describe("identityDocuments — citizenId-absent profile no longer breaks create", () => {
  const NEW_CITIZEN_UID = "sec-new-citizen-1";
  const NEW_CITIZEN_EMAIL = "secnewcitizen@example.com";

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      // Deliberately NO citizenId field at all — simulates a profile that
      // predates identity-number generation.
      await setDoc(doc(ctx.firestore(), "congoleseProfiles", NEW_CITIZEN_UID), {
        firstName: "New", lastName: "Citizen", email: NEW_CITIZEN_EMAIL,
        role: "citizen", status: "pending_verification",
      });
    });
  });

  it("a citizen with no citizenId on their profile can still submit an identity document (citizenId omitted)", async () => {
    const citizen = testEnv.authenticatedContext(NEW_CITIZEN_UID, { email: NEW_CITIZEN_EMAIL });
    await assertSucceeds(
      addDoc(collection(citizen.firestore(), "identityDocuments"), {
        userId: NEW_CITIZEN_UID,
        citizenId: null,
        email: NEW_CITIZEN_EMAIL,
        documentType: "national_id",
        cloudinaryPublicId: "identityDocuments/sec-new-citizen-1/abc123",
        fileType: "image/jpeg",
        fileSize: 1024,
        status: "draft",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewerId: null,
        reviewedAt: null,
      })
    );
  });

  it("a citizen still cannot spoof a citizenId that doesn't match their (absent) profile value", async () => {
    const citizen = testEnv.authenticatedContext(NEW_CITIZEN_UID, { email: NEW_CITIZEN_EMAIL });
    await assertFails(
      addDoc(collection(citizen.firestore(), "identityDocuments"), {
        userId: NEW_CITIZEN_UID,
        citizenId: "CU-2026-999999",
        email: NEW_CITIZEN_EMAIL,
        documentType: "national_id",
        cloudinaryPublicId: "identityDocuments/sec-new-citizen-1/abc123",
        fileType: "image/jpeg",
        fileSize: 1024,
        status: "draft",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewerId: null,
        reviewedAt: null,
      })
    );
  });
});

// V12.0 Phase 4/5 — congoleseProfiles create previously blocked
// ministryCode/ministryRole/registryRole/provinceScope from being set on
// a brand-new profile, but not citizenId/memberNumber/registrationDate —
// a signup could stuff a self-chosen citizenId into their own first-ever
// profile document.
describe("congoleseProfiles — citizenId/memberNumber/registrationDate blocked at create", () => {
  const SELF_ID_UID = "sec-selfid-1";
  const SELF_ID_EMAIL = "secselfid@example.com";

  it("a new signup cannot set their own citizenId", async () => {
    const attacker = testEnv.authenticatedContext(SELF_ID_UID, { email: SELF_ID_EMAIL });
    await assertFails(
      setDoc(doc(attacker.firestore(), "congoleseProfiles", SELF_ID_UID), {
        userId: SELF_ID_UID, email: SELF_ID_EMAIL, firstName: "Self", lastName: "Id",
        role: "citizen", status: "pending_verification",
        citizenId: "CU-2026-000001",
      })
    );
  });

  it("a normal signup with no identity fields still succeeds", async () => {
    const citizen = testEnv.authenticatedContext(SELF_ID_UID, { email: SELF_ID_EMAIL });
    await assertSucceeds(
      setDoc(doc(citizen.firestore(), "congoleseProfiles", SELF_ID_UID), {
        userId: SELF_ID_UID, email: SELF_ID_EMAIL, firstName: "Self", lastName: "Id",
        role: "citizen", status: "pending_verification",
      })
    );
  });
});

// V12.0 Phase 1/31 — pushSendLogs: same server-write-only/admin-read-only
// shape as aiUsageLogs above (see firestore.rules).
describe("pushSendLogs — server-write-only, admin-read-only", () => {
  it("no signed-in client can create a push send log directly", async () => {
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(
      addDoc(collection(attacker.firestore(), "pushSendLogs"), {
        actorUid: ATTACKER_UID, targetUserId: VICTIM_UID, notificationType: "application_approved",
        outcome: "sent", tokensAttempted: 1, tokensSucceeded: 1, createdAt: serverTimestamp(),
      })
    );
  });

  it("a non-admin signed-in user cannot read push send logs", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "pushSendLogs"), {
        actorUid: ADMIN_UID, targetUserId: VICTIM_UID, notificationType: "application_approved",
        outcome: "sent", tokensAttempted: 1, tokensSucceeded: 1, createdAt: serverTimestamp(),
      });
    });
    const attacker = testEnv.authenticatedContext(ATTACKER_UID, { email: ATTACKER_EMAIL });
    await assertFails(getDocs(collection(attacker.firestore(), "pushSendLogs")));
  });

  it("an admin can read push send logs", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "pushSendLogs"), {
        actorUid: ADMIN_UID, targetUserId: VICTIM_UID, notificationType: "application_approved",
        outcome: "sent", tokensAttempted: 1, tokensSucceeded: 1, createdAt: serverTimestamp(),
      });
    });
    const admin = testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL });
    await assertSucceeds(getDocs(collection(admin.firestore(), "pushSendLogs")));
  });
});
