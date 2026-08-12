import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Agriculture Business Hub (Business/
 * Economy Platform V6.0 Phase 9): agricultureProfiles (self-registered
 * farmer/cooperative/buyer/supplier directory, same shape as mentors)
 * and agriculturalOpportunities (admin-managed, same shape as
 * startupOpportunities). Produce/equipment listings are NOT modeled
 * here — they reuse marketplaceListings from Phase 8.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const FARMER_UID = "agri-farmer-1";
const FARMER_EMAIL = "farmer@example.com";

const STRANGER_UID = "agri-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const ADMIN_UID = "agri-admin-1";
const ADMIN_EMAIL = "admin@example.com";

const AG_ADMIN_UID = "agri-ministry-admin-1";
const AG_ADMIN_EMAIL = "agministryadmin@example.com";

const AG_OFFICER_UID = "agri-ministry-officer-1";
const AG_OFFICER_EMAIL = "agministryofficer@example.com";

const HEALTH_STAFF_UID = "agri-health-staff-1";
const HEALTH_STAFF_EMAIL = "agrihealthstaff@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-agriculture",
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
    await setDoc(doc(db, "congoleseProfiles", FARMER_UID), {
      userId: FARMER_UID, email: FARMER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_ADMIN_UID), {
      userId: AG_ADMIN_UID, email: AG_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_OFFICER_UID), {
      userId: AG_OFFICER_UID, email: AG_OFFICER_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
  });
});

function farmerDb() { return testEnv.authenticatedContext(FARMER_UID, { email: FARMER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function agAdminDb() { return testEnv.authenticatedContext(AG_ADMIN_UID, { email: AG_ADMIN_EMAIL }).firestore(); }
function agOfficerDb() { return testEnv.authenticatedContext(AG_OFFICER_UID, { email: AG_OFFICER_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function profilePayload(overrides = {}) {
  return {
    name: "Kivu Farmers Cooperative", role: "cooperative", description: "Maize and cassava cooperative.",
    produceOrServices: "Maize, cassava", province: "North Kivu", contactMethod: "farmer@example.com",
    status: "active", updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("agricultureProfiles — self-registered directory, doc ID == uid", () => {
  it("a citizen can create and update their own profile", async () => {
    await assertSucceeds(setDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), profilePayload()));
    await assertSucceeds(setDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), profilePayload({ description: "Updated." })));
  });

  it("a stranger cannot create a profile for someone else", async () => {
    await assertFails(setDoc(doc(strangerDb(), "agricultureProfiles", FARMER_UID), profilePayload()));
  });

  it("an invalid role is rejected", async () => {
    await assertFails(setDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), profilePayload({ role: "landlord" })));
  });

  it("an active profile is publicly readable; an inactive one is not (except to the owner/admin)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureProfiles", FARMER_UID), profilePayload());
    });
    await assertSucceeds(getDoc(doc(anonDb(), "agricultureProfiles", FARMER_UID)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "agricultureProfiles", FARMER_UID), { status: "inactive" });
    });
    await assertFails(getDoc(doc(anonDb(), "agricultureProfiles", FARMER_UID)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID)));
  });

  it("an admin can deactivate a profile; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureProfiles", FARMER_UID), profilePayload());
    });
    await assertFails(updateDoc(doc(strangerDb(), "agricultureProfiles", FARMER_UID), { status: "inactive", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "agricultureProfiles", FARMER_UID), { status: "inactive", updatedAt: serverTimestamp() }));
  });
});

describe("agriculturalOpportunities — admin-managed, public if active", () => {
  it("only an admin can create an opportunity", async () => {
    await assertFails(addDoc(collection(strangerDb(), "agriculturalOpportunities"), {
      opportunityType: "grant", name: "Fake Grant", description: "", organization: "", province: "",
      applicationUrl: "", status: "active", createdBy: STRANGER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(addDoc(collection(adminDb(), "agriculturalOpportunities"), {
      opportunityType: "grant", name: "Real Grant", description: "", organization: "", province: "",
      applicationUrl: "", status: "active", createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("an inactive opportunity is not publicly readable", async () => {
    let opportunityId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "agriculturalOpportunities"), {
        opportunityType: "training", name: "Test Training", description: "", organization: "", province: "",
        applicationUrl: "", status: "inactive", createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      opportunityId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "agriculturalOpportunities", opportunityId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(adminDb(), "agriculturalOpportunities", opportunityId)));
  });

  it("V8.0: Agriculture ministry ADMIN can create an opportunity; ministry OFFICER (staff-tier) cannot", async () => {
    await assertFails(addDoc(collection(agOfficerDb(), "agriculturalOpportunities"), {
      opportunityType: "grant", name: "Officer Attempt", description: "", organization: "", province: "",
      eligibility: "", deadline: "", amount: "", applicationUrl: "", status: "active",
      createdBy: AG_OFFICER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(addDoc(collection(agAdminDb(), "agriculturalOpportunities"), {
      opportunityType: "youth_agriculture", name: "Youth Grant", description: "", organization: "", province: "",
      eligibility: "Ages 18-30", deadline: "2026-12-31", amount: "$1000", applicationUrl: "", status: "active",
      createdBy: AG_ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("V8.0: Agriculture ministry (either tier) can read a pending/inactive opportunity for oversight", async () => {
    let opportunityId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "agriculturalOpportunities"), {
        opportunityType: "financing", name: "Draft Financing Program", description: "", organization: "", province: "",
        eligibility: "", deadline: "", amount: "", applicationUrl: "", status: "inactive",
        createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      opportunityId = ref.id;
    });
    await assertSucceeds(getDoc(doc(agOfficerDb(), "agriculturalOpportunities", opportunityId)));
  });
});

describe("V8.0: agricultureProfiles verification widening (Phase 5)", () => {
  it("a citizen cannot set verified on create", async () => {
    await assertFails(setDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), profilePayload({ verified: true })));
  });

  it("Agriculture ministry staff can verify a buyer/supplier profile; health staff cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureProfiles", FARMER_UID), profilePayload({ role: "supplier" }));
    });
    await assertFails(
      updateDoc(doc(healthStaffDb(), "agricultureProfiles", FARMER_UID), {
        verified: true, verifiedBy: HEALTH_STAFF_UID, verifiedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(agOfficerDb(), "agricultureProfiles", FARMER_UID), {
        verified: true, verifiedBy: AG_OFFICER_UID, verifiedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("the owner cannot flip their own verified flag, but CAN edit content while preserving it", async () => {
    // verifiedAt seeded as null (not serverTimestamp()) so the follow-up
    // write below can reproduce an identical value for the equality check
    // — what matters here is that the *value* stays pinned, not its type.
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "agricultureProfiles", FARMER_UID), profilePayload({
        role: "supplier", verified: true, verifiedBy: AG_OFFICER_UID, verifiedAt: null,
      }));
    });
    await assertFails(
      updateDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), { verified: false, updatedAt: serverTimestamp() })
    );
    // A merge-style write (all required fields + the unchanged verified
    // trio) mirrors what saveMyAgricultureProfile's {merge:true} produces.
    await assertSucceeds(
      setDoc(doc(farmerDb(), "agricultureProfiles", FARMER_UID), profilePayload({
        role: "supplier", description: "Updated description.",
        verified: true, verifiedBy: AG_OFFICER_UID, verifiedAt: null,
      }), { merge: true })
    );
  });
});
