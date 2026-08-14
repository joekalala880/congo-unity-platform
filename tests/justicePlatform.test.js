import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";

/**
 * Firebase Emulator tests for Version 7.0 (Justice, Civil Status & Public
 * Safety Platform): the 5 new Justice-scoped serviceApplications types
 * (police_clearance, marriage/death/residence certificates, civil record
 * correction), Justice-ministry review/decision widening on the existing
 * serviceApplications engine, policeClearanceCertificates + their public
 * QR-verification mirror, and the 3 new public reference directories
 * (legalAidResources, courtDirectory, publicSafetyResources).
 *
 * Deliberately does NOT re-test birth_certificate/passport/driver_license
 * behavior already covered by documentWallet.test.js and
 * governmentServicesDashboard.test.js — only the new V7.0 surface area.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "jp-owner-1";
const OWNER_EMAIL = "jpowner@example.com";
const OWNER_CITIZEN_ID = "CU-JP-0001";

const STRANGER_UID = "jp-stranger-1";
const STRANGER_EMAIL = "jpstranger@example.com";
const STRANGER_CITIZEN_ID = "CU-JP-0002";

const JUSTICE_STAFF_UID = "jp-justice-staff-1";
const JUSTICE_STAFF_EMAIL = "justicestaff@example.com";

const JUSTICE_ADMIN_UID = "jp-justice-admin-1";
const JUSTICE_ADMIN_EMAIL = "justiceadmin@example.com";

const HEALTH_STAFF_UID = "jp-health-staff-1";
const HEALTH_STAFF_EMAIL = "healthstaff@example.com";

const ADMIN_UID = "jp-admin-1";
const ADMIN_EMAIL = "admin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-justice-platform",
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
      userId: OWNER_UID, email: OWNER_EMAIL, citizenId: OWNER_CITIZEN_ID, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, citizenId: STRANGER_CITIZEN_ID, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", JUSTICE_STAFF_UID), {
      userId: JUSTICE_STAFF_UID, email: JUSTICE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "justice", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", JUSTICE_ADMIN_UID), {
      userId: JUSTICE_ADMIN_UID, email: JUSTICE_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "justice", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function justiceStaffDb() { return testEnv.authenticatedContext(JUSTICE_STAFF_UID, { email: JUSTICE_STAFF_EMAIL }).firestore(); }
function justiceAdminDb() { return testEnv.authenticatedContext(JUSTICE_ADMIN_UID, { email: JUSTICE_ADMIN_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function policeClearancePayload(overrides = {}) {
  return {
    applicantUserId: OWNER_UID, applicantEmail: OWNER_EMAIL, serviceType: "police_clearance",
    citizenId: OWNER_CITIZEN_ID, memberNumber: "", applicantFullName: "Jean Mputu",
    dateOfBirth: "1990-01-01", placeOfBirth: "Kinshasa", address: "12 Avenue de la Paix",
    reasonForRequest: "Employment", status: "draft",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    reviewerId: null, reviewedAt: null,
    ...overrides,
  };
}

async function seedApplication(overrides = {}) {
  let applicationId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "serviceApplications"), policeClearancePayload(overrides));
    applicationId = ref.id;
  });
  return applicationId;
}

describe("serviceApplications — police_clearance and civil status types, owner access", () => {
  it("the owner can create a police_clearance draft and read it", async () => {
    let applicationId;
    await assertSucceeds(
      addDoc(collection(ownerDb(), "serviceApplications"), policeClearancePayload()).then((ref) => { applicationId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "serviceApplications", applicationId)));
  });

  it("a marriage_certificate application with civil-status fields can be created", async () => {
    await assertSucceeds(
      addDoc(collection(ownerDb(), "serviceApplications"), policeClearancePayload({
        serviceType: "marriage_certificate", spouseFullName: "Marie Kabila",
        marriageDate: "2015-06-01", marriagePlace: "Kinshasa",
      }))
    );
  });

  it("a death_certificate application with relationshipToDeceased can be created", async () => {
    await assertSucceeds(
      addDoc(collection(ownerDb(), "serviceApplications"), policeClearancePayload({
        serviceType: "death_certificate", deceasedFullName: "Joseph Mputu",
        dateOfDeath: "2024-01-01", placeOfDeath: "Kinshasa", relationshipToDeceased: "child",
      }))
    );
  });

  it("a stranger cannot read another citizen's police_clearance application (stranger denied)", async () => {
    const applicationId = await seedApplication({ status: "submitted" });
    await assertFails(getDoc(doc(strangerDb(), "serviceApplications", applicationId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("a stranger cannot edit another citizen's application", async () => {
    const applicationId = await seedApplication({ status: "draft" });
    await assertFails(updateDoc(doc(strangerDb(), "serviceApplications", applicationId), { reasonForRequest: "hacked", updatedAt: serverTimestamp() }));
  });
});

describe("serviceApplications — Justice ministry access, other ministry denied, decision tier", () => {
  it("Justice staff can read and triage (mark under_review) a submitted police_clearance application", async () => {
    const applicationId = await seedApplication({ status: "submitted" });
    await assertSucceeds(getDoc(doc(justiceStaffDb(), "serviceApplications", applicationId)));
    await assertSucceeds(updateDoc(doc(justiceStaffDb(), "serviceApplications", applicationId), {
      status: "under_review", reviewerId: JUSTICE_STAFF_UID, reviewedBy: JUSTICE_STAFF_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("Justice staff (non-admin) CANNOT approve or reject — only triage (approval/rejection permissions)", async () => {
    const applicationId = await seedApplication({ status: "under_review" });
    await assertFails(updateDoc(doc(justiceStaffDb(), "serviceApplications", applicationId), {
      status: "approved", reviewerId: JUSTICE_STAFF_UID, reviewedBy: JUSTICE_STAFF_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("a Justice ministry_admin CAN approve a police_clearance application", async () => {
    const applicationId = await seedApplication({ status: "under_review" });
    await assertSucceeds(updateDoc(doc(justiceAdminDb(), "serviceApplications", applicationId), {
      status: "approved", reviewerId: JUSTICE_ADMIN_UID, reviewedBy: JUSTICE_ADMIN_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      rejectionReason: "", requestMoreInfoMessage: "",
    }));
  });

  it("health ministry staff CANNOT read, triage, or decide a Justice-scoped application (other ministry denied)", async () => {
    const applicationId = await seedApplication({ status: "submitted" });
    await assertFails(getDoc(doc(healthStaffDb(), "serviceApplications", applicationId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertFails(updateDoc(doc(healthStaffDb(), "serviceApplications", applicationId), { status: "under_review", updatedAt: serverTimestamp() }));
  });

  it("Justice staff CANNOT act on a driver_license application (cross-serviceType denial, correctly scoped)", async () => {
    let applicationId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "serviceApplications"), policeClearancePayload({ serviceType: "driver_license" }));
      applicationId = ref.id;
    });
    await assertFails(getDoc(doc(justiceStaffDb(), "serviceApplications", applicationId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
  });

  it("full admin can decide regardless of ministry", async () => {
    const applicationId = await seedApplication({ status: "under_review" });
    await assertSucceeds(updateDoc(doc(adminDb(), "serviceApplications", applicationId), {
      status: "approved", reviewerId: ADMIN_UID, reviewedBy: ADMIN_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      rejectionReason: "", requestMoreInfoMessage: "",
    }));
  });
});

describe("serviceApplications — self-escalation prevention", () => {
  it("the owner cannot approve their own application even if they are also Justice staff/admin", async () => {
    // Seed an application where the OWNER is the Justice admin themself.
    let applicationId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "serviceApplications"), policeClearancePayload({
        applicantUserId: JUSTICE_ADMIN_UID, applicantEmail: JUSTICE_ADMIN_EMAIL, status: "under_review",
      }));
      applicationId = ref.id;
    });
    await assertFails(updateDoc(doc(justiceAdminDb(), "serviceApplications", applicationId), {
      status: "approved", reviewerId: JUSTICE_ADMIN_UID, reviewedBy: JUSTICE_ADMIN_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  });

  it("a citizen cannot set their own application status to approved", async () => {
    const applicationId = await seedApplication({ status: "submitted" });
    await assertFails(updateDoc(doc(ownerDb(), "serviceApplications", applicationId), { status: "approved", updatedAt: serverTimestamp() }));
  });
});

describe("policeClearanceCertificates — issuance and oversight, public verification safe fields", () => {
  it("a Justice admin can issue a certificate; Justice staff (non-admin) cannot", async () => {
    await assertSucceeds(
      setDoc(doc(justiceAdminDb(), "policeClearanceCertificates", "CU-PC-TEST0001"), {
        certificateNumber: "CU-PC-TEST0001", userId: OWNER_UID, citizenId: OWNER_CITIZEN_ID,
        applicationId: "app-1", holderFullName: "Jean Mputu", issueDate: "2026-01-01", expirationDate: "2027-01-01",
        status: "active", createdAt: serverTimestamp(), createdBy: JUSTICE_ADMIN_UID, updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(justiceStaffDb(), "policeClearanceCertificates", "CU-PC-TEST0002"), {
        certificateNumber: "CU-PC-TEST0002", userId: OWNER_UID, citizenId: OWNER_CITIZEN_ID,
        applicationId: "app-2", holderFullName: "Jean Mputu", issueDate: "2026-01-01", expirationDate: "2027-01-01",
        status: "active", createdAt: serverTimestamp(), createdBy: JUSTICE_STAFF_UID, updatedAt: serverTimestamp(),
      })
    );
  });

  it("the public verification mirror only ever contains safe fields (no DOB, address, or reason)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicPoliceClearanceVerifications", "CU-PC-TEST0003"), {
        certificateNumber: "CU-PC-TEST0003", holderFullName: "Jean Mputu",
        issueDate: "2026-01-01", expirationDate: "2027-01-01", status: "active",
      });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "publicPoliceClearanceVerifications", "CU-PC-TEST0003")));

    // Attempting to write a disallowed field (e.g. dateOfBirth) is rejected
    // by the strict keys().hasOnly() allowlist.
    await assertFails(
      updateDoc(doc(justiceAdminDb(), "publicPoliceClearanceVerifications", "CU-PC-TEST0003"), {
        dateOfBirth: "1990-01-01",
      })
    );
  });

  it("a stranger cannot read someone else's private certificate record, but public verification is open to anyone", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "policeClearanceCertificates", "CU-PC-TEST0004"), {
        certificateNumber: "CU-PC-TEST0004", userId: OWNER_UID, citizenId: OWNER_CITIZEN_ID,
        applicationId: "app-4", holderFullName: "Jean Mputu", issueDate: "2026-01-01", expirationDate: "2027-01-01",
        status: "active", createdAt: serverTimestamp(), createdBy: JUSTICE_ADMIN_UID, updatedAt: serverTimestamp(),
      });
      await setDoc(doc(context.firestore(), "publicPoliceClearanceVerifications", "CU-PC-TEST0004"), {
        certificateNumber: "CU-PC-TEST0004", holderFullName: "Jean Mputu",
        issueDate: "2026-01-01", expirationDate: "2027-01-01", status: "active",
      });
    });
    await assertFails(getDoc(doc(strangerDb(), "policeClearanceCertificates", "CU-PC-TEST0004")).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));
    await assertSucceeds(getDoc(doc(ownerDb(), "policeClearanceCertificates", "CU-PC-TEST0004")));
    await assertSucceeds(getDoc(doc(anonDb(), "publicPoliceClearanceVerifications", "CU-PC-TEST0004")));
  });
});

describe("serviceApplicationAuditLogs — append-only immutability (widened for Justice)", () => {
  it("Justice staff can create an audit log entry tied to a Justice application; health staff cannot", async () => {
    const applicationId = await seedApplication({ status: "submitted" });
    await assertSucceeds(
      addDoc(collection(justiceStaffDb(), "serviceApplicationAuditLogs"), {
        type: "review_started", applicationId, userId: OWNER_UID, actorId: JUSTICE_STAFF_UID,
        actorRole: "admin", message: "Marked under review.", createdAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(healthStaffDb(), "serviceApplicationAuditLogs"), {
        type: "review_started", applicationId, userId: OWNER_UID, actorId: HEALTH_STAFF_UID,
        actorRole: "admin", message: "Marked under review.", createdAt: serverTimestamp(),
      })
    );
  });

  it("an audit log entry can never be updated or deleted, even by an admin", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "serviceApplicationAuditLogs"), {
        type: "approval", applicationId: "app-x", userId: OWNER_UID, actorId: JUSTICE_ADMIN_UID,
        actorRole: "admin", message: "Approved.", createdAt: serverTimestamp(),
      });
      logId = ref.id;
    });
    await assertFails(updateDoc(doc(adminDb(), "serviceApplicationAuditLogs", logId), { message: "tampered" }));
    await assertFails(deleteDoc(doc(adminDb(), "serviceApplicationAuditLogs", logId)));
  });
});

describe("Justice public reference directories — admin-managed, public if active", () => {
  it("Justice staff can create a legal aid resource; health staff cannot", async () => {
    await assertSucceeds(
      addDoc(collection(justiceStaffDb(), "legalAidResources"), {
        resourceType: "lawyer", name: "Me. Test Lawyer", description: "", province: "Kinshasa", city: "Kinshasa",
        address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
        isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(healthStaffDb(), "legalAidResources"), {
        resourceType: "lawyer", name: "Fake Lawyer", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
        isActive: true, createdBy: HEALTH_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an inactive court is not publicly readable; an active one is", async () => {
    let courtId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courtDirectory"), {
        courtType: "peace_court", name: "Test Peace Court", province: "Kinshasa", city: "Kinshasa",
        address: "", phone: "", email: "", hearingCalendarInfo: "", hearingCalendarUrl: "",
        isActive: false, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      courtId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "courtDirectory", courtId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); }));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "courtDirectory", courtId), { isActive: true });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "courtDirectory", courtId)));
  });

  // V12.0 Phase 1/5 — the V11.0 report flagged permission-denied on an
  // unauthenticated LIST query (not a single getDoc) against these two
  // collections in the live dev Firebase project. This regression test
  // proves the CURRENT firestore.rules file allows it correctly against
  // the emulator: `resource.data.isActive == true` is the first clause of
  // an `||` chain, so it short-circuits to true for active docs without
  // ever touching request.auth — no rules bug exists in this file. The
  // live project's deployed rules were out of date (rules deployment has
  // been explicitly forbidden every release through V11.0); this test
  // exists so a future rules deploy can be verified against it.
  it("an anonymous LIST query for active legal aid resources and courts succeeds", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await addDoc(collection(context.firestore(), "legalAidResources"), {
        resourceType: "lawyer", name: "Listable Lawyer", description: "", province: "Kinshasa", city: "Kinshasa",
        address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
        isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      await addDoc(collection(context.firestore(), "courtDirectory"), {
        courtType: "peace_court", name: "Listable Court", province: "Kinshasa", city: "Kinshasa",
        address: "", phone: "", email: "", hearingCalendarInfo: "", hearingCalendarUrl: "",
        isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });

    const legalAidSnap = await assertSucceeds(
      getDocs(query(collection(anonDb(), "legalAidResources"), where("isActive", "==", true)))
    );
    const courtSnap = await assertSucceeds(
      getDocs(query(collection(anonDb(), "courtDirectory"), where("isActive", "==", true)))
    );
    if (legalAidSnap.empty || courtSnap.empty) {
      throw new Error("expected at least one active document in each collection");
    }
  });

  it("an invalid public safety facilityType is rejected", async () => {
    await assertFails(
      addDoc(collection(justiceStaffDb(), "publicSafetyResources"), {
        facilityType: "not_a_real_type", name: "Test", province: "", city: "",
        address: "", phone: "", emergencyPhone: "",
        isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("admin can also manage all three directories", async () => {
    await assertSucceeds(
      addDoc(collection(adminDb(), "publicSafetyResources"), {
        facilityType: "police_station", name: "Central Police Station", province: "Kinshasa", city: "Kinshasa",
        address: "", phone: "", emergencyPhone: "112",
        isActive: true, createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});

function selfListingPayload(overrides = {}) {
  return {
    resourceType: "lawyer", name: "Owner Self Listing", description: "", province: "Kinshasa", city: "Kinshasa",
    address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
    isActive: false, ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL,
    submissionStatus: "pending_review", reviewNotes: "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedSelfListing(overrides = {}) {
  let resourceId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "legalAidResources"), selfListingPayload(overrides));
    resourceId = ref.id;
  });
  return resourceId;
}

async function seedUnclaimedListing(overrides = {}) {
  let resourceId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "legalAidResources"), {
      resourceType: "lawyer", name: "Admin-Managed Listing", description: "", province: "Kinshasa", city: "Kinshasa",
      address: "", phone: "", email: "", website: "", servicesOffered: "", feesInfo: "",
      isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    });
    resourceId = ref.id;
  });
  return resourceId;
}

describe("legalAidResources — self-service ownership, self-escalation prevention", () => {
  it("a citizen can self-submit a listing as pending review, not publicly visible", async () => {
    await assertSucceeds(addDoc(collection(ownerDb(), "legalAidResources"), selfListingPayload()));
  });

  it("a citizen cannot self-publish (isActive true) on create", async () => {
    await assertFails(
      addDoc(collection(ownerDb(), "legalAidResources"), selfListingPayload({ isActive: true }))
    );
  });

  it("a citizen cannot self-approve (submissionStatus approved) on create", async () => {
    await assertFails(
      addDoc(collection(ownerDb(), "legalAidResources"), selfListingPayload({ submissionStatus: "approved" }))
    );
  });

  it("owner can read their own pending listing; a stranger cannot", async () => {
    const resourceId = await seedSelfListing();
    await assertSucceeds(getDoc(doc(ownerDb(), "legalAidResources", resourceId)));
    await assertFails(getDoc(doc(strangerDb(), "legalAidResources", resourceId)));
  });

  it("owner can edit content on their own pending listing (resubmit)", async () => {
    const resourceId = await seedSelfListing();
    await assertSucceeds(
      updateDoc(doc(ownerDb(), "legalAidResources", resourceId), {
        description: "Updated description", submissionStatus: "pending_review", updatedAt: serverTimestamp(),
      })
    );
  });

  it("owner cannot self-activate (isActive) on update", async () => {
    const resourceId = await seedSelfListing();
    await assertFails(
      updateDoc(doc(ownerDb(), "legalAidResources", resourceId), { isActive: true, updatedAt: serverTimestamp() })
    );
  });

  it("owner cannot self-approve (submissionStatus) on update", async () => {
    const resourceId = await seedSelfListing();
    await assertFails(
      updateDoc(doc(ownerDb(), "legalAidResources", resourceId), { submissionStatus: "approved", updatedAt: serverTimestamp() })
    );
  });

  it("a stranger cannot edit another citizen's pending listing", async () => {
    const resourceId = await seedSelfListing();
    await assertFails(
      updateDoc(doc(strangerDb(), "legalAidResources", resourceId), { description: "hijacked", updatedAt: serverTimestamp() })
    );
  });

  it("Justice staff can approve a submission (publishes it); health staff cannot", async () => {
    const resourceId = await seedSelfListing();
    await assertFails(
      updateDoc(doc(healthStaffDb(), "legalAidResources", resourceId), {
        submissionStatus: "approved", isActive: true, updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "legalAidResources", resourceId), {
        submissionStatus: "approved", isActive: true, updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(doc(anonDb(), "legalAidResources", resourceId)));
  });

  it("Justice staff can reject a submission with a review note", async () => {
    const resourceId = await seedSelfListing();
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "legalAidResources", resourceId), {
        submissionStatus: "rejected", isActive: false, reviewNotes: "Missing bar registration number.", updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("legalAidResourceClaims — claim flow, self-escalation prevention", () => {
  it("a citizen can request a claim on an unowned active listing", async () => {
    const resourceId = await seedUnclaimedListing();
    await assertSucceeds(
      addDoc(collection(ownerDb(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: OWNER_UID, requestedByEmail: OWNER_EMAIL,
        note: "This is my law practice.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot claim a listing that already has an owner", async () => {
    const resourceId = await seedSelfListing({ isActive: true, submissionStatus: "approved" });
    await assertFails(
      addDoc(collection(strangerDb(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: STRANGER_UID, requestedByEmail: STRANGER_EMAIL,
        note: "I want this one too.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("claimant can read their own claim; a stranger cannot", async () => {
    const resourceId = await seedUnclaimedListing();
    let claimId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: OWNER_UID, requestedByEmail: OWNER_EMAIL,
        note: "Mine.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      claimId = ref.id;
    });
    await assertSucceeds(getDoc(doc(ownerDb(), "legalAidResourceClaims", claimId)));
    await assertFails(getDoc(doc(strangerDb(), "legalAidResourceClaims", claimId)));
  });

  it("claimant cannot self-approve their own claim", async () => {
    const resourceId = await seedUnclaimedListing();
    let claimId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: OWNER_UID, requestedByEmail: OWNER_EMAIL,
        note: "Mine.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      claimId = ref.id;
    });
    await assertFails(
      updateDoc(doc(ownerDb(), "legalAidResourceClaims", claimId), {
        status: "approved", reviewedBy: OWNER_UID, updatedAt: serverTimestamp(),
      })
    );
  });

  it("Justice staff can approve a claim, transferring ownership; health staff cannot", async () => {
    const resourceId = await seedUnclaimedListing();
    let claimId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: OWNER_UID, requestedByEmail: OWNER_EMAIL,
        note: "Mine.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      claimId = ref.id;
    });
    await assertFails(
      updateDoc(doc(healthStaffDb(), "legalAidResourceClaims", claimId), {
        status: "approved", reviewedBy: HEALTH_STAFF_UID, updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "legalAidResourceClaims", claimId), {
        status: "approved", reviewedBy: JUSTICE_STAFF_UID, updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "legalAidResources", resourceId), {
        ownerUserId: OWNER_UID, ownerEmail: OWNER_EMAIL, updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(getDoc(doc(ownerDb(), "legalAidResources", resourceId)));
  });

  it("Justice staff can reject a claim with a review note", async () => {
    const resourceId = await seedUnclaimedListing();
    let claimId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "legalAidResourceClaims"), {
        resourceId, requestedByUid: OWNER_UID, requestedByEmail: OWNER_EMAIL,
        note: "Mine.", status: "pending", reviewedBy: "", reviewNotes: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      claimId = ref.id;
    });
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "legalAidResourceClaims", claimId), {
        status: "rejected", reviewedBy: JUSTICE_STAFF_UID, reviewNotes: "Could not verify identity.", updatedAt: serverTimestamp(),
      })
    );
  });
});

async function seedCourt(overrides = {}) {
  let courtId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "courtDirectory"), {
      courtType: "peace_court", name: "Test Peace Court", province: "Kinshasa", city: "Kinshasa",
      address: "", phone: "", email: "", hearingCalendarInfo: "", hearingCalendarUrl: "",
      isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    });
    courtId = ref.id;
  });
  return courtId;
}

async function seedCourtStaff(courtId, { staffUserId = OWNER_UID, status = "active" } = {}) {
  const staffEntryId = `${courtId}_${staffUserId}`;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "courtStaff", staffEntryId), {
      courtId, staffUserId, staffName: "Court Clerk", staffEmail: OWNER_EMAIL,
      status, addedBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  });
  return staffEntryId;
}

describe("courtStaff — per-court publishing, self-escalation prevention", () => {
  it("Justice staff can assign a citizen as court staff; health staff cannot", async () => {
    const courtId = await seedCourt();
    await assertSucceeds(
      setDoc(doc(justiceStaffDb(), "courtStaff", `${courtId}_${OWNER_UID}`), {
        courtId, staffUserId: OWNER_UID, staffName: "Court Clerk", staffEmail: OWNER_EMAIL,
        status: "active", addedBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      setDoc(doc(healthStaffDb(), "courtStaff", `${courtId}_${STRANGER_UID}`), {
        courtId, staffUserId: STRANGER_UID, staffName: "Fake Clerk", staffEmail: STRANGER_EMAIL,
        status: "active", addedBy: HEALTH_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("assigned active staff can publish hearing-calendar fields for their own court", async () => {
    const courtId = await seedCourt();
    await seedCourtStaff(courtId);
    await assertSucceeds(
      updateDoc(doc(ownerDb(), "courtDirectory", courtId), {
        hearingCalendarInfo: "Civil hearings Tue/Thu 9am-1pm", hearingCalendarUrl: "", updatedAt: serverTimestamp(),
      })
    );
  });

  it("assigned staff cannot change courtType, name, or isActive (self-escalation blocked)", async () => {
    const courtId = await seedCourt();
    await seedCourtStaff(courtId);
    await assertFails(
      updateDoc(doc(ownerDb(), "courtDirectory", courtId), { isActive: false, updatedAt: serverTimestamp() })
    );
    await assertFails(
      updateDoc(doc(ownerDb(), "courtDirectory", courtId), { name: "Hijacked Court", updatedAt: serverTimestamp() })
    );
    await assertFails(
      updateDoc(doc(ownerDb(), "courtDirectory", courtId), { courtType: "supreme_court", updatedAt: serverTimestamp() })
    );
  });

  it("staff assigned to one court cannot publish to a different court", async () => {
    const courtId = await seedCourt();
    const otherCourtId = await seedCourt({ name: "Other Court" });
    await seedCourtStaff(courtId);
    await assertFails(
      updateDoc(doc(ownerDb(), "courtDirectory", otherCourtId), {
        hearingCalendarInfo: "Sneaking in", updatedAt: serverTimestamp(),
      })
    );
  });

  it("a stranger with no assignment cannot publish hearing-calendar fields", async () => {
    const courtId = await seedCourt();
    await assertFails(
      updateDoc(doc(strangerDb(), "courtDirectory", courtId), {
        hearingCalendarInfo: "Not my court", updatedAt: serverTimestamp(),
      })
    );
  });

  it("a deactivated staff member can no longer publish", async () => {
    const courtId = await seedCourt();
    await seedCourtStaff(courtId, { status: "inactive" });
    await assertFails(
      updateDoc(doc(ownerDb(), "courtDirectory", courtId), {
        hearingCalendarInfo: "Should not work", updatedAt: serverTimestamp(),
      })
    );
  });

  it("Justice staff can deactivate a court staff member; health staff cannot", async () => {
    const courtId = await seedCourt();
    const staffEntryId = await seedCourtStaff(courtId);
    await assertFails(
      updateDoc(doc(healthStaffDb(), "courtStaff", staffEntryId), { status: "inactive", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "courtStaff", staffEntryId), { status: "inactive", updatedAt: serverTimestamp() })
    );
  });
});
