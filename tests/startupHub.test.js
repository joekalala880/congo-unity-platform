import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Startup Hub (Business/Economy Platform
 * V6.0 Phase 5): startups (owner-drafts/admin-approves, same shape as the
 * `businesses` collection), startupPrograms/startupOpportunities
 * (admin-managed reference data), and mentors (self-registered directory).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "startup-owner-1";
const OWNER_EMAIL = "startupowner@example.com";

const STRANGER_UID = "startup-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const MENTOR_UID = "startup-mentor-1";
const MENTOR_EMAIL = "mentor@example.com";

const ADMIN_UID = "startup-admin-1";
const ADMIN_EMAIL = "admin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-startup",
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
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", MENTOR_UID), {
      userId: MENTOR_UID, email: MENTOR_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function mentorDb() { return testEnv.authenticatedContext(MENTOR_UID, { email: MENTOR_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

describe("startups — owner drafts, admin approves, same shape as Business Directory", () => {
  function startupPayload(overrides = {}) {
    return {
      ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL, name: "Test Startup", tagline: "We do things",
      description: "A startup that does things.", industry: "Fintech", province: "Kinshasa", city: "Kinshasa",
      stage: "mvp", founders: [{ name: "Jane Doe", role: "CEO", linkedinUrl: "" }],
      website: "", logoUrl: "", teamSize: 0, foundedYear: 0, businessRegistrationNumber: "",
      status: "draft", adminMessage: "", featured: false,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("an owner can create a draft startup and read it; a stranger cannot read a draft", async () => {
    let startupId;
    await assertSucceeds(
      addDoc(collection(ownerDb(), "startups"), startupPayload()).then((ref) => { startupId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "startups", startupId)));
    await assertFails(getDoc(doc(strangerDb(), "startups", startupId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("more than 10 founders is rejected", async () => {
    const founders = Array.from({ length: 11 }, (_, i) => ({ name: `Founder ${i}`, role: "", linkedinUrl: "" }));
    await assertFails(addDoc(collection(ownerDb(), "startups"), startupPayload({ founders })));
  });

  it("a signed-out user cannot create a startup", async () => {
    await assertFails(addDoc(collection(anonDb(), "startups"), startupPayload({ ownerUserId: "anon" })));
  });

  it("only an approved startup is publicly readable", async () => {
    let startupId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startups"), startupPayload({ status: "pending_approval" }));
      startupId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "startups", startupId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "startups", startupId), { status: "approved" });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "startups", startupId)));
  });

  it("the owner cannot self-approve their own pending startup", async () => {
    let startupId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startups"), startupPayload({ status: "pending_approval" }));
      startupId = ref.id;
    });
    await assertFails(updateDoc(doc(ownerDb(), "startups", startupId), { status: "approved", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "startups", startupId), { status: "approved", adminMessage: "", updatedAt: serverTimestamp() }));
  });

  it("only the owner (or admin) can delete a draft; a stranger cannot", async () => {
    let startupId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startups"), startupPayload());
      startupId = ref.id;
    });
    await assertFails(deleteDoc(doc(strangerDb(), "startups", startupId)));
    await assertSucceeds(deleteDoc(doc(ownerDb(), "startups", startupId)));
  });
});

describe("startupPrograms & startupOpportunities — admin-managed, public if active", () => {
  it("only an admin can create a program or opportunity", async () => {
    await assertFails(addDoc(collection(strangerDb(), "startupPrograms"), {
      programType: "incubator", name: "Fake Incubator", description: "", organization: "", province: "",
      website: "", applicationUrl: "", status: "active", createdBy: STRANGER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertSucceeds(addDoc(collection(adminDb(), "startupPrograms"), {
      programType: "incubator", name: "Real Incubator", description: "", organization: "", province: "",
      website: "", applicationUrl: "", status: "active", createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
    await assertFails(addDoc(collection(strangerDb(), "startupOpportunities"), {
      opportunityType: "grant", name: "Fake Grant", description: "", organization: "", province: "",
      deadline: "", applicationUrl: "", status: "active", createdBy: STRANGER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("an inactive program is not publicly readable", async () => {
    let programId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "startupPrograms"), {
        programType: "accelerator", name: "Test Accelerator", description: "", organization: "", province: "",
        website: "", applicationUrl: "", status: "inactive", createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      programId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "startupPrograms", programId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(adminDb(), "startupPrograms", programId)));
  });
});

describe("mentors — self-registered directory, admin can deactivate", () => {
  function mentorPayload(overrides = {}) {
    return {
      name: "Jane Mentor", expertise: "Fundraising", bio: "Helping founders raise capital.",
      contactMethod: "jane@example.com", status: "active", updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a citizen can create and update their own mentor profile", async () => {
    await assertSucceeds(setDoc(doc(mentorDb(), "mentors", MENTOR_UID), mentorPayload()));
    await assertSucceeds(setDoc(doc(mentorDb(), "mentors", MENTOR_UID), mentorPayload({ bio: "Updated bio" })));
  });

  it("a stranger cannot create a mentor profile for someone else", async () => {
    await assertFails(setDoc(doc(strangerDb(), "mentors", MENTOR_UID), mentorPayload()));
  });

  it("an active mentor is publicly readable; an inactive one is not (except to the mentor/admin)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "mentors", MENTOR_UID), mentorPayload());
    });
    await assertSucceeds(getDoc(doc(anonDb(), "mentors", MENTOR_UID)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "mentors", MENTOR_UID), { status: "inactive" });
    });
    await assertFails(getDoc(doc(anonDb(), "mentors", MENTOR_UID)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(mentorDb(), "mentors", MENTOR_UID)));
  });

  it("an admin can deactivate a mentor profile; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "mentors", MENTOR_UID), mentorPayload());
    });
    await assertFails(updateDoc(doc(strangerDb(), "mentors", MENTOR_UID), { status: "inactive", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(adminDb(), "mentors", MENTOR_UID), { status: "inactive", updatedAt: serverTimestamp() }));
  });
});
