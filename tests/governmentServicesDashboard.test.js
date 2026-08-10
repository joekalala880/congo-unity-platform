import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

/**
 * Firebase Emulator tests for Phase 2 (Government Services Dashboard 2.0 /
 * My Applications filters / Digital Document Wallet / admin overview).
 *
 * These new pages are almost entirely READS of data whose access rules
 * were already established (and tested) before this phase — the dashboard,
 * wallet, and admin overview don't introduce any new collection or change
 * who can read/write serviceApplications, driverLicenses, or
 * congoleseProfiles. So rather than re-test rules that already have
 * coverage in driverLicense.test.js, this file focuses on the two things
 * that actually changed at the data layer in this phase:
 *
 *   1. Passport approval now also writes issuedIssueDate/issuedExpirationDate
 *      onto the application (for the Wallet's expiration awareness) — this
 *      needs its own admin-only / citizen-cannot-forge coverage.
 *   2. The new admin overview page does an unfiltered read of the full
 *      serviceApplications collection — confirming a non-admin genuinely
 *      cannot do the same query is the concrete "admin-only data stays
 *      protected" check for that page.
 *
 * Card-status selection (Not Started/Draft/.../Renew-Replace) and the
 * multi-application "which application is primary" logic are pure client
 * logic (getPrimaryApplicationByService() in serviceApplicationsService.js)
 * with no security-rules surface — see MANUAL_TESTING.md for how those are
 * covered instead.
 *
 * BEFORE RUNNING: same as driverLicense.test.js — `npm run emulators` in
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
    applicationMode: "new",
    currentPassportNumber: "",
    currentPassportIssueDate: "",
    currentPassportExpirationDate: "",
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

describe("Document Wallet — passport issuance dates (issuedIssueDate/issuedExpirationDate)", () => {
  it("an admin approving a passport can set issue/expiration dates", async () => {
    const id = await seedApplication({ status: "submitted" });
    await assertSucceeds(
      updateDoc(doc(adminDb(), "serviceApplications", id), {
        status: "approved",
        reviewerId: ADMIN_UID,
        reviewedBy: ADMIN_EMAIL,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        rejectionReason: "",
        requestMoreInfoMessage: "",
        issuedIssueDate: "2026-01-01",
        issuedExpirationDate: "2036-01-01",
      })
    );
  });

  it("a citizen cannot set issuedIssueDate/issuedExpirationDate on their own application", async () => {
    const id = await seedApplication({ status: "draft" });
    await assertFails(
      updateDoc(doc(citizenDb(), "serviceApplications", id), {
        status: "draft",
        updatedAt: serverTimestamp(),
        issuedIssueDate: "2026-01-01",
        issuedExpirationDate: "2036-01-01",
      })
    );
  });

  it("the applicant can read their own approved passport's issued dates; a stranger cannot read the application at all", async () => {
    await seedApplication({
      status: "approved",
      issuedIssueDate: "2026-01-01",
      issuedExpirationDate: "2036-01-01",
      reviewedAt: serverTimestamp(),
      reviewedBy: ADMIN_EMAIL,
      reviewerId: ADMIN_UID,
    });

    await assertSucceeds(getDocs(query(collection(citizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))));
    await assertFails(getDocs(query(collection(otherCitizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID))));
  });
});

describe("Admin Government Services Overview — admin-only aggregate reads", () => {
  it("an admin can list the full serviceApplications collection (unfiltered) for the totals/queue view", async () => {
    await seedApplication({ status: "submitted" });
    await seedApplication({ status: "under_review" });

    const snapshot = await getDocs(collection(adminDb(), "serviceApplications"));
    expect(snapshot.docs.length).toBeGreaterThanOrEqual(2);
  });

  it("a non-admin citizen cannot list the full serviceApplications collection", async () => {
    await seedApplication({ status: "submitted" });
    // A second citizen's application should NOT be visible to CITIZEN_UID
    // in an unfiltered ("give me everything") query — the read rule only
    // allows isAdmin() or resource.data.applicantUserId == the caller, and
    // an unfiltered list query can't prove every result satisfies that for
    // a non-admin, so the whole request is denied.
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "serviceApplications"), passportPayload({
        applicantUserId: OTHER_UID,
        applicantEmail: OTHER_EMAIL,
        citizenId: "CU-0002",
        status: "submitted",
      }));
    });

    await assertFails(getDocs(collection(citizenDb(), "serviceApplications")));
  });

  it("an admin can list the full driverLicenses collection for the license totals card", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), {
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
      });
    });

    const snapshot = await getDocs(collection(adminDb(), "driverLicenses"));
    expect(snapshot.docs.length).toBe(1);
  });

  it("a non-admin citizen cannot list the full driverLicenses collection", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "CU-DL-AAAAAAAA"), {
        licenseNumber: "CU-DL-AAAAAAAA",
        userId: OTHER_UID,
        citizenId: "CU-0002",
        applicationId: "app-1",
        holderFullName: "Marie Kabila",
        licenseClass: "B",
        issueDate: "2026-01-01",
        expirationDate: "2031-01-01",
        status: "active",
        createdAt: serverTimestamp(),
        createdBy: ADMIN_UID,
        updatedAt: serverTimestamp(),
      });
    });

    await assertFails(getDocs(collection(citizenDb(), "driverLicenses")));
  });
});

describe("My Applications filters — query-shape sanity check", () => {
  // GovernmentApplications.jsx's type/status filters are applied client-side
  // to the already-owner-scoped listMyApplications() result, not as
  // separate Firestore queries — so there's no new rules surface here.
  // This just confirms the underlying owner-scoped read the filters operate
  // on still behaves correctly with multiple applications across services.
  it("a citizen's own-application query returns applications across every service type", async () => {
    await seedApplication({ serviceType: "passport", status: "approved" });
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "serviceApplications"), passportPayload({
        serviceType: "birth_certificate",
        status: "submitted",
      }));
    });

    const snapshot = await getDocs(query(collection(citizenDb(), "serviceApplications"), where("applicantUserId", "==", CITIZEN_UID)));
    const types = snapshot.docs.map((d) => d.data().serviceType).sort();
    expect(types).toEqual(["birth_certificate", "passport"]);
  });
});
