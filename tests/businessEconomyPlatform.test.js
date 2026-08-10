import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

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

const OWNER2_UID = "biz-owner-2";
const OWNER2_EMAIL = "owner2@example.com";

const STAFF_MEMBER_UID = "biz-staff-member-1";
const STAFF_MEMBER_EMAIL = "staffmember@example.com";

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
    await setDoc(doc(db, "congoleseProfiles", OWNER2_UID), {
      userId: OWNER2_UID, email: OWNER2_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STAFF_MEMBER_UID), {
      userId: STAFF_MEMBER_UID, email: STAFF_MEMBER_EMAIL, firstName: "Staff", lastName: "Member", role: "citizen", status: "verified",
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
function owner2Db() { return testEnv.authenticatedContext(OWNER2_UID, { email: OWNER2_EMAIL }).firestore(); }
function staffMemberDb() { return testEnv.authenticatedContext(STAFF_MEMBER_UID, { email: STAFF_MEMBER_EMAIL }).firestore(); }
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

// ---------- businessLicenses (V6.0 Phase 4) ----------

describe("businessLicenses — owner requests, staff (Registry or Commerce) decide", () => {
  const REGISTRATION_NUMBER = "BRN-2026-000002";
  const LICENSE_NUMBER = "BL-2026-000001";

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessRegistry", REGISTRATION_NUMBER), {
        registrationNumber: REGISTRATION_NUMBER, directoryListingId: "listing-2", ownerUserId: OWNER_UID,
        businessName: "Test Business 2", status: "active", statusReason: "", licenses: [],
        createdAt: serverTimestamp(), createdBy: REGISTRY_OFFICER_UID, updatedAt: serverTimestamp(),
      });
    });
  });

  function licensePayload(overrides = {}) {
    return {
      licenseNumber: LICENSE_NUMBER, registrationNumber: REGISTRATION_NUMBER, businessName: "Test Business 2",
      ownerUserId: OWNER_UID, licenseType: "Operating License", issuingAuthority: "", renewalOf: "",
      status: "pending", statusReason: "", issueDate: "", expirationDate: "",
      createdAt: serverTimestamp(), createdBy: OWNER_UID, updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("the business owner can request a license for their own registration", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "businessLicenses", LICENSE_NUMBER), licensePayload()));
  });

  it("a stranger cannot request a license against someone else's registration", async () => {
    await assertFails(
      setDoc(doc(strangerDb(), "businessLicenses", LICENSE_NUMBER), licensePayload({ ownerUserId: STRANGER_UID, createdBy: STRANGER_UID }))
    );
  });

  it("the owner cannot self-approve their own license request", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload());
    });
    await assertFails(
      updateDoc(doc(ownerDb(), "businessLicenses", LICENSE_NUMBER), {
        status: "active", issueDate: "2026-01-01", expirationDate: "2027-01-01", updatedAt: serverTimestamp(),
      })
    );
  });

  it("a Registry business officer can issue the license", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload());
    });
    await assertSucceeds(
      updateDoc(doc(registryOfficerDb(), "businessLicenses", LICENSE_NUMBER), {
        status: "active", issueDate: "2026-01-01", expirationDate: "2027-01-01", updatedAt: serverTimestamp(),
      })
    );
  });

  it("Commerce ministry staff can also issue the license", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload());
    });
    await assertSucceeds(
      updateDoc(doc(commerceStaffDb(), "businessLicenses", LICENSE_NUMBER), {
        status: "active", issueDate: "2026-01-01", expirationDate: "2027-01-01", updatedAt: serverTimestamp(),
      })
    );
  });

  it("suspending a license requires a non-empty statusReason", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload({ status: "active", issueDate: "2026-01-01", expirationDate: "2027-01-01" }));
    });
    await assertFails(
      updateDoc(doc(commerceStaffDb(), "businessLicenses", LICENSE_NUMBER), { status: "suspended", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(commerceStaffDb(), "businessLicenses", LICENSE_NUMBER), { status: "suspended", statusReason: "Non-compliance", updatedAt: serverTimestamp() })
    );
  });

  it("a different ministry's staff cannot decide on a license", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload());
    });
    await assertFails(
      updateDoc(doc(otherMinistryStaffDb(), "businessLicenses", LICENSE_NUMBER), {
        status: "active", issueDate: "2026-01-01", expirationDate: "2027-01-01", updatedAt: serverTimestamp(),
      })
    );
  });

  it("only a Super Admin can delete a license record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessLicenses", LICENSE_NUMBER), licensePayload());
    });
    await assertFails(deleteDoc(doc(commerceStaffDb(), "businessLicenses", LICENSE_NUMBER)));
    await assertSucceeds(deleteDoc(doc(superAdminDb(), "businessLicenses", LICENSE_NUMBER)));
  });
});

// ---------- businessStaff (V6.0 Phase 1) ----------

describe("businessStaff — owner-managed team roster, no delegated permissions yet", () => {
  const REGISTRATION_NUMBER = "BRN-2026-000003";
  const STAFF_ENTRY_ID = `${REGISTRATION_NUMBER}_${STAFF_MEMBER_UID}`;

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessRegistry", REGISTRATION_NUMBER), {
        registrationNumber: REGISTRATION_NUMBER, directoryListingId: "listing-3", ownerUserId: OWNER_UID,
        businessName: "Test Business 3", status: "active", statusReason: "", licenses: [],
        createdAt: serverTimestamp(), createdBy: REGISTRY_OFFICER_UID, updatedAt: serverTimestamp(),
      });
    });
  });

  function staffPayload(overrides = {}) {
    return {
      registrationNumber: REGISTRATION_NUMBER, ownerUserId: OWNER_UID, staffUserId: STAFF_MEMBER_UID,
      staffName: "Staff Member", role: "recruiter", status: "active",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("the business owner can add a staff member", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "businessStaff", STAFF_ENTRY_ID), staffPayload()));
  });

  it("a different business owner cannot add staff to a registration they don't own", async () => {
    await assertFails(
      setDoc(doc(owner2Db(), "businessStaff", STAFF_ENTRY_ID), staffPayload({ ownerUserId: OWNER2_UID }))
    );
  });

  it("the staff member can read their own entry; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessStaff", STAFF_ENTRY_ID), staffPayload());
    });
    await assertSucceeds(getDoc(doc(staffMemberDb(), "businessStaff", STAFF_ENTRY_ID)));
    await assertFails(getDoc(doc(strangerDb(), "businessStaff", STAFF_ENTRY_ID)));
  });

  it("only the owner can deactivate a staff entry — the staff member cannot self-modify", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "businessStaff", STAFF_ENTRY_ID), staffPayload());
    });
    await assertFails(updateDoc(doc(staffMemberDb(), "businessStaff", STAFF_ENTRY_ID), { status: "inactive", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(ownerDb(), "businessStaff", STAFF_ENTRY_ID), { status: "inactive", updatedAt: serverTimestamp() }));
  });
});

// ---------- businessAuditLogs — append-only ----------

describe("businessAuditLogs — append-only, Registry/Commerce staff scoped", () => {
  function logPayload(overrides = {}) {
    return {
      action: "license_issued", targetType: "businessLicense", targetId: "BL-2026-000001",
      adminId: COMMERCE_STAFF_UID, adminEmail: COMMERCE_STAFF_EMAIL, details: "test",
      createdAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("Commerce staff and Registry officers can write an audit log entry; a stranger cannot", async () => {
    await assertSucceeds(addDoc(collection(commerceStaffDb(), "businessAuditLogs"), logPayload()));
    await assertSucceeds(addDoc(collection(registryOfficerDb(), "businessAuditLogs"), logPayload({ adminId: REGISTRY_OFFICER_UID, adminEmail: REGISTRY_OFFICER_EMAIL })));
    await assertFails(addDoc(collection(strangerDb(), "businessAuditLogs"), logPayload({ adminId: STRANGER_UID })));
  });

  it("a business owner cannot read audit logs", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "businessAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(getDoc(doc(ownerDb(), "businessAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(commerceStaffDb(), "businessAuditLogs", logId)));
  });

  it("an audit log entry can never be updated or deleted, even by a Super Admin", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "businessAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(updateDoc(doc(superAdminDb(), "businessAuditLogs", logId), { details: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "businessAuditLogs", logId)));
  });
});
