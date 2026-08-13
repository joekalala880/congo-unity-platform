import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for V8.0 Phase 23: agricultureAuditLogs — an
 * append-only trail for sensitive Agriculture/Environment ministry
 * decisions (farmer/cooperative verification, crop-disease-report review,
 * public alert creation, listing suspension) plus cooperative membership
 * changes logged by a plain-citizen cooperative admin. Also covers the
 * Phase 22 contentReports targetType widening (cooperative,
 * agriculturalOpportunity, agricultureProfile).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const AG_STAFF_UID = "auditlog-ag-staff-1";
const AG_STAFF_EMAIL = "agstaff@example.com";

const OTHER_MINISTRY_STAFF_UID = "auditlog-other-ministry-1";
const OTHER_MINISTRY_STAFF_EMAIL = "commercestaff@example.com";

const COOP_ADMIN_UID = "auditlog-coop-admin-1";
const COOP_ADMIN_EMAIL = "coopadmin@example.com";

const NEUTRAL_CITIZEN_UID = "auditlog-citizen-1";
const NEUTRAL_CITIZEN_EMAIL = "citizen@example.com";

const COOP_ID = "COOP-2026-000111";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-agriculture-audit-logs",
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
    await setDoc(doc(db, "congoleseProfiles", AG_STAFF_UID), {
      userId: AG_STAFF_UID, email: AG_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_MINISTRY_STAFF_UID), {
      userId: OTHER_MINISTRY_STAFF_UID, email: OTHER_MINISTRY_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "commerce", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", COOP_ADMIN_UID), {
      userId: COOP_ADMIN_UID, email: COOP_ADMIN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", NEUTRAL_CITIZEN_UID), {
      userId: NEUTRAL_CITIZEN_UID, email: NEUTRAL_CITIZEN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "cooperativeMembers", `${COOP_ID}_${COOP_ADMIN_UID}`), {
      cooperativeId: COOP_ID, userId: COOP_ADMIN_UID, userEmail: COOP_ADMIN_EMAIL,
      role: "admin", status: "active", requestMessage: "",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  });
});

function agStaffDb() { return testEnv.authenticatedContext(AG_STAFF_UID, { email: AG_STAFF_EMAIL }).firestore(); }
function otherMinistryStaffDb() { return testEnv.authenticatedContext(OTHER_MINISTRY_STAFF_UID, { email: OTHER_MINISTRY_STAFF_EMAIL }).firestore(); }
function coopAdminDb() { return testEnv.authenticatedContext(COOP_ADMIN_UID, { email: COOP_ADMIN_EMAIL }).firestore(); }
function neutralCitizenDb() { return testEnv.authenticatedContext(NEUTRAL_CITIZEN_UID, { email: NEUTRAL_CITIZEN_EMAIL }).firestore(); }

describe("agricultureAuditLogs — ministry_staff actor", () => {
  it("Agriculture ministry staff can log a farmer verification action", async () => {
    await assertSucceeds(
      addDoc(collection(agStaffDb(), "agricultureAuditLogs"), {
        action: "farmer_verified", targetType: "farmer", targetId: "farmer-1",
        actorId: AG_STAFF_UID, actorEmail: AG_STAFF_EMAIL, actorRole: "ministry_staff",
        details: "FARM-2026-000001", createdAt: serverTimestamp(),
      })
    );
  });

  it("a Commerce ministry staffer (wrong ministry) cannot log an agriculture audit entry", async () => {
    await assertFails(
      addDoc(collection(otherMinistryStaffDb(), "agricultureAuditLogs"), {
        action: "farmer_verified", targetType: "farmer", targetId: "farmer-1",
        actorId: OTHER_MINISTRY_STAFF_UID, actorEmail: OTHER_MINISTRY_STAFF_EMAIL, actorRole: "ministry_staff",
        details: "cross-ministry attempt", createdAt: serverTimestamp(),
      })
    );
  });

  it("a plain citizen cannot self-attribute a ministry_staff-role log entry", async () => {
    await assertFails(
      addDoc(collection(neutralCitizenDb(), "agricultureAuditLogs"), {
        action: "farmer_verified", targetType: "farmer", targetId: "farmer-1",
        actorId: NEUTRAL_CITIZEN_UID, actorEmail: NEUTRAL_CITIZEN_EMAIL, actorRole: "ministry_staff",
        details: "forged staff log", createdAt: serverTimestamp(),
      })
    );
  });

  it("Agriculture ministry staff can read the audit log", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureAuditLogs", "log-1"), {
        action: "farmer_verified", targetType: "farmer", targetId: "farmer-1",
        actorId: AG_STAFF_UID, actorEmail: AG_STAFF_EMAIL, actorRole: "ministry_staff",
        details: "", createdAt: serverTimestamp(),
      });
    });
    const { getDoc } = await import("firebase/firestore");
    await assertSucceeds(getDoc(doc(agStaffDb(), "agricultureAuditLogs", "log-1")));
  });

  it("a plain citizen cannot read the audit log", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureAuditLogs", "log-1"), {
        action: "farmer_verified", targetType: "farmer", targetId: "farmer-1",
        actorId: AG_STAFF_UID, actorEmail: AG_STAFF_EMAIL, actorRole: "ministry_staff",
        details: "", createdAt: serverTimestamp(),
      });
    });
    const { getDoc } = await import("firebase/firestore");
    await assertFails(getDoc(doc(neutralCitizenDb(), "agricultureAuditLogs", "log-1")));
  });
});

describe("agricultureAuditLogs — citizen actor (cooperative membership changes)", () => {
  it("a cooperative admin can log a membership change for their own cooperative", async () => {
    await assertSucceeds(
      addDoc(collection(coopAdminDb(), "agricultureAuditLogs"), {
        action: "cooperative_membership_change", targetType: "cooperative", targetId: COOP_ID,
        actorId: COOP_ADMIN_UID, actorEmail: COOP_ADMIN_EMAIL, actorRole: "citizen",
        details: "Member accepted.", createdAt: serverTimestamp(),
      })
    );
  });

  it("a non-admin citizen cannot log a membership change for a cooperative they don't administer", async () => {
    await assertFails(
      addDoc(collection(neutralCitizenDb(), "agricultureAuditLogs"), {
        action: "cooperative_membership_change", targetType: "cooperative", targetId: COOP_ID,
        actorId: NEUTRAL_CITIZEN_UID, actorEmail: NEUTRAL_CITIZEN_EMAIL, actorRole: "citizen",
        details: "Forged log entry.", createdAt: serverTimestamp(),
      })
    );
  });

  it("a cooperative admin cannot use the citizen branch for an unrelated action type", async () => {
    await assertFails(
      addDoc(collection(coopAdminDb(), "agricultureAuditLogs"), {
        action: "farmer_verified", targetType: "cooperative", targetId: COOP_ID,
        actorId: COOP_ADMIN_UID, actorEmail: COOP_ADMIN_EMAIL, actorRole: "citizen",
        details: "Out of scope action.", createdAt: serverTimestamp(),
      })
    );
  });

  it("audit log entries are append-only — no update, no delete", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureAuditLogs", "log-2"), {
        action: "cooperative_membership_change", targetType: "cooperative", targetId: COOP_ID,
        actorId: COOP_ADMIN_UID, actorEmail: COOP_ADMIN_EMAIL, actorRole: "citizen",
        details: "", createdAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(coopAdminDb(), "agricultureAuditLogs", "log-2"), { details: "tampered" }));
    const { deleteDoc } = await import("firebase/firestore");
    await assertFails(deleteDoc(doc(agStaffDb(), "agricultureAuditLogs", "log-2")));
  });
});

describe("contentReports — V8.0 Phase 22 targetType widening", () => {
  it("a signed-in user can report a cooperative", async () => {
    await assertSucceeds(
      addDoc(collection(neutralCitizenDb(), "contentReports"), {
        reporterUserId: NEUTRAL_CITIZEN_UID, targetType: "cooperative", targetId: COOP_ID,
        targetTitle: "Suspicious Cooperative", reason: "Looks fraudulent.", status: "pending",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a signed-in user can report an agricultural opportunity/grant", async () => {
    await assertSucceeds(
      addDoc(collection(neutralCitizenDb(), "contentReports"), {
        reporterUserId: NEUTRAL_CITIZEN_UID, targetType: "agriculturalOpportunity", targetId: "opp-1",
        targetTitle: "Fake Grant", reason: "Misleading grant listing.", status: "pending",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a signed-in user can report a buyer/supplier agriculture profile", async () => {
    await assertSucceeds(
      addDoc(collection(neutralCitizenDb(), "contentReports"), {
        reporterUserId: NEUTRAL_CITIZEN_UID, targetType: "agricultureProfile", targetId: "profile-1",
        targetTitle: "Fake Buyer", reason: "Fraudulent supplier.", status: "pending",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("still rejects an arbitrary out-of-enum targetType", async () => {
    await assertFails(
      addDoc(collection(neutralCitizenDb(), "contentReports"), {
        reporterUserId: NEUTRAL_CITIZEN_UID, targetType: "somethingElse", targetId: "x-1",
        targetTitle: "X", reason: "test", status: "pending",
        createdAt: serverTimestamp(),
      })
    );
  });
});
