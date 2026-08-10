import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Procurement Portal (Business/Economy
 * Platform V6.0 Phase 7): procurementOpportunities (ministry-scoped
 * publish, any ministry — not just Commerce) and procurementInterests
 * (only a verified, active businessRegistry registrant may express
 * interest, checked via get() against the real registry doc).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const COMMERCE_STAFF_UID = "proc-commerce-staff-1";
const COMMERCE_STAFF_EMAIL = "commercestaff@example.com";

const HEALTH_STAFF_UID = "proc-health-staff-1";
const HEALTH_STAFF_EMAIL = "healthstaff@example.com";

const BUSINESS_OWNER_UID = "proc-owner-1";
const BUSINESS_OWNER_EMAIL = "procowner@example.com";

const UNVERIFIED_OWNER_UID = "proc-unverified-1";
const UNVERIFIED_OWNER_EMAIL = "procunverified@example.com";

const STRANGER_UID = "proc-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const ADMIN_UID = "proc-admin-1";
const ADMIN_EMAIL = "admin@example.com";

const ACTIVE_REG = "REG-ACTIVE-1";
const PENDING_REG = "REG-PENDING-1";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-procurement",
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
    await setDoc(doc(db, "congoleseProfiles", COMMERCE_STAFF_UID), {
      userId: COMMERCE_STAFF_UID, email: COMMERCE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "commerce", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", BUSINESS_OWNER_UID), {
      userId: BUSINESS_OWNER_UID, email: BUSINESS_OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", UNVERIFIED_OWNER_UID), {
      userId: UNVERIFIED_OWNER_UID, email: UNVERIFIED_OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });

    await setDoc(doc(db, "ministries", "commerce"), {
      code: "commerce", name: "Ministry of Commerce", description: "Business regulation.",
      serviceTypes: [], createdAt: serverTimestamp(), createdBy: ADMIN_UID, updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, "ministries", "health"), {
      code: "health", name: "Ministry of Health", description: "Health regulation.",
      serviceTypes: [], createdAt: serverTimestamp(), createdBy: ADMIN_UID, updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, "businessRegistry", ACTIVE_REG), {
      registrationNumber: ACTIVE_REG, directoryListingId: "biz-1", ownerUserId: BUSINESS_OWNER_UID,
      businessName: "Verified Traders SARL", status: "active", licenses: [],
      createdAt: serverTimestamp(), createdBy: COMMERCE_STAFF_UID, updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, "businessRegistry", PENDING_REG), {
      registrationNumber: PENDING_REG, directoryListingId: "biz-2", ownerUserId: UNVERIFIED_OWNER_UID,
      businessName: "Pending Co", status: "pending", licenses: [],
      createdAt: serverTimestamp(), createdBy: COMMERCE_STAFF_UID, updatedAt: serverTimestamp(),
    });
  });
});

function commerceStaffDb() { return testEnv.authenticatedContext(COMMERCE_STAFF_UID, { email: COMMERCE_STAFF_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function ownerDb() { return testEnv.authenticatedContext(BUSINESS_OWNER_UID, { email: BUSINESS_OWNER_EMAIL }).firestore(); }
function unverifiedOwnerDb() { return testEnv.authenticatedContext(UNVERIFIED_OWNER_UID, { email: UNVERIFIED_OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function opportunityPayload(overrides = {}) {
  return {
    ministryCode: "commerce", title: "Office supplies tender", description: "Annual office supplies contract.",
    category: "goods", province: "Kinshasa", budget: "$5,000", deadline: "2026-12-01", requirements: "Must be locally registered.",
    status: "draft", createdBy: COMMERCE_STAFF_UID, createdByName: "Commerce Staff",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedOpportunity(overrides = {}) {
  let opportunityId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "procurementOpportunities"), opportunityPayload(overrides));
    opportunityId = ref.id;
  });
  return opportunityId;
}

describe("procurementOpportunities — ministry-scoped publish, cross-ministry denial", () => {
  it("commerce staff can publish an opportunity for commerce; health staff cannot publish for commerce", async () => {
    await assertSucceeds(addDoc(collection(commerceStaffDb(), "procurementOpportunities"), opportunityPayload({ status: "published" })));
    await assertFails(addDoc(collection(healthStaffDb(), "procurementOpportunities"), opportunityPayload({ status: "published", createdBy: HEALTH_STAFF_UID })));
  });

  it("a business/stranger cannot create a procurement opportunity", async () => {
    await assertFails(addDoc(collection(ownerDb(), "procurementOpportunities"), opportunityPayload({ createdBy: BUSINESS_OWNER_UID })));
    await assertFails(addDoc(collection(anonDb(), "procurementOpportunities"), opportunityPayload({ createdBy: "anon" })));
  });

  it("only a published opportunity is publicly readable; a draft is only visible to its own ministry's staff/admin", async () => {
    const opportunityId = await seedOpportunity({ status: "draft" });
    await assertFails(getDoc(doc(anonDb(), "procurementOpportunities", opportunityId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(getDoc(doc(healthStaffDb(), "procurementOpportunities", opportunityId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(commerceStaffDb(), "procurementOpportunities", opportunityId)));
    await assertSucceeds(getDoc(doc(adminDb(), "procurementOpportunities", opportunityId)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "procurementOpportunities", opportunityId), { status: "published" });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "procurementOpportunities", opportunityId)));
  });

  it("health staff cannot publish/close a commerce-owned opportunity", async () => {
    const opportunityId = await seedOpportunity({ status: "draft" });
    await assertFails(updateDoc(doc(healthStaffDb(), "procurementOpportunities", opportunityId), { status: "published", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(commerceStaffDb(), "procurementOpportunities", opportunityId), { status: "published", updatedAt: serverTimestamp() }));
  });
});

describe("procurementInterests — only a verified active business registrant may express interest", () => {
  it("a verified active business can express interest in a published opportunity", async () => {
    const opportunityId = await seedOpportunity({ status: "published" });
    await assertSucceeds(
      setDoc(doc(ownerDb(), "procurementInterests", `${opportunityId}_${ACTIVE_REG}`), {
        opportunityId, ministryCode: "commerce", registrationNumber: ACTIVE_REG, businessName: "Verified Traders SARL",
        businessOwnerUserId: BUSINESS_OWNER_UID, businessOwnerEmail: BUSINESS_OWNER_EMAIL,
        message: "We'd like to bid on this tender.", status: "new",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a business with only a pending (not active) registration cannot express interest", async () => {
    const opportunityId = await seedOpportunity({ status: "published" });
    await assertFails(
      setDoc(doc(unverifiedOwnerDb(), "procurementInterests", `${opportunityId}_${PENDING_REG}`), {
        opportunityId, ministryCode: "commerce", registrationNumber: PENDING_REG, businessName: "Pending Co",
        businessOwnerUserId: UNVERIFIED_OWNER_UID, businessOwnerEmail: UNVERIFIED_OWNER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a stranger cannot express interest using someone else's registration number", async () => {
    const opportunityId = await seedOpportunity({ status: "published" });
    await assertFails(
      setDoc(doc(strangerDb(), "procurementInterests", `${opportunityId}_${ACTIVE_REG}`), {
        opportunityId, ministryCode: "commerce", registrationNumber: ACTIVE_REG, businessName: "Verified Traders SARL",
        businessOwnerUserId: STRANGER_UID, businessOwnerEmail: STRANGER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("interest cannot be expressed in an opportunity that isn't published yet", async () => {
    const opportunityId = await seedOpportunity({ status: "draft" });
    await assertFails(
      setDoc(doc(ownerDb(), "procurementInterests", `${opportunityId}_${ACTIVE_REG}`), {
        opportunityId, ministryCode: "commerce", registrationNumber: ACTIVE_REG, businessName: "Verified Traders SARL",
        businessOwnerUserId: BUSINESS_OWNER_UID, businessOwnerEmail: BUSINESS_OWNER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("only staff of the publishing ministry (or admin) can triage an interest; health staff cannot, the business cannot self-triage", async () => {
    const opportunityId = await seedOpportunity({ status: "published" });
    const interestId = `${opportunityId}_${ACTIVE_REG}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "procurementInterests", interestId), {
        opportunityId, ministryCode: "commerce", registrationNumber: ACTIVE_REG, businessName: "Verified Traders SARL",
        businessOwnerUserId: BUSINESS_OWNER_UID, businessOwnerEmail: BUSINESS_OWNER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });

    await assertFails(updateDoc(doc(healthStaffDb(), "procurementInterests", interestId), { status: "reviewed", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "procurementInterests", interestId), { status: "reviewed", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(commerceStaffDb(), "procurementInterests", interestId), { status: "reviewed", updatedAt: serverTimestamp() }));

    await assertSucceeds(getDoc(doc(ownerDb(), "procurementInterests", interestId)));
    await assertFails(getDoc(doc(strangerDb(), "procurementInterests", interestId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });
});
