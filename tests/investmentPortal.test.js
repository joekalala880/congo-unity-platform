import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Investment Portal (Business/Economy
 * Platform V6.0 Phase 6): investmentOpportunities (owner-drafts/
 * admin-approves, same shape as businesses/startups) and
 * investmentInterests (deterministic-ID investor requests, same dedupe
 * pattern as jobApplications).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "invest-owner-1";
const OWNER_EMAIL = "investowner@example.com";

const INVESTOR_UID = "invest-investor-1";
const INVESTOR_EMAIL = "investor@example.com";

const STRANGER_UID = "invest-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const ADMIN_UID = "invest-admin-1";
const ADMIN_EMAIL = "admin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-investment",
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
    await setDoc(doc(db, "congoleseProfiles", INVESTOR_UID), {
      userId: INVESTOR_UID, email: INVESTOR_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function investorDb() { return testEnv.authenticatedContext(INVESTOR_UID, { email: INVESTOR_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function opportunityPayload(overrides = {}) {
  return {
    ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL, title: "Seed round for an agritech startup",
    description: "Raising a seed round to expand cold storage capacity.", industry: "Agritech",
    province: "Kinshasa", fundingType: "equity", amountSought: "$50,000", useOfFunds: "Equipment",
    contactPreference: "email", status: "draft", adminMessage: "", featured: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedOpportunity(overrides = {}) {
  let opportunityId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "investmentOpportunities"), opportunityPayload(overrides));
    opportunityId = ref.id;
  });
  return opportunityId;
}

describe("investmentOpportunities — owner drafts, admin approves, discovery only", () => {
  it("an owner can create a draft and read it; a stranger cannot read a draft", async () => {
    let opportunityId;
    await assertSucceeds(
      addDoc(collection(ownerDb(), "investmentOpportunities"), opportunityPayload()).then((ref) => { opportunityId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "investmentOpportunities", opportunityId)));
    await assertFails(getDoc(doc(strangerDb(), "investmentOpportunities", opportunityId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("a signed-out user cannot create an opportunity", async () => {
    await assertFails(addDoc(collection(anonDb(), "investmentOpportunities"), opportunityPayload({ ownerUserId: "anon" })));
  });

  it("an invalid fundingType is rejected", async () => {
    await assertFails(addDoc(collection(ownerDb(), "investmentOpportunities"), opportunityPayload({ fundingType: "crypto_pump" })));
  });

  it("only an approved opportunity is publicly readable", async () => {
    const opportunityId = await seedOpportunity({ status: "pending_approval" });
    await assertFails(getDoc(doc(anonDb(), "investmentOpportunities", opportunityId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "investmentOpportunities", opportunityId), { status: "approved" });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "investmentOpportunities", opportunityId)));
  });

  it("the owner cannot self-approve their own pending opportunity", async () => {
    const opportunityId = await seedOpportunity({ status: "pending_approval" });
    await assertFails(updateDoc(doc(ownerDb(), "investmentOpportunities", opportunityId), { status: "approved", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "investmentOpportunities", opportunityId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });

  it("only the owner (or admin) can delete a draft; a stranger cannot", async () => {
    const opportunityId = await seedOpportunity();
    await assertFails(deleteDoc(doc(strangerDb(), "investmentOpportunities", opportunityId)));
    await assertSucceeds(deleteDoc(doc(ownerDb(), "investmentOpportunities", opportunityId)));
  });
});

describe("investmentInterests — deterministic ID, owner-triaged, discovery only", () => {
  it("an investor can express interest in an approved opportunity; the ID must match opportunityId_uid", async () => {
    const opportunityId = await seedOpportunity({ status: "approved" });
    await assertSucceeds(
      setDoc(doc(investorDb(), "investmentInterests", `${opportunityId}_${INVESTOR_UID}`), {
        opportunityId, opportunityOwnerId: OWNER_UID, investorUserId: INVESTOR_UID, investorEmail: INVESTOR_EMAIL,
        message: "Interested in learning more about your traction.", status: "new",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(investorDb(), "investmentInterests", `wrong-id`), {
        opportunityId, opportunityOwnerId: OWNER_UID, investorUserId: INVESTOR_UID, investorEmail: INVESTOR_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an investor cannot express interest in their own opportunity", async () => {
    const opportunityId = await seedOpportunity({ status: "approved" });
    await assertFails(
      setDoc(doc(ownerDb(), "investmentInterests", `${opportunityId}_${OWNER_UID}`), {
        opportunityId, opportunityOwnerId: OWNER_UID, investorUserId: OWNER_UID, investorEmail: OWNER_EMAIL,
        message: "Self interest.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an investor cannot express interest in an opportunity that isn't approved yet", async () => {
    const opportunityId = await seedOpportunity({ status: "pending_approval" });
    await assertFails(
      setDoc(doc(investorDb(), "investmentInterests", `${opportunityId}_${INVESTOR_UID}`), {
        opportunityId, opportunityOwnerId: OWNER_UID, investorUserId: INVESTOR_UID, investorEmail: INVESTOR_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("only the opportunity owner (or admin) can read/triage an interest; the investor can read their own, a stranger cannot", async () => {
    const opportunityId = await seedOpportunity({ status: "approved" });
    const interestId = `${opportunityId}_${INVESTOR_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "investmentInterests", interestId), {
        opportunityId, opportunityOwnerId: OWNER_UID, investorUserId: INVESTOR_UID, investorEmail: INVESTOR_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });

    await assertSucceeds(getDoc(doc(ownerDb(), "investmentInterests", interestId)));
    await assertSucceeds(getDoc(doc(investorDb(), "investmentInterests", interestId)));
    await assertFails(getDoc(doc(strangerDb(), "investmentInterests", interestId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await assertFails(updateDoc(doc(investorDb(), "investmentInterests", interestId), { status: "contacted", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(ownerDb(), "investmentInterests", interestId), { status: "contacted", updatedAt: serverTimestamp() }));
  });
});
