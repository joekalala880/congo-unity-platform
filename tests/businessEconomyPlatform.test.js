import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Business/Economy Platform V6.0 V1:
 * candidateProfiles (new), plus the businessRegistry read rule widened to
 * include Ministry of Commerce staff (canStaffBusinessRegistry() — the
 * National Registry Platform's own role axis — is untouched and still
 * covered by registryPlatform.test.js).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const CANDIDATE_UID = "biz-candidate-1";
const CANDIDATE_EMAIL = "candidate@example.com";

const STRANGER_UID = "biz-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const OWNER_UID = "biz-owner-1";
const OWNER_EMAIL = "owner@example.com";

const COMMERCE_STAFF_UID = "biz-commerce-staff-1";
const COMMERCE_STAFF_EMAIL = "commercestaff@example.com";

const OTHER_MINISTRY_STAFF_UID = "biz-health-staff-1";
const OTHER_MINISTRY_STAFF_EMAIL = "healthstaffbiz@example.com";

const REGISTRY_OFFICER_UID = "biz-registry-officer-1";
const REGISTRY_OFFICER_EMAIL = "registryofficer@example.com";

const SUPER_ADMIN_UID = "biz-super-admin-1";
const SUPER_ADMIN_EMAIL = "superadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-business",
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
    await setDoc(doc(db, "congoleseProfiles", CANDIDATE_UID), {
      userId: CANDIDATE_UID, email: CANDIDATE_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", OWNER_UID), {
      userId: OWNER_UID, email: OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", COMMERCE_STAFF_UID), {
      userId: COMMERCE_STAFF_UID, email: COMMERCE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "commerce", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_MINISTRY_STAFF_UID), {
      userId: OTHER_MINISTRY_STAFF_UID, email: OTHER_MINISTRY_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", REGISTRY_OFFICER_UID), {
      userId: REGISTRY_OFFICER_UID, email: REGISTRY_OFFICER_EMAIL, role: "citizen", status: "verified",
      registryRole: "business_registry_officer",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID, email: SUPER_ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function candidateDb() { return testEnv.authenticatedContext(CANDIDATE_UID, { email: CANDIDATE_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function commerceStaffDb() { return testEnv.authenticatedContext(COMMERCE_STAFF_UID, { email: COMMERCE_STAFF_EMAIL }).firestore(); }
function otherMinistryStaffDb() { return testEnv.authenticatedContext(OTHER_MINISTRY_STAFF_UID, { email: OTHER_MINISTRY_STAFF_EMAIL }).firestore(); }
function registryOfficerDb() { return testEnv.authenticatedContext(REGISTRY_OFFICER_UID, { email: REGISTRY_OFFICER_EMAIL }).firestore(); }
function superAdminDb() { return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

// ---------- candidateProfiles ----------

describe("candidateProfiles — strictly self + admin, never automatically shared", () => {
  function profilePayload(overrides = {}) {
    return {
      headline: "Full-Stack Developer", summary: "5 years experience", skills: "React, Firebase",
      experience: "", education: "", languages: "French, English", certifications: "",
      portfolioUrl: "", githubUrl: "", linkedinUrl: "", resumeUrl: "",
      updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a candidate can create and read their own career profile", async () => {
    await assertSucceeds(setDoc(doc(candidateDb(), "candidateProfiles", CANDIDATE_UID), profilePayload()));
    await assertSucceeds(getDoc(doc(candidateDb(), "candidateProfiles", CANDIDATE_UID)));
  });

  it("a stranger cannot read or write another candidate's profile", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "candidateProfiles", CANDIDATE_UID), profilePayload());
    });
    await assertFails(getDoc(doc(strangerDb(), "candidateProfiles", CANDIDATE_UID)));
    await assertFails(setDoc(doc(strangerDb(), "candidateProfiles", CANDIDATE_UID), profilePayload({ headline: "Hacked" })));
  });

  it("an admin can read any candidate's profile (support access)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "candidateProfiles", CANDIDATE_UID), profilePayload());
    });
    await assertSucceeds(getDoc(doc(superAdminDb(), "candidateProfiles", CANDIDATE_UID)));
  });

  it("a signed-out user cannot create a candidate profile", async () => {
    await assertFails(setDoc(doc(anonDb(), "candidateProfiles", "anon-uid"), profilePayload()));
  });

  it("a candidate can delete their own profile; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "candidateProfiles", CANDIDATE_UID), profilePayload());
    });
    await assertFails(deleteDoc(doc(strangerDb(), "candidateProfiles", CANDIDATE_UID)));
    await assertSucceeds(deleteDoc(doc(candidateDb(), "candidateProfiles", CANDIDATE_UID)));
  });
});

// ---------- businessRegistry read widened for Ministry of Commerce ----------

describe("businessRegistry — read widened for Ministry of Commerce, writes untouched", () => {
  const REGISTRATION_NUMBER = "BRN-2026-000001";

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessRegistry", REGISTRATION_NUMBER), {
        registrationNumber: REGISTRATION_NUMBER, directoryListingId: "listing-1", ownerUserId: OWNER_UID,
        businessName: "Test Business", status: "active", statusReason: "", licenses: [],
        createdAt: serverTimestamp(), createdBy: REGISTRY_OFFICER_UID, updatedAt: serverTimestamp(),
      });
    });
  });

  it("Ministry of Commerce staff can read a business registration", async () => {
    await assertSucceeds(getDoc(doc(commerceStaffDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("a different ministry's staff cannot read a business registration", async () => {
    await assertFails(getDoc(doc(otherMinistryStaffDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("the business registry officer (National Registry Platform's own role) can still read it", async () => {
    await assertSucceeds(getDoc(doc(registryOfficerDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("the owner can still read their own registration; a stranger cannot", async () => {
    await assertSucceeds(getDoc(doc(ownerDb(), "businessRegistry", REGISTRATION_NUMBER)));
    await assertFails(getDoc(doc(strangerDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("Ministry of Commerce staff CANNOT update or suspend a registration — read-only widening only", async () => {
    await assertFails(
      updateDoc(doc(commerceStaffDb(), "businessRegistry", REGISTRATION_NUMBER), {
        status: "suspended", statusReason: "unauthorized attempt", updatedAt: serverTimestamp(),
      })
    );
  });
});
