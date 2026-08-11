import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Startup Hub V2 expansion (Version 6.0,
 * Phase 5 rebuild): businessRegistrationNumber/teamSize/foundedYear on
 * startups, the 'suspended' verification status, Commerce-ministry
 * verification (isMinistryStaffOf('commerce')), startupStaff (editor
 * permissions, cross-startup isolation), startupFounderLinks (consent-
 * based founder linking), startupMentorshipRequests, and startupAuditLogs
 * (append-only).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "sh2-owner-1";
const OWNER_EMAIL = "sh2owner@example.com";

const STRANGER_UID = "sh2-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const STAFF_UID = "sh2-staff-1";
const STAFF_EMAIL = "staff@example.com";

const FOUNDER_UID = "sh2-founder-1";
const FOUNDER_EMAIL = "founder@example.com";

const MENTOR_UID = "sh2-mentor-1";
const MENTOR_EMAIL = "mentor@example.com";

const COMMERCE_STAFF_UID = "sh2-commerce-1";
const COMMERCE_STAFF_EMAIL = "commercestaff@example.com";

const HEALTH_STAFF_UID = "sh2-health-1";
const HEALTH_STAFF_EMAIL = "healthstaff@example.com";

const ADMIN_UID = "sh2-admin-1";
const ADMIN_EMAIL = "admin@example.com";

const ACTIVE_REG = "REG-SH2-ACTIVE";
const OTHER_REG = "REG-SH2-OTHER";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-startuphub-v2",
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
      firstName: "Owner", lastName: "Person",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STAFF_UID), {
      userId: STAFF_UID, email: STAFF_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", FOUNDER_UID), {
      userId: FOUNDER_UID, email: FOUNDER_EMAIL, role: "citizen", status: "verified",
      firstName: "Founder", lastName: "Person",
    });
    await setDoc(doc(db, "congoleseProfiles", MENTOR_UID), {
      userId: MENTOR_UID, email: MENTOR_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", COMMERCE_STAFF_UID), {
      userId: COMMERCE_STAFF_UID, email: COMMERCE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "commerce", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });

    await setDoc(doc(db, "businessRegistry", ACTIVE_REG), {
      registrationNumber: ACTIVE_REG, directoryListingId: "biz-1", ownerUserId: OWNER_UID,
      businessName: "Owner's Registered Co", status: "active", licenses: [],
      createdAt: serverTimestamp(), createdBy: COMMERCE_STAFF_UID, updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, "businessRegistry", OTHER_REG), {
      registrationNumber: OTHER_REG, directoryListingId: "biz-2", ownerUserId: STRANGER_UID,
      businessName: "Stranger's Registered Co", status: "active", licenses: [],
      createdAt: serverTimestamp(), createdBy: COMMERCE_STAFF_UID, updatedAt: serverTimestamp(),
    });

    await setDoc(doc(db, "mentors", MENTOR_UID), {
      name: "Mentor Person", expertise: "Fundraising", bio: "", contactMethod: "mentor@example.com",
      status: "active", updatedAt: serverTimestamp(),
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function staffDb() { return testEnv.authenticatedContext(STAFF_UID, { email: STAFF_EMAIL }).firestore(); }
function founderDb() { return testEnv.authenticatedContext(FOUNDER_UID, { email: FOUNDER_EMAIL }).firestore(); }
function mentorDb() { return testEnv.authenticatedContext(MENTOR_UID, { email: MENTOR_EMAIL }).firestore(); }
function commerceStaffDb() { return testEnv.authenticatedContext(COMMERCE_STAFF_UID, { email: COMMERCE_STAFF_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function startupPayload(overrides = {}) {
  return {
    ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL, name: "Test Startup", tagline: "We do things",
    description: "A startup that does things.", industry: "Fintech", province: "Kinshasa", city: "Kinshasa",
    stage: "mvp", founders: [{ name: "Jane Doe", role: "CEO", linkedinUrl: "" }],
    website: "", logoUrl: "", teamSize: 5, foundedYear: 2023, businessRegistrationNumber: "",
    status: "draft", adminMessage: "", featured: false,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedStartup(overrides = {}) {
  let startupId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "startups"), startupPayload(overrides));
    startupId = ref.id;
  });
  return startupId;
}

describe("startups V2 — founder manages own startup, new fields", () => {
  it("the founder/owner can create a startup with teamSize/foundedYear and read it back", async () => {
    let startupId;
    await assertSucceeds(
      addDoc(collection(ownerDb(), "startups"), startupPayload()).then((ref) => { startupId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "startups", startupId)));
  });

  it("linking to a business registration the creator does NOT own is rejected (founder ownership validation)", async () => {
    await assertFails(addDoc(collection(ownerDb(), "startups"), startupPayload({ businessRegistrationNumber: OTHER_REG })));
  });

  it("linking to a business registration the creator DOES own succeeds", async () => {
    await assertSucceeds(addDoc(collection(ownerDb(), "startups"), startupPayload({ businessRegistrationNumber: ACTIVE_REG })));
  });

  it("the owner can edit their own draft's content fields", async () => {
    const startupId = await seedStartup();
    await assertSucceeds(updateDoc(doc(ownerDb(), "startups", startupId), { teamSize: 10, updatedAt: serverTimestamp() }));
  });
});

describe("startups V2 — stranger denied", () => {
  it("a stranger cannot read a draft or pending startup", async () => {
    const draftId = await seedStartup({ status: "draft" });
    const pendingId = await seedStartup({ status: "pending_approval" });
    await assertFails(getDoc(doc(strangerDb(), "startups", draftId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(getDoc(doc(strangerDb(), "startups", pendingId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("a stranger cannot edit someone else's startup", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertFails(updateDoc(doc(strangerDb(), "startups", startupId), { teamSize: 99, updatedAt: serverTimestamp() }));
  });

  it("a stranger cannot self-verify (privilege escalation blocked)", async () => {
    const startupId = await seedStartup({ status: "pending_approval" });
    await assertFails(updateDoc(doc(strangerDb(), "startups", startupId), { status: "approved", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "startups", startupId), { status: "approved", updatedAt: serverTimestamp() }));
  });
});

describe("startupStaff — scope, cross-startup isolation", () => {
  it("the owner can add an active staff member, who can then edit the startup's content", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertSucceeds(
      setDoc(doc(ownerDb(), "startupStaff", `${startupId}_${STAFF_UID}`), {
        startupId, ownerUserId: OWNER_UID, staffUserId: STAFF_UID, staffName: "Staff Person",
        role: "editor", status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(updateDoc(doc(staffDb(), "startups", startupId), { teamSize: 8, updatedAt: serverTimestamp() }));
  });

  it("staff cannot verify/change the startup's status — only Commerce/admin can", async () => {
    const startupId = await seedStartup({ status: "pending_approval" });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "startupStaff", `${startupId}_${STAFF_UID}`), {
        startupId, ownerUserId: OWNER_UID, staffUserId: STAFF_UID, staffName: "Staff Person",
        role: "editor", status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(staffDb(), "startups", startupId), { status: "approved", updatedAt: serverTimestamp() }));
  });

  it("an inactive staff member cannot edit the startup", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "startupStaff", `${startupId}_${STAFF_UID}`), {
        startupId, ownerUserId: OWNER_UID, staffUserId: STAFF_UID, staffName: "Staff Person",
        role: "editor", status: "inactive", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(staffDb(), "startups", startupId), { teamSize: 3, updatedAt: serverTimestamp() }));
  });

  it("cross-startup isolation — staff of startup A cannot edit startup B", async () => {
    const startupA = await seedStartup({ status: "approved", name: "Startup A" });
    const startupB = await seedStartup({ status: "approved", name: "Startup B" });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "startupStaff", `${startupA}_${STAFF_UID}`), {
        startupId: startupA, ownerUserId: OWNER_UID, staffUserId: STAFF_UID, staffName: "Staff Person",
        role: "editor", status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(updateDoc(doc(staffDb(), "startups", startupA), { teamSize: 4, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(staffDb(), "startups", startupB), { teamSize: 4, updatedAt: serverTimestamp() }));
  });

  it("only the owner (never the staff member) can add/remove staff", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertFails(
      setDoc(doc(staffDb(), "startupStaff", `${startupId}_${STAFF_UID}`), {
        startupId, ownerUserId: OWNER_UID, staffUserId: STAFF_UID, staffName: "Self-added",
        role: "editor", status: "active", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("startups V2 — Commerce ministry verification, cross-ministry denial", () => {
  it("Commerce staff can verify a pending startup", async () => {
    const startupId = await seedStartup({ status: "pending_approval" });
    await assertSucceeds(updateDoc(doc(commerceStaffDb(), "startups", startupId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });

  it("Commerce staff can suspend a verified startup and reinstate it", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertSucceeds(updateDoc(doc(commerceStaffDb(), "startups", startupId), { status: "suspended", adminMessage: "Fraud investigation", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(commerceStaffDb(), "startups", startupId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });

  it("health ministry staff CANNOT verify a startup or read a pending one (other ministry denied)", async () => {
    const startupId = await seedStartup({ status: "pending_approval" });
    await assertFails(getDoc(doc(healthStaffDb(), "startups", startupId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(updateDoc(doc(healthStaffDb(), "startups", startupId), { status: "approved", updatedAt: serverTimestamp() }));
  });

  it("admin can also verify (admin trumps everything)", async () => {
    const startupId = await seedStartup({ status: "pending_approval" });
    await assertSucceeds(updateDoc(doc(adminDb(), "startups", startupId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });
});

describe("startups V2 — public visibility", () => {
  it("an approved startup is publicly visible", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertSucceeds(getDoc(doc(anonDb(), "startups", startupId)));
  });

  it("a pending/draft/suspended startup is hidden from the public", async () => {
    const pendingId = await seedStartup({ status: "pending_approval" });
    const draftId = await seedStartup({ status: "draft" });
    const suspendedId = await seedStartup({ status: "suspended" });
    await assertFails(getDoc(doc(anonDb(), "startups", pendingId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(getDoc(doc(anonDb(), "startups", draftId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(getDoc(doc(anonDb(), "startups", suspendedId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });
});

describe("startupFounderLinks — consent-based, no private data leakage", () => {
  it("the owner can invite a founder, and only that founder can accept", async () => {
    const startupId = await seedStartup();
    const linkId = `${startupId}_${FOUNDER_UID}`;
    await assertSucceeds(
      setDoc(doc(ownerDb(), "startupFounderLinks", linkId), {
        startupId, founderUserId: FOUNDER_UID, invitedBy: OWNER_UID, status: "pending",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    // The owner cannot self-accept on the founder's behalf.
    await assertFails(updateDoc(doc(ownerDb(), "startupFounderLinks", linkId), { status: "accepted", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(founderDb(), "startupFounderLinks", linkId), { status: "accepted", updatedAt: serverTimestamp() }));
  });

  it("only the real owner can invite a founder for a startup (founder ownership validation)", async () => {
    const startupId = await seedStartup();
    await assertFails(
      setDoc(doc(strangerDb(), "startupFounderLinks", `${startupId}_${FOUNDER_UID}`), {
        startupId, founderUserId: FOUNDER_UID, invitedBy: STRANGER_UID, status: "pending",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a stranger cannot read a founder link (no private founder data leakage)", async () => {
    const startupId = await seedStartup();
    const linkId = `${startupId}_${FOUNDER_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "startupFounderLinks", linkId), {
        startupId, founderUserId: FOUNDER_UID, invitedBy: OWNER_UID, status: "pending",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(getDoc(doc(strangerDb(), "startupFounderLinks", linkId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(founderDb(), "startupFounderLinks", linkId)));
    await assertSucceeds(getDoc(doc(ownerDb(), "startupFounderLinks", linkId)));
  });
});

describe("startupMentorshipRequests — owner requests, only mentor responds", () => {
  it("the owner can request mentorship; only the mentor can accept/decline", async () => {
    const startupId = await seedStartup({ status: "approved" });
    const requestId = `${startupId}_${MENTOR_UID}`;
    await assertSucceeds(
      setDoc(doc(ownerDb(), "startupMentorshipRequests", requestId), {
        startupId, startupName: "Test Startup", startupOwnerUserId: OWNER_UID, startupOwnerEmail: OWNER_EMAIL,
        mentorUserId: MENTOR_UID, mentorName: "Mentor Person", message: "Please help us with fundraising.",
        status: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(updateDoc(doc(ownerDb(), "startupMentorshipRequests", requestId), { status: "accepted", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(mentorDb(), "startupMentorshipRequests", requestId), { status: "accepted", updatedAt: serverTimestamp() }));
  });

  it("a stranger cannot request mentorship on behalf of a startup they don't own", async () => {
    const startupId = await seedStartup({ status: "approved" });
    await assertFails(
      setDoc(doc(strangerDb(), "startupMentorshipRequests", `${startupId}_${MENTOR_UID}`), {
        startupId, startupName: "Test Startup", startupOwnerUserId: STRANGER_UID, startupOwnerEmail: STRANGER_EMAIL,
        mentorUserId: MENTOR_UID, mentorName: "Mentor Person", message: "Hi.",
        status: "pending", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("startupAuditLogs — append-only, Commerce/admin only", () => {
  it("Commerce staff and admin can create an audit log entry; a citizen cannot", async () => {
    await assertSucceeds(
      addDoc(collection(commerceStaffDb(), "startupAuditLogs"), {
        action: "startup_verified", targetType: "startup", targetId: "startup-1",
        adminId: COMMERCE_STAFF_UID, adminEmail: COMMERCE_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(ownerDb(), "startupAuditLogs"), {
        action: "startup_verified", targetType: "startup", targetId: "startup-1",
        adminId: OWNER_UID, adminEmail: OWNER_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
  });

  it("audit log entries can never be updated or deleted, even by admin", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startupAuditLogs"), {
        action: "startup_verified", targetType: "startup", targetId: "startup-1",
        adminId: COMMERCE_STAFF_UID, adminEmail: COMMERCE_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });
    await assertFails(updateDoc(doc(adminDb(), "startupAuditLogs", logId), { action: "tampered" }));
    await assertFails(deleteDoc(doc(adminDb(), "startupAuditLogs", logId)));
  });

  it("health ministry staff cannot read startup audit logs (other ministry denied)", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startupAuditLogs"), {
        action: "startup_verified", targetType: "startup", targetId: "startup-1",
        adminId: COMMERCE_STAFF_UID, adminEmail: COMMERCE_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });
    await assertFails(getDoc(doc(healthStaffDb(), "startupAuditLogs", logId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });
});
