import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDocs, collection, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

/**
 * Firebase Emulator tests for the National Citizen Portal pass — almost
 * entirely about the one new collection this phase introduced
 * (appointments). The dashboard's new stat cards / "Your Activity" section
 * are reads against collections (driverLicenses, serviceApplications,
 * verificationAuditLogs, serviceApplicationAuditLogs, driverLicenseAuditLogs)
 * whose rules already have coverage in driverLicense.test.js and
 * governmentServicesDashboard.test.js — see those files rather than
 * re-testing the same rules a third time here.
 *
 * BEFORE RUNNING: same as the other test files — `npm run emulators` in
 * one terminal, `npm test` in another.
 */

let testEnv;

const CITIZEN_UID = "citizen-1";
const CITIZEN_EMAIL = "citizen1@example.com";
const CITIZEN_ID = "CU-0001";

const OTHER_UID = "citizen-2";
const OTHER_EMAIL = "citizen2@example.com";

const ADMIN_UID = "admin-1";
const ADMIN_EMAIL = "admin1@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test",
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
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_UID), {
      userId: CITIZEN_UID,
      email: CITIZEN_EMAIL,
      citizenId: CITIZEN_ID,
      memberNumber: "M-0001",
      role: "citizen",
      status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_UID), {
      userId: OTHER_UID,
      email: OTHER_EMAIL,
      citizenId: "CU-0002",
      memberNumber: "M-0002",
      role: "citizen",
      status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID,
      email: ADMIN_EMAIL,
      citizenId: "CU-ADMIN",
      memberNumber: "M-ADMIN",
      role: "admin",
      status: "verified",
    });
  });
});

function citizenDb() {
  return testEnv.authenticatedContext(CITIZEN_UID, { email: CITIZEN_EMAIL }).firestore();
}
function otherCitizenDb() {
  return testEnv.authenticatedContext(OTHER_UID, { email: OTHER_EMAIL }).firestore();
}
function adminDb() {
  return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore();
}
function strangerDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function appointmentPayload(overrides = {}) {
  return {
    citizenUserId: CITIZEN_UID,
    citizenId: CITIZEN_ID,
    title: "Passport Interview",
    serviceType: "passport",
    location: "Congo Unity Consular Office",
    scheduledAt: serverTimestamp(),
    status: "scheduled",
    notes: "",
    createdAt: serverTimestamp(),
    createdBy: ADMIN_UID,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("appointments collection", () => {
  it("only an admin can create an appointment", async () => {
    await assertFails(
      setDoc(doc(citizenDb(), "appointments", "appt-1"), appointmentPayload())
    );
    await assertSucceeds(
      setDoc(doc(adminDb(), "appointments", "appt-1"), appointmentPayload())
    );
  });

  it("rejects an invalid serviceType", async () => {
    await assertFails(
      setDoc(doc(adminDb(), "appointments", "appt-1"), appointmentPayload({ serviceType: "not_a_real_service" }))
    );
  });

  it("accepts an appointment with no serviceType at all (a generic consular appointment)", async () => {
    const payload = appointmentPayload();
    delete payload.serviceType;
    await assertSucceeds(setDoc(doc(adminDb(), "appointments", "appt-1"), payload));
  });

  it("the citizen it's for can read it; a stranger and another citizen cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });

    await assertSucceeds(getDocs(query(collection(citizenDb(), "appointments"), where("citizenUserId", "==", CITIZEN_UID))));
    await assertFails(getDocs(collection(strangerDb(), "appointments")));
    await assertFails(getDocs(query(collection(otherCitizenDb(), "appointments"), where("citizenUserId", "==", CITIZEN_UID))));
  });

  it("only an admin can update an appointment (e.g. marking it completed/cancelled)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });

    await assertFails(
      updateDoc(doc(citizenDb(), "appointments", "appt-1"), { status: "cancelled", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb(), "appointments", "appt-1"), { status: "cancelled", updatedAt: serverTimestamp() })
    );
  });

  it("rejects an unmodeled status value", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "appointments", "appt-1"), { status: "rescheduled", updatedAt: serverTimestamp() })
    );
  });

  it("identity fields (citizenUserId, citizenId, createdAt) are immutable on update", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "appointments", "appt-1"), {
        citizenUserId: OTHER_UID,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("only an admin can delete an appointment", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-2"), appointmentPayload());
    });

    await assertFails(deleteDoc(doc(citizenDb(), "appointments", "appt-1")));
    await assertSucceeds(deleteDoc(doc(adminDb(), "appointments", "appt-2")));
  });
});
