import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Marketplace (Business/Economy Platform
 * V6.0 Phase 8): marketplaceListings (owner-drafts/admin-approves, same
 * shape as businesses/startups/investmentOpportunities) and
 * marketplaceInquiries (deterministic-ID buyer inquiries, mirrors
 * investmentInterests exactly). Listings/inquiries only — no payment
 * processing.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "market-owner-1";
const OWNER_EMAIL = "marketowner@example.com";

const BUYER_UID = "market-buyer-1";
const BUYER_EMAIL = "buyer@example.com";

const STRANGER_UID = "market-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const ADMIN_UID = "market-admin-1";
const ADMIN_EMAIL = "admin@example.com";

const AG_STAFF_UID = "market-ag-staff-1";
const AG_STAFF_EMAIL = "marketagstaff@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-marketplace",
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
    await setDoc(doc(db, "congoleseProfiles", BUYER_UID), {
      userId: BUYER_UID, email: BUYER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_STAFF_UID), {
      userId: AG_STAFF_UID, email: AG_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function buyerDb() { return testEnv.authenticatedContext(BUYER_UID, { email: BUYER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function agStaffDb() { return testEnv.authenticatedContext(AG_STAFF_UID, { email: AG_STAFF_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function listingPayload(overrides = {}) {
  return {
    ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL, title: "Fresh cassava flour, bulk supply",
    description: "50kg bags of locally milled cassava flour.", category: "agriculture",
    province: "Kongo Central", price: "$20", unit: "per bag", quantity: "200 bags",
    contactPreference: "phone", status: "draft", adminMessage: "", featured: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedListing(overrides = {}) {
  let listingId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "marketplaceListings"), listingPayload(overrides));
    listingId = ref.id;
  });
  return listingId;
}

describe("marketplaceListings — owner drafts, admin approves, listings only", () => {
  it("an owner can create a draft and read it; a stranger cannot read a draft", async () => {
    let listingId;
    await assertSucceeds(
      addDoc(collection(ownerDb(), "marketplaceListings"), listingPayload()).then((ref) => { listingId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "marketplaceListings", listingId)));
    await assertFails(getDoc(doc(strangerDb(), "marketplaceListings", listingId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("a signed-out user cannot create a listing", async () => {
    await assertFails(addDoc(collection(anonDb(), "marketplaceListings"), listingPayload({ ownerUserId: "anon" })));
  });

  it("an invalid category is rejected", async () => {
    await assertFails(addDoc(collection(ownerDb(), "marketplaceListings"), listingPayload({ category: "weapons" })));
  });

  it("only an approved listing is publicly readable", async () => {
    const listingId = await seedListing({ status: "pending_approval" });
    await assertFails(getDoc(doc(anonDb(), "marketplaceListings", listingId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "marketplaceListings", listingId), { status: "approved" });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "marketplaceListings", listingId)));
  });

  it("the owner cannot self-approve their own pending listing", async () => {
    const listingId = await seedListing({ status: "pending_approval" });
    await assertFails(updateDoc(doc(ownerDb(), "marketplaceListings", listingId), { status: "approved", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "marketplaceListings", listingId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });

  it("only the owner (or admin) can delete a draft; a stranger cannot", async () => {
    const listingId = await seedListing();
    await assertFails(deleteDoc(doc(strangerDb(), "marketplaceListings", listingId)));
    await assertSucceeds(deleteDoc(doc(ownerDb(), "marketplaceListings", listingId)));
  });
});

describe("marketplaceInquiries — deterministic ID, owner-triaged, no self-inquiry", () => {
  it("a buyer can inquire about an approved listing; the ID must match listingId_uid", async () => {
    const listingId = await seedListing({ status: "approved" });
    await assertSucceeds(
      setDoc(doc(buyerDb(), "marketplaceInquiries", `${listingId}_${BUYER_UID}`), {
        listingId, listingOwnerId: OWNER_UID, buyerUserId: BUYER_UID, buyerEmail: BUYER_EMAIL,
        message: "Is this still available?", status: "new",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(buyerDb(), "marketplaceInquiries", "wrong-id"), {
        listingId, listingOwnerId: OWNER_UID, buyerUserId: BUYER_UID, buyerEmail: BUYER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a seller cannot inquire about their own listing", async () => {
    const listingId = await seedListing({ status: "approved" });
    await assertFails(
      setDoc(doc(ownerDb(), "marketplaceInquiries", `${listingId}_${OWNER_UID}`), {
        listingId, listingOwnerId: OWNER_UID, buyerUserId: OWNER_UID, buyerEmail: OWNER_EMAIL,
        message: "Self inquiry.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an inquiry cannot be sent for a listing that isn't approved yet", async () => {
    const listingId = await seedListing({ status: "pending_approval" });
    await assertFails(
      setDoc(doc(buyerDb(), "marketplaceInquiries", `${listingId}_${BUYER_UID}`), {
        listingId, listingOwnerId: OWNER_UID, buyerUserId: BUYER_UID, buyerEmail: BUYER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("only the listing owner (or admin) can read/triage an inquiry; the buyer can read their own, a stranger cannot", async () => {
    const listingId = await seedListing({ status: "approved" });
    const inquiryId = `${listingId}_${BUYER_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "marketplaceInquiries", inquiryId), {
        listingId, listingOwnerId: OWNER_UID, buyerUserId: BUYER_UID, buyerEmail: BUYER_EMAIL,
        message: "Interested.", status: "new", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });

    await assertSucceeds(getDoc(doc(ownerDb(), "marketplaceInquiries", inquiryId)));
    await assertSucceeds(getDoc(doc(buyerDb(), "marketplaceInquiries", inquiryId)));
    await assertFails(getDoc(doc(strangerDb(), "marketplaceInquiries", inquiryId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await assertFails(updateDoc(doc(buyerDb(), "marketplaceInquiries", inquiryId), { status: "responded", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(ownerDb(), "marketplaceInquiries", inquiryId), { status: "responded", updatedAt: serverTimestamp() }));
  });
});

describe("marketplaceListings — V8.0 agriculture extension (availabilityStatus, ministry oversight)", () => {
  it("an invalid agricultureCategory is rejected on create", async () => {
    await assertFails(
      addDoc(collection(ownerDb(), "marketplaceListings"), listingPayload({
        agricultureCategory: "not_a_real_type",
      }))
    );
  });

  it("owner can self-service availabilityStatus once approved; cannot self-suspend", async () => {
    const listingId = await seedListing({ status: "approved", agricultureCategory: "produce", availabilityStatus: "available" });
    await assertSucceeds(updateDoc(doc(ownerDb(), "marketplaceListings", listingId), { availabilityStatus: "sold", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "marketplaceListings", listingId), { availabilityStatus: "suspended", updatedAt: serverTimestamp() }));
  });

  it("owner cannot touch other fields via the availabilityStatus-only branch", async () => {
    const listingId = await seedListing({ status: "approved", agricultureCategory: "produce", availabilityStatus: "available" });
    await assertFails(
      updateDoc(doc(ownerDb(), "marketplaceListings", listingId), {
        availabilityStatus: "sold", price: "$999", updatedAt: serverTimestamp(),
      })
    );
  });

  it("Agriculture ministry staff can read a listing pending approval (oversight)", async () => {
    const listingId = await seedListing({ status: "pending_approval" });
    await assertSucceeds(getDoc(doc(agStaffDb(), "marketplaceListings", listingId)));
    await assertFails(getDoc(doc(strangerDb(), "marketplaceListings", listingId)));
  });

  it("Agriculture ministry staff can approve a pending agriculture listing", async () => {
    const listingId = await seedListing({ status: "pending_approval" });
    await assertSucceeds(
      updateDoc(doc(agStaffDb(), "marketplaceListings", listingId), { status: "approved", updatedAt: serverTimestamp() })
    );
  });
});
