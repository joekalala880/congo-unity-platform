import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";

/**
 * Firebase Emulator tests for the Driver's License Services module.
 *
 * These test firestore.rules directly against the Firestore emulator using
 * @firebase/rules-unit-testing — the same approach you'd use for any of
 * this repo's other collections, since none had an automated test suite
 * yet. They do NOT import the app's own service modules (driverLicensesService.js,
 * serviceApplicationsService.js) because those pull in the app's live
 * `db`/`auth` singletons from src/firebase.js, which point at your real
 * Firebase project rather than the emulator. Instead, each test builds the
 * exact same document shape those services build and pushes it through a
 * scoped (citizen / other-citizen / admin / stranger) Firestore instance,
 * which is what actually exercises the security rules.
 *
 * BEFORE RUNNING: start the emulators in one terminal —
 *   npm run emulators
 * — then run the tests in another —
 *   npm test
 * (`npm run emulators` maps to `firebase emulators:start --only firestore,auth`,
 * matching the ports already configured in firebase.json: firestore 8080,
 * auth 9099.)
 */

let testEnv;

const CITIZEN_UID = "citizen-1";
const CITIZEN_EMAIL = "citizen1@example.com";
const CITIZEN_ID = "CU-0001";

const OTHER_UID = "citizen-2";
const OTHER_EMAIL = "citizen2@example.com";
const OTHER_CITIZEN_ID = "CU-0002";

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

  // Seed the three profiles these tests need. Bypasses rules on purpose —
  // profile creation isn't what's under test here, and congoleseProfiles'
  // own rules are exercised elsewhere.
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_UID), {
      userId: CITIZEN_UID,
      email: CITIZEN_EMAIL,
      citizenId: CITIZEN_ID,
      memberNumber: "M-0001",
      role: "citizen",
      status: "verified",
      profileImageUrl: "https://example.com/photo1.jpg",
      firstName: "Jean",
      lastName: "Mputu",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_UID), {
      userId: OTHER_UID,
      email: OTHER_EMAIL,
      citizenId: OTHER_CITIZEN_ID,
      memberNumber: "M-0002",
      role: "citizen",
      status: "verified",
      profileImageUrl: "https://example.com/photo2.jpg",
      firstName: "Marie",
      lastName: "Kabila",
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

// Mirrors buildFieldPayload() + createDraft()'s payload shape in
// serviceApplicationsService.js exactly, so these tests exercise the real
// field allowlist a browser client would actually send.
function applicationPayload(overrides = {}) {
  return {
    applicantUserId: CITIZEN_UID,
    applicantEmail: CITIZEN_EMAIL,
    serviceType: "driver_license",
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
    passportType: "",
    applicationMode: "",
    currentPassportNumber: "",
    currentPassportIssueDate: "",
    currentPassportExpirationDate: "",
    emergencyContactName: "",
    emergencyContactPhone: "",
    address: "123 Main St, Kinshasa",
    currentCountry: "DR Congo",
    licenseRequestType: "new",
    requestedLicenseClass: "B",
    existingLicenseNumber: "",
    issueDate: "",
    expirationDate: "",
    reasonForReplacement: "",
    emergencyContact: "Marie Mputu, +243000000000",
    visionDeclaration: "confirmed",
    medicalDeclaration: "confirmed",
    signature: "Jean Mputu",
    supportingDocuments: [],
    status: "draft",
    submittedAt: null,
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
    const ref = await addDoc(collection(context.firestore(), "serviceApplications"), applicationPayload(overrides));
    id = ref.id;
  });
  return id;
}

describe("driver_license — create draft", () => {
  it("a signed-in citizen can create their own draft", async () => {
    await assertSucceeds(
      addDoc(collection(citizenDb(), "serviceApplications"), applicationPayload())
    );
  });

  it("a citizen cannot create a draft claiming to be someone else", async () => {
    await assertFails(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({ applicantUserId: OTHER_UID })
      )
    );
  });

  it("a stranger (unauthenticated) cannot create a draft", async () => {
    await assertFails(
      addDoc(collection(strangerDb(), "serviceApplications"), applicationPayload())
    );
  });
});

describe("driver_license — submit", () => {
  it("the owner can submit their own draft", async () => {
    const id = await seedApplication({ status: "draft" });
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        status: "submitted",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a stranger cannot read or submit someone else's application", async () => {
    const id = await seedApplication({ status: "draft" });
    await assertFails(getDoc(doc(strangerDb(), "serviceApplications", id)));
    await assertFails(
      updateDoc(doc(strangerDb(), "serviceApplications", id), {
        status: "submitted",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("driver_license — review actions require admin", () => {
  it("a non-admin (even signed in) cannot mark another citizen's application under review", async () => {
    const id = await seedApplication({ status: "submitted" });
    await assertFails(
      updateDoc(doc(otherCitizenDb(), "serviceApplications", id), {
        status: "under_review",
        reviewerId: OTHER_UID,
        reviewedBy: OTHER_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a non-admin cannot approve or reject any application, including their own", async () => {
    const id = await seedApplication({ status: "submitted" });
    await assertFails(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        status: "approved",
        reviewerId: CITIZEN_UID,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("an admin can mark an application under review", async () => {
    const id = await seedApplication({ status: "submitted" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "under_review",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("an admin can approve an application", async () => {
    const id = await seedApplication({ status: "under_review" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "approved",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        rejectionReason: "",
        requestMoreInfoMessage: "",
      })
    );
  });

  it("an admin can reject an application with a required reason", async () => {
    const id = await seedApplication({ status: "under_review" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "rejected",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        rejectionReason: "Illegible national ID scan.",
        requestMoreInfoMessage: "",
      })
    );
  });

  it("an admin can request more information", async () => {
    const id = await seedApplication({ status: "under_review" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "more_information_required",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        requestMoreInfoMessage: "Please upload a clearer photo of your national ID.",
      })
    );
  });

  it("the owner can respond to a more-information request by resubmitting", async () => {
    const id = await seedApplication({
      status: "more_information_required",
      requestMoreInfoMessage: "Please upload a clearer photo of your national ID.",
    });
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        status: "submitted",
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        supportingDocuments: [
          { documentType: "national_id_or_passport", cloudinaryPublicId: "abc123", resourceType: "image", uploadedAt: new Date() },
        ],
      })
    );
  });
});

// Shared by both the application-workflow tests below and the dedicated
// isValidLicenseReference() describe block further down.
function licensePayload(overrides = {}) {
  return {
    licenseNumber: "CU-DL-AAAAAAAA",
    userId: CITIZEN_UID,
    citizenId: CITIZEN_ID,
    applicationId: "app-1",
    holderFullName: "Jean Mputu",
    licenseClass: "B",
    issueDate: "2026-01-01",
    expirationDate: "2031-01-01",
    status: "active",
    createdAt: serverTimestamp(),
    createdBy: ADMIN_UID,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedLicense(overrides = {}) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(
      doc(context.firestore(), "driverLicenses", overrides.licenseNumber || "CU-DL-AAAAAAAA"),
      licensePayload(overrides)
    );
  });
}

describe("driver_license — renewal and replacement flows", () => {
  it("accepts a renewal application referencing an existing, owned, active license number", async () => {
    await seedLicense();
    await assertSucceeds(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "renewal",
          existingLicenseNumber: "CU-DL-AAAAAAAA",
        })
      )
    );
  });

  it("accepts a replacement application with a reason", async () => {
    await seedLicense();
    await assertSucceeds(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "replacement",
          existingLicenseNumber: "CU-DL-AAAAAAAA",
          reasonForReplacement: "lost",
        })
      )
    );
  });

  it("accepts an upgrade application", async () => {
    await seedLicense();
    await assertSucceeds(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "upgrade",
          existingLicenseNumber: "CU-DL-AAAAAAAA",
          requestedLicenseClass: "C",
        })
      )
    );
  });
});

describe("driver_license — isValidLicenseReference() server-side validation", () => {
  it("rejects a renewal/replacement/upgrade referencing a license number that doesn't exist", async () => {
    await assertFails(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "renewal",
          existingLicenseNumber: "CU-DL-DOESNOTEXIST",
        })
      )
    );
  });

  it("rejects referencing a license that belongs to a different citizen", async () => {
    await seedLicense({ userId: OTHER_UID, citizenId: OTHER_CITIZEN_ID });
    await assertFails(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "renewal",
          existingLicenseNumber: "CU-DL-AAAAAAAA",
        })
      )
    );
  });

  it("rejects referencing a license that isn't currently active (suspended/revoked/replaced)", async () => {
    await seedLicense({ status: "suspended", statusReason: "under review" });
    await assertFails(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({
          licenseRequestType: "replacement",
          existingLicenseNumber: "CU-DL-AAAAAAAA",
          reasonForReplacement: "lost",
        })
      )
    );
  });

  it("also enforces the same check on update (e.g. editing a draft before submit)", async () => {
    const id = await seedApplication({
      status: "draft",
      licenseRequestType: "renewal",
      existingLicenseNumber: "",
    });

    // No license seeded at all — pointing a draft at a nonexistent license
    // number should fail even while just editing (not yet submitting).
    await assertFails(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        existingLicenseNumber: "CU-DL-NOPE",
        updatedAt: serverTimestamp(),
      })
    );

    await seedLicense();
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        existingLicenseNumber: "CU-DL-AAAAAAAA",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a brand-new ('new') request is unaffected by isValidLicenseReference — no existing license required", async () => {
    await assertSucceeds(
      addDoc(
        collection(citizenDb(), "serviceApplications"),
        applicationPayload({ licenseRequestType: "new", existingLicenseNumber: "" })
      )
    );
  });
});

describe("driver_license — admin self-approval is blocked", () => {
  it("an admin cannot approve their own driver's license application", async () => {
    const id = await seedApplication({
      applicantUserId: ADMIN_UID,
      applicantEmail: ADMIN_EMAIL,
      citizenId: "CU-ADMIN",
      status: "submitted",
    });

    await assertFails(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "approved",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        rejectionReason: "",
        requestMoreInfoMessage: "",
      })
    );
  });

  it("a different admin can still review it", async () => {
    const SECOND_ADMIN_UID = "admin-2";
    const SECOND_ADMIN_EMAIL = "admin2@example.com";
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "congoleseProfiles", SECOND_ADMIN_UID), {
        userId: SECOND_ADMIN_UID,
        email: SECOND_ADMIN_EMAIL,
        citizenId: "CU-ADMIN-2",
        memberNumber: "M-ADMIN-2",
        role: "admin",
        status: "verified",
      });
    });

    const id = await seedApplication({
      applicantUserId: ADMIN_UID,
      applicantEmail: ADMIN_EMAIL,
      citizenId: "CU-ADMIN",
      status: "submitted",
    });

    const secondAdminDb = testEnv.authenticatedContext(SECOND_ADMIN_UID, { email: SECOND_ADMIN_EMAIL }).firestore();
    await assertSucceeds(
      updateDoc(doc(secondAdminDb, "serviceApplications", id), {
        status: "approved",
        reviewerId: SECOND_ADMIN_UID,
        reviewedBy: SECOND_ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        rejectionReason: "",
        requestMoreInfoMessage: "",
      })
    );
  });
});

describe("driver_license — duplicate license prevention (app-level query)", () => {
  // hasBlockingNewApplication() in driverLicensesService.js runs exactly
  // this query — fetch the citizen's own applications and check for a
  // 'driver_license' + 'new' request that's still draft/submitted/
  // under_review/more_information_required/approved. This test verifies
  // that query returns what the app logic assumes it will, using the same
  // data shape the app writes.
  const BLOCKING_STATUSES = ["draft", "submitted", "under_review", "more_information_required", "approved"];

  it("finds a blocking application once one exists", async () => {
    await seedApplication({ licenseRequestType: "new", status: "submitted" });

    const snapshot = await getDocs(
      query(collection(citizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))
    );
    const blocked = snapshot.docs.some((d) => {
      const data = d.data();
      return data.serviceType === "driver_license" && data.licenseRequestType === "new" && BLOCKING_STATUSES.includes(data.status);
    });

    expect(blocked).toBe(true);
  });

  it("does not block when the only existing application was withdrawn or rejected", async () => {
    await seedApplication({ licenseRequestType: "new", status: "withdrawn" });
    await seedApplication({ licenseRequestType: "new", status: "rejected" });

    const snapshot = await getDocs(
      query(collection(citizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))
    );
    const blocked = snapshot.docs.some((d) => {
      const data = d.data();
      return data.serviceType === "driver_license" && data.licenseRequestType === "new" && BLOCKING_STATUSES.includes(data.status);
    });

    expect(blocked).toBe(false);
  });

  it("does not block a renewal even while a 'new' request from someone else exists", async () => {
    // Sanity check that the query is scoped to applicantUserId and doesn't
    // leak across citizens.
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(
        collection(context.firestore(), "serviceApplications"),
        applicationPayload({
          applicantUserId: OTHER_UID,
          applicantEmail: OTHER_EMAIL,
          citizenId: OTHER_CITIZEN_ID,
          licenseRequestType: "new",
          status: "submitted",
        })
      );
    });

    const snapshot = await getDocs(
      query(collection(citizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))
    );
    expect(snapshot.docs.length).toBe(0);
  });
});

describe("driver_license — audit logs are append-only", () => {
  it("citizen can log their own audit events; admin can log admin events", async () => {
    const id = await seedApplication({ status: "draft" });

    await assertSucceeds(
      addDoc(collection(citizenDb(), "serviceApplicationAuditLogs"), {
        type: "creation",
        applicationId: id,
        userId: CITIZEN_UID,
        actorId: CITIZEN_UID,
        actorRole: "citizen",
        message: "Started a new application draft.",
        createdAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      addDoc(collection(adminDb(), "serviceApplicationAuditLogs"), {
        type: "review_started",
        applicationId: id,
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "Marked under review.",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot forge an audit log entry claiming to be an admin action", async () => {
    const id = await seedApplication({ status: "draft" });
    await assertFails(
      addDoc(collection(citizenDb(), "serviceApplicationAuditLogs"), {
        type: "approval",
        applicationId: id,
        userId: CITIZEN_UID,
        actorId: CITIZEN_UID,
        actorRole: "admin",
        message: "Approved.",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("audit log entries cannot be edited or deleted by anyone, including admins", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "serviceApplicationAuditLogs"), {
        type: "creation",
        applicationId: "app-1",
        userId: CITIZEN_UID,
        actorId: CITIZEN_UID,
        actorRole: "citizen",
        message: "Started a new application draft.",
        createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });

    await assertFails(
      updateDoc(doc(adminDb(), "serviceApplicationAuditLogs", logId), { message: "edited" })
    );
    await assertFails(deleteDoc(doc(adminDb(), "serviceApplicationAuditLogs", logId)));
  });

  it("only the citizen it's about, or an admin, can read an audit log entry", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "serviceApplicationAuditLogs"), {
        type: "creation",
        applicationId: "app-1",
        userId: CITIZEN_UID,
        actorId: CITIZEN_UID,
        actorRole: "citizen",
        message: "Started a new application draft.",
        createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });

    await assertSucceeds(getDoc(doc(citizenDb(), "serviceApplicationAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(adminDb(), "serviceApplicationAuditLogs", logId)));
    await assertFails(getDoc(doc(otherCitizenDb(), "serviceApplicationAuditLogs", logId)));
  });
});

describe("driver_license — notifications", () => {
  it("admin can notify the applicant of a review decision", async () => {
    await assertSucceeds(
      addDoc(collection(adminDb(), "notifications"), {
        to: CITIZEN_EMAIL,
        from: "Congo Unity Admin",
        type: "Government Service Application",
        message: "Your driver's license request was approved.",
        relatedRoute: "/government/applications/some-id",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("only the recipient can read their own notification", async () => {
    let notifId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "notifications"), {
        to: CITIZEN_EMAIL,
        from: "Congo Unity Admin",
        type: "Government Service Application",
        message: "Your driver's license request was approved.",
        read: false,
        createdAt: serverTimestamp(),
      });
      notifId = ref.id;
    });

    await assertSucceeds(getDoc(doc(citizenDb(), "notifications", notifId)));
    await assertFails(getDoc(doc(otherCitizenDb(), "notifications", notifId)));
  });
});

describe("driverLicenses collection", () => {
  // licensePayload() and seedLicense() are defined once, above, alongside
  // the isValidLicenseReference() tests that also need them.

  it("only an admin can issue (create) a driver's license record", async () => {
    await assertFails(
      setDoc(doc(citizenDb(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload())
    );
    await assertSucceeds(
      setDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload())
    );
  });

  it("the owner can read their own license; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload());
    });

    await assertSucceeds(getDoc(doc(citizenDb(), "driverLicenses", "CU-DL-AAAAAAAA")));
    await assertFails(getDoc(doc(otherCitizenDb(), "driverLicenses", "CU-DL-AAAAAAAA")));
    await assertFails(getDoc(doc(strangerDb(), "driverLicenses", "CU-DL-AAAAAAAA")));
  });

  it("is immutable to the owner — only an admin can update it", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload());
    });

    await assertFails(
      updateDoc(doc(citizenDb(), "driverLicenses", "CU-DL-AAAAAAAA"), { status: "revoked" })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "revoked",
        statusReason: "Reported stolen and reissued to a different holder.",
        statusChangedAt: serverTimestamp(),
        statusChangedBy: ADMIN_UID,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("suspending or revoking requires a non-empty statusReason", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "suspended",
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "suspended",
        statusReason: "",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "suspended",
        statusReason: "Vision declaration under review.",
        statusChangedAt: serverTimestamp(),
        statusChangedBy: ADMIN_UID,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("reactivating back to 'active' doesn't require a statusReason, but one is still allowed", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload({ status: "suspended", statusReason: "prior reason" }));
    });

    await assertSucceeds(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "active",
        statusReason: "Reactivated by admin.",
        statusChangedAt: serverTimestamp(),
        statusChangedBy: ADMIN_UID,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("identity fields (licenseNumber, userId, citizenId, applicationId, createdAt, createdBy) cannot change on update", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        userId: OTHER_UID,
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        applicationId: "some-other-application",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("rejects an unmodeled status value", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), licensePayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        status: "expired", // not a stored status — expiry is derived client-side, never written
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a freshly-issued license must start 'active' — any other create-time status is rejected", async () => {
    await assertFails(
      setDoc(doc(adminDb(), "driverLicenses", "CU-DL-BBBBBBBB"), licensePayload({
        licenseNumber: "CU-DL-BBBBBBBB",
        status: "suspended",
      }))
    );
  });
});

describe("publicLicenseVerifications collection (QR verification)", () => {
  function publicPayload(overrides = {}) {
    return {
      licenseNumber: "CU-DL-AAAAAAAA",
      holderFullName: "Jean Mputu",
      licenseClass: "B",
      issueDate: "2026-01-01",
      expirationDate: "2031-01-01",
      status: "active",
      ...overrides,
    };
  }

  it("is readable by anyone, including an unauthenticated stranger", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload());
    });

    await assertSucceeds(getDoc(doc(strangerDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA")));
  });

  it("only an admin can write it, and never with extra fields (e.g. address)", async () => {
    await assertFails(
      setDoc(doc(citizenDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload())
    );
    await assertFails(
      setDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload({ address: "123 Main St" }))
    );
    await assertSucceeds(
      setDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload())
    );
  });

  // Previously this collection's UPDATE rule had NO keys().hasOnly() check
  // at all — an admin write (buggy client, compromised admin session, etc.)
  // could have grown the public mirror to include arbitrary fields with no
  // field-level restriction. These tests cover the fix.
  it("update is kept to the same strict field allowlist as create — no extra fields, ever", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), {
        status: "suspended",
        holderDateOfBirth: "1990-01-01", // e.g. an accidental/malicious extra field
      })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), { status: "suspended" })
    );
  });

  it("update only accepts a modeled status value", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), publicPayload());
    });

    await assertFails(
      updateDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), { status: "banned" })
    );
    await assertSucceeds(
      updateDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-AAAAAAAA"), { status: "revoked" })
    );
  });

  it("never exposes private identity fields — the allowlist has no room for them", async () => {
    // Belt-and-suspenders documentation test: confirms the specific fields
    // Phase 1's spec calls out (address, email, phone, uploaded documents,
    // DOB, private identifiers) are all rejected if ever attempted.
    for (const field of ["address", "email", "phone", "dateOfBirth", "supportingDocuments", "citizenId", "userId"]) {
      await assertFails(
        setDoc(doc(adminDb(), "publicLicenseVerifications", "CU-DL-CCCCCCCC"), publicPayload({
          licenseNumber: "CU-DL-CCCCCCCC",
          [field]: "leaked-value",
        }))
      );
    }
  });
});

describe("driverLicenseAuditLogs collection", () => {
  it("only an admin can write an entry, and only attributed to themselves", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "driverLicenseAuditLogs"), {
        type: "issued",
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: CITIZEN_UID,
        actorId: CITIZEN_UID,
        actorRole: "admin", // a citizen forging an admin-attributed entry
        message: "License issued.",
        createdAt: serverTimestamp(),
      })
    );

    await assertSucceeds(
      addDoc(collection(adminDb(), "driverLicenseAuditLogs"), {
        type: "issued",
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "License issued.",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("rejects an unmodeled event type", async () => {
    await assertFails(
      addDoc(collection(adminDb(), "driverLicenseAuditLogs"), {
        type: "deleted", // not in the modeled lifecycle
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "n/a",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("only the license's own holder, or an admin, can read an entry", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "driverLicenseAuditLogs"), {
        type: "issued",
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "License issued.",
        createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });

    await assertSucceeds(getDoc(doc(citizenDb(), "driverLicenseAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(adminDb(), "driverLicenseAuditLogs", logId)));
    await assertFails(getDoc(doc(otherCitizenDb(), "driverLicenseAuditLogs", logId)));
  });

  it("cannot be edited or deleted by anyone, including admins", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "driverLicenseAuditLogs"), {
        type: "issued",
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: CITIZEN_UID,
        actorId: ADMIN_UID,
        actorRole: "admin",
        message: "License issued.",
        createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });

    await assertFails(updateDoc(doc(adminDb(), "driverLicenseAuditLogs", logId), { message: "edited" }));
    await assertFails(deleteDoc(doc(adminDb(), "driverLicenseAuditLogs", logId)));
  });
});

describe("driver_license — issuance idempotency (query-level)", () => {
  // issueDriverLicense() in driverLicensesService.js checks for an existing
  // driverLicenses doc `where("applicationId", "==", application.id)`
  // *before* generating a new license number, and returns that existing
  // record instead of minting a second one. This exercises the same query
  // against seeded data to confirm it actually finds the prior license (the
  // part of the idempotency guarantee that's expressible without importing
  // the live-Firebase-backed service module into an emulator test — see the
  // file header).
  it("finds the already-issued license for an application instead of nothing", async () => {
    await seedLicense({ applicationId: "app-42" });

    // The real service issues as an admin and would just query by
    // applicationId; this citizen-scoped variant additionally filters on
    // userId so every possible result is provably covered by the "owner
    // can read their own license" branch of the rule, matching the
    // query-shape convention this repo already uses elsewhere (e.g.
    // hasBlockingNewApplication()).
    const snapshot = await getDocs(
      query(
        collection(citizenDb(), "driverLicenses"),
        where("applicationId", "==", "app-42"),
        where("userId", "==", CITIZEN_UID)
      )
    );
    expect(snapshot.empty).toBe(false);
    expect(snapshot.docs[0].id).toBe("CU-DL-AAAAAAAA");
  });

  it("a second issuance attempt for the same application would find the first and skip minting a new number", async () => {
    await seedLicense({ applicationId: "app-77" });

    // Simulates the guard clause: if this query is non-empty, the real
    // service returns the existing doc rather than calling
    // generateUniqueLicenseNumber() again.
    const snapshot = await getDocs(
      query(collection(adminDb(), "driverLicenses"), where("applicationId", "==", "app-77"))
    );
    expect(snapshot.docs.length).toBe(1);
  });
});
