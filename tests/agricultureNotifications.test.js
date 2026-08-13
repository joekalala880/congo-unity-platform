import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, serverTimestamp, setDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the two new self-service notification types
 * added alongside V8.0 Phase 19 (Notifications reuse): 'Cooperative
 * Membership Update' (a cooperative admin — a plain citizen, not
 * necessarily ministry staff — notifying a member about accept/decline/
 * removal) and 'New Marketplace Inquiry' (a buyer notifying a seller they
 * sent an inquiry). Both mirror the existing 'New Applicant Received'
 * pattern in notificationsV6.test.js: any signed-in user may use the type,
 * but only self-attributed via fromUserId == request.auth.uid.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const COOP_ADMIN_UID = "agnotif-coop-admin-1";
const COOP_ADMIN_EMAIL = "coopadmin@example.com";

const MEMBER_UID = "agnotif-member-1";
const MEMBER_EMAIL = "member@example.com";

const BUYER_UID = "agnotif-buyer-1";
const BUYER_EMAIL = "buyer@example.com";

const SELLER_UID = "agnotif-seller-1";
const SELLER_EMAIL = "seller@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-agriculture-notifications",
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
    await setDoc(doc(db, "congoleseProfiles", COOP_ADMIN_UID), {
      userId: COOP_ADMIN_UID, email: COOP_ADMIN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", MEMBER_UID), {
      userId: MEMBER_UID, email: MEMBER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", BUYER_UID), {
      userId: BUYER_UID, email: BUYER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", SELLER_UID), {
      userId: SELLER_UID, email: SELLER_EMAIL, role: "citizen", status: "verified",
    });
  });
});

function coopAdminDb() { return testEnv.authenticatedContext(COOP_ADMIN_UID, { email: COOP_ADMIN_EMAIL }).firestore(); }
function buyerDb() { return testEnv.authenticatedContext(BUYER_UID, { email: BUYER_EMAIL }).firestore(); }

describe("notifications — Cooperative Membership Update (self-service, notify-someone-else type)", () => {
  it("a cooperative admin (plain citizen) can notify a member about their status", async () => {
    await assertSucceeds(
      addDoc(collection(coopAdminDb(), "notifications"), {
        to: MEMBER_EMAIL, from: "Congo Unity Cooperative", fromUserId: COOP_ADMIN_UID,
        type: "Cooperative Membership Update", message: "Your request was accepted.", relatedRoute: "/agriculture/cooperatives/mine",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });

  it("a cooperative admin cannot spoof fromUserId when sending a Cooperative Membership Update", async () => {
    await assertFails(
      addDoc(collection(coopAdminDb(), "notifications"), {
        to: MEMBER_EMAIL, from: "Congo Unity Cooperative", fromUserId: MEMBER_UID,
        type: "Cooperative Membership Update", message: "Spoofed sender.", relatedRoute: "/agriculture/cooperatives/mine",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });
});

describe("notifications — New Marketplace Inquiry (self-service, notify-someone-else type)", () => {
  it("a buyer can notify a seller that they sent an inquiry", async () => {
    await assertSucceeds(
      addDoc(collection(buyerDb(), "notifications"), {
        to: SELLER_EMAIL, from: "Congo Unity Marketplace", fromUserId: BUYER_UID,
        type: "New Marketplace Inquiry", message: "You have a new inquiry.", relatedRoute: "/my-marketplace-listings",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });

  it("a buyer cannot spoof fromUserId when sending a New Marketplace Inquiry", async () => {
    await assertFails(
      addDoc(collection(buyerDb(), "notifications"), {
        to: SELLER_EMAIL, from: "Congo Unity Marketplace", fromUserId: SELLER_UID,
        type: "New Marketplace Inquiry", message: "Spoofed sender.", relatedRoute: "/my-marketplace-listings",
        read: false, createdAt: serverTimestamp(),
      })
    );
  });
});
