import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

/**
 * Firebase Emulator tests for Phase 3 (Digital Document Wallet:
 * passport renewal supersession, admin document lookup, and the
 * self-only-notification-type hardening found during this phase's
 * security audit).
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

function passportPayload(overrides = {}) {
  return {
    applicantUserId: CITIZEN_UID,
    applicantEmail: CITIZEN_EMAIL,
    serviceType: "passport",
    citizenId: CITIZEN_ID,
    memberNumber: "M-0001",
    applicantFullName: "Jean Mputu",
    dateOfBirth: "1990-01-01",
    placeOfBirth: "",
    provinceOfBirth: "",
    territoryOfBirth: "",
    fatherFullName: "",
    motherFullName: "",
    reasonForRequest: "",
    deliveryPreference: "",
    passportType: "ordinary",
    applicationMode: "renewal",
    currentPassportNumber: "",
    currentPassportIssueDate: "",
    currentPassportExpirationDate: "",
    previousApplicationId: "",
    emergencyContactName: "Marie Mputu",
    emergencyContactPhone: "+243000000000",
    address: "",
    currentCountry: "DR Congo",
    licenseRequestType: "",
    requestedLicenseClass: "",
    existingLicenseNumber: "",
    issueDate: "",
    expirationDate: "",
    reasonForReplacement: "",
    emergencyContact: "",
    visionDeclaration: "",
    medicalDeclaration: "",
    signature: "",
    supportingDocuments: [],
    status: "submitted",
    submittedAt: serverTimestamp(),
    reviewedAt: null,
    reviewedBy: null,
    reviewerId: null,
    rejectionReason: "",
    requestMoreInfoMessage: "",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedApplication(overrides = {}) {
  let id;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "serviceApplications"), passportPayload(overrides));
    id = ref.id;
  });
  return id;
}

describe("isValidPassportReference() — passport renewal supersession", () => {
  it("accepts a renewal with no previousApplicationId (the pre-existing free-text renewal flow)", async () => {
    await assertSucceeds(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: "" }))
    );
  });

  it("rejects a renewal referencing a previousApplicationId that doesn't exist", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: "nope" }))
    );
  });

  it("rejects referencing another citizen's passport application", async () => {
    const otherAppId = await seedApplication({
      applicantUserId: OTHER_UID,
      applicantEmail: OTHER_EMAIL,
      citizenId: "CU-0002",
      status: "approved",
      issuedIssueDate: "2026-01-01",
      issuedExpirationDate: "2036-01-01",
    });

    await assertFails(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: otherAppId }))
    );
  });

  it("rejects referencing a passport application that isn't approved yet", async () => {
    const draftAppId = await seedApplication({ status: "submitted" });

    await assertFails(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: draftAppId }))
    );
  });

  it("rejects referencing a passport application that's already been superseded", async () => {
    const alreadySupersededId = await seedApplication({
      status: "approved",
      issuedIssueDate: "2020-01-01",
      issuedExpirationDate: "2030-01-01",
      supersededBy: "some-other-application",
    });

    await assertFails(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: alreadySupersededId }))
    );
  });

  it("accepts referencing the citizen's own approved, not-yet-superseded passport application", async () => {
    const priorAppId = await seedApplication({
      status: "approved",
      issuedIssueDate: "2020-01-01",
      issuedExpirationDate: "2030-01-01",
    });

    await assertSucceeds(
      addDoc(collection(citizenDb(), "serviceApplications"), passportPayload({ previousApplicationId: priorAppId }))
    );
  });

  it("also enforces the same check on update (editing a draft before submit)", async () => {
    const draftId = await seedApplication({ status: "draft", previousApplicationId: "" });

    await assertFails(
      updateDoc(doc(citizenDb(), "serviceApplications", draftId), {
        previousApplicationId: "nope",
        updatedAt: serverTimestamp(),
      })
    );

    const priorAppId = await seedApplication({
      status: "approved",
      issuedIssueDate: "2020-01-01",
      issuedExpirationDate: "2030-01-01",
    });
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "serviceApplications", draftId), {
        previousApplicationId: priorAppId,
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("Supersession write — admin-only, citizen cannot self-supersede", () => {
  it("an admin can mark an old passport application as superseded", async () => {
    const oldId = await seedApplication({ status: "approved" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", oldId), {
        supersededBy: "new-application-id",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot set supersededBy on their own application", async () => {
    const oldId = await seedApplication({ status: "approved" });
    await assertFails(
      updateDoc(doc(citizenDb(), "serviceApplications", oldId), {
        supersededBy: "new-application-id",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("accepts a 'superseded' serviceApplicationAuditLogs entry from an admin", async () => {
    await assertSucceeds(
      addDoc(collection(adminDb(), "serviceApplicationAuditLogs"), {
        type: "superseded",
        applicationId: "old-app-id",
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "Superseded by a renewal (application new-app-id).",
        createdAt: serverTimestamp(),
      })
    );
  });
});

describe("Notifications — self-only reminder/receipt types can't be addressed to someone else", () => {
  // Security-audit finding from this phase: the self-service notification
  // branch checked `fromUserId == request.auth.uid` but never constrained
  // `to`, so before this fix any signed-in user could address a fabricated
  // expiration-reminder/submission-receipt notification to ANOTHER user's
  // inbox. Fixed by pinning `to` to the caller's own email specifically for
  // these self-only types (the genuinely cross-user types like New
  // Message/New Follower still need `to` to be someone else, so they're
  // deliberately left alone — see the regression check below).
  it("a citizen can send themselves an Application Submitted / expiration-reminder notification", async () => {
    await assertSucceeds(
      addDoc(collection(citizenDb(), "notifications"), {
        to: CITIZEN_EMAIL,
        from: "Congo Unity",
        fromUserId: CITIZEN_UID,
        type: "Application Submitted",
        message: "Your application was submitted and is now in the review queue.",
        relatedRoute: "/government/applications",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      addDoc(collection(citizenDb(), "notifications"), {
        to: CITIZEN_EMAIL,
        from: "Congo Unity",
        fromUserId: CITIZEN_UID,
        type: "Document Expiration Reminder",
        message: "Your passport is expiring soon.",
        relatedRoute: "/government/wallet",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot address a self-only notification type to someone else's inbox", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "notifications"), {
        to: OTHER_EMAIL, // spoofing another user's inbox
        from: "Congo Unity",
        fromUserId: CITIZEN_UID,
        type: "Application Submitted",
        message: "Your application was submitted and is now in the review queue.",
        relatedRoute: "/government/applications",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(citizenDb(), "notifications"), {
        to: OTHER_EMAIL,
        from: "Congo Unity",
        fromUserId: CITIZEN_UID,
        type: "License Expiration Reminder",
        message: "Your driver's license is expiring soon.",
        relatedRoute: "/identity",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("regression check: the genuinely cross-user types (e.g. New Follower) can still be addressed to someone else", async () => {
    await assertSucceeds(
      addDoc(collection(citizenDb(), "notifications"), {
        to: OTHER_EMAIL, // the person being followed — legitimately not the sender
        from: "Jean Mputu",
        fromUserId: CITIZEN_UID,
        type: "New Follower",
        message: "Jean Mputu started following you.",
        relatedRoute: `/profile/${CITIZEN_UID}`,
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });
});

describe("Admin document lookup — read scope", () => {
  it("an admin can list a SPECIFIC OTHER citizen's applications by uid (the lookup page's own query shape)", async () => {
    await seedApplication({ status: "approved" });
    const snapshot = await getDocs(
      query(collection(adminDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))
    );
    expect(snapshot.docs.length).toBeGreaterThanOrEqual(1);
  });

  it("a non-admin citizen cannot run that same by-uid lookup for someone else", async () => {
    await seedApplication({ status: "approved" });
    await assertFails(
      getDocs(query(collection(otherCitizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID)))
    );
  });
});
