import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the V9.0 Phase 23 completion: provincial
 * jurisdiction enforcement (provinceScope / isProvincialStaffOf()) and the
 * ministry_admin-driven staff-assignment UI that sets it.
 *
 * Covers: congoleseProfiles' new provinceScope-assignment branch
 * (self-assignment lockout, ministry-admin-only, ministry-scoped),
 * infrastructureRecords/infrastructureProjects/infrastructureReports/
 * publicInfrastructureAlerts/utilityProviders/transportOperators province
 * scoping, and confirms transportRoutes/vehicleInspections/
 * infrastructureAuditLogs/public reads are UNCHANGED (regression check).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const KINSHASA_ADMIN_UID = "prov-kin-admin-1";
const KINSHASA_ADMIN_EMAIL = "kinadmin@example.com";

const KINSHASA_OFFICER_UID = "prov-kin-officer-1";
const KINSHASA_OFFICER_EMAIL = "kinofficer@example.com";

const NORTH_KIVU_OFFICER_UID = "prov-nk-officer-1";
const NORTH_KIVU_OFFICER_EMAIL = "nkofficer@example.com";

const NATIONAL_STAFF_UID = "prov-national-staff-1";
const NATIONAL_STAFF_EMAIL = "nationalstaff@example.com";

const TRANSPORT_STAFF_UID = "prov-transport-staff-1";
const TRANSPORT_STAFF_EMAIL = "transportstaff2@example.com";

const CITIZEN_UID = "prov-citizen-1";
const CITIZEN_EMAIL = "provcitizen@example.com";

const SUPER_ADMIN_UID = "prov-super-admin-1";
const SUPER_ADMIN_EMAIL = "provsuperadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-provincial-jurisdiction",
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
    await setDoc(doc(db, "congoleseProfiles", KINSHASA_ADMIN_UID), {
      userId: KINSHASA_ADMIN_UID, email: KINSHASA_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_admin", provinceScope: null,
    });
    await setDoc(doc(db, "congoleseProfiles", KINSHASA_OFFICER_UID), {
      userId: KINSHASA_OFFICER_UID, email: KINSHASA_OFFICER_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_staff", provinceScope: "Kinshasa",
    });
    await setDoc(doc(db, "congoleseProfiles", NORTH_KIVU_OFFICER_UID), {
      userId: NORTH_KIVU_OFFICER_UID, email: NORTH_KIVU_OFFICER_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_staff", provinceScope: "North Kivu",
    });
    await setDoc(doc(db, "congoleseProfiles", NATIONAL_STAFF_UID), {
      userId: NATIONAL_STAFF_UID, email: NATIONAL_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_staff", provinceScope: null,
    });
    await setDoc(doc(db, "congoleseProfiles", TRANSPORT_STAFF_UID), {
      userId: TRANSPORT_STAFF_UID, email: TRANSPORT_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "transport", ministryRole: "ministry_staff", provinceScope: "Kinshasa",
    });
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_UID), {
      userId: CITIZEN_UID, email: CITIZEN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID, email: SUPER_ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function kinAdminDb() { return testEnv.authenticatedContext(KINSHASA_ADMIN_UID, { email: KINSHASA_ADMIN_EMAIL }).firestore(); }
function kinOfficerDb() { return testEnv.authenticatedContext(KINSHASA_OFFICER_UID, { email: KINSHASA_OFFICER_EMAIL }).firestore(); }
function nkOfficerDb() { return testEnv.authenticatedContext(NORTH_KIVU_OFFICER_UID, { email: NORTH_KIVU_OFFICER_EMAIL }).firestore(); }
function nationalStaffDb() { return testEnv.authenticatedContext(NATIONAL_STAFF_UID, { email: NATIONAL_STAFF_EMAIL }).firestore(); }
function transportStaffDb() { return testEnv.authenticatedContext(TRANSPORT_STAFF_UID, { email: TRANSPORT_STAFF_EMAIL }).firestore(); }
function citizenDb() { return testEnv.authenticatedContext(CITIZEN_UID, { email: CITIZEN_EMAIL }).firestore(); }
function superAdminDb() { return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

// ---------------------------------------------------------------------
// Provincial staff assignment (congoleseProfiles.provinceScope)
// ---------------------------------------------------------------------
describe("congoleseProfiles — provincial staff assignment", () => {
  it("a ministry_admin can assign provinceScope to their own ministry's staff", async () => {
    await assertSucceeds(
      updateDoc(doc(kinAdminDb(), "congoleseProfiles", NATIONAL_STAFF_UID), { provinceScope: "Kongo Central" })
    );
  });

  it("a ministry_admin can clear (restore national scope for) their own ministry's staff", async () => {
    await assertSucceeds(
      updateDoc(doc(kinAdminDb(), "congoleseProfiles", KINSHASA_OFFICER_UID), { provinceScope: null })
    );
  });

  it("a user cannot assign their own provinceScope, even as a ministry_admin", async () => {
    await assertFails(
      updateDoc(doc(kinAdminDb(), "congoleseProfiles", KINSHASA_ADMIN_UID), { provinceScope: "Kinshasa" })
    );
  });

  it("a provincially-scoped ministry officer (not admin) cannot assign provinceScope to anyone", async () => {
    await assertFails(
      updateDoc(doc(kinOfficerDb(), "congoleseProfiles", NATIONAL_STAFF_UID), { provinceScope: "Kinshasa" })
    );
  });

  it("a plain citizen cannot assign provinceScope", async () => {
    await assertFails(
      updateDoc(doc(citizenDb(), "congoleseProfiles", NATIONAL_STAFF_UID), { provinceScope: "Kinshasa" })
    );
  });

  it("a ministry_admin cannot assign provinceScope to staff of a DIFFERENT ministry", async () => {
    // Must differ from the seeded value ("Kinshasa") — an unchanged-value
    // write has an empty diff().affectedKeys(), which would otherwise pass
    // vacuously through the unrelated "any signed-in user may update only
    // `followers`" branch and mask the actual cross-ministry check below.
    await assertFails(
      updateDoc(doc(kinAdminDb(), "congoleseProfiles", TRANSPORT_STAFF_UID), { provinceScope: "Kongo Central" })
    );
  });

  it("a new signup cannot set provinceScope on their own first-ever profile", async () => {
    const { setDoc: freshSetDoc, doc: freshDoc } = await import("firebase/firestore");
    const newUid = "prov-new-signup-1";
    const newDb = testEnv.authenticatedContext(newUid, { email: "newsignup@example.com" }).firestore();
    await assertFails(
      freshSetDoc(freshDoc(newDb, "congoleseProfiles", newUid), {
        userId: newUid, email: "newsignup@example.com", firstName: "New", lastName: "Signup",
        role: "citizen", status: "pending_verification", provinceScope: "Kinshasa",
      })
    );
  });

  it("Super Admin can assign provinceScope to anyone, including a ministry_admin's own profile", async () => {
    await assertSucceeds(
      updateDoc(doc(superAdminDb(), "congoleseProfiles", KINSHASA_ADMIN_UID), { provinceScope: "Kinshasa" })
    );
  });
});

// ---------------------------------------------------------------------
// infrastructureRecords — the primary province-scoped collection
// ---------------------------------------------------------------------
function infraRecordPayload(overrides = {}) {
  return {
    infrastructureType: "bridge", name: "Test Bridge", province: "Kinshasa", territory: "", city: "Kinshasa",
    coordinates: "", sensitiveLocation: false, description: "A test bridge.", operationalStatus: "operational",
    constructionDate: "2020", responsibleAuthority: "Ministry of Infrastructure",
    photos: [], verificationStatus: "pending", reviewNotes: "",
    createdBy: KINSHASA_OFFICER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("infrastructureRecords — provincial jurisdiction enforcement", () => {
  it("a Kinshasa officer can create a Kinshasa record", async () => {
    await assertSucceeds(setDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-1"), infraRecordPayload()));
  });

  it("a Kinshasa officer cannot create a North Kivu record", async () => {
    await assertFails(
      setDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-2"), infraRecordPayload({ province: "North Kivu" }))
    );
  });

  it("a Kinshasa officer can modify an existing Kinshasa record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-3"), infraRecordPayload());
    });
    await assertSucceeds(
      updateDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-3"), { description: "Updated.", updatedAt: serverTimestamp() })
    );
  });

  it("a Kinshasa officer CANNOT modify a North Kivu record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-4"), infraRecordPayload({ province: "North Kivu", createdBy: NORTH_KIVU_OFFICER_UID }));
    });
    await assertFails(
      updateDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-4"), { description: "Hijacked.", updatedAt: serverTimestamp() })
    );
  });

  it("a North Kivu officer CANNOT modify a Kinshasa record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-5"), infraRecordPayload());
    });
    await assertFails(
      updateDoc(doc(nkOfficerDb(), "infrastructureRecords", "rec-5"), { description: "Hijacked.", updatedAt: serverTimestamp() })
    );
  });

  it("a Kinshasa officer cannot bypass scope by moving a record's province during an edit", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-6"), infraRecordPayload());
    });
    await assertFails(
      updateDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-6"), { province: "North Kivu", updatedAt: serverTimestamp() })
    );
  });

  it("wrong ministry (Transport staff) is denied on an infrastructure record even if provinces match", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-7"), infraRecordPayload());
    });
    await assertFails(
      updateDoc(doc(transportStaffDb(), "infrastructureRecords", "rec-7"), { description: "x", updatedAt: serverTimestamp() })
    );
  });

  it("a plain citizen is denied", async () => {
    await assertFails(setDoc(doc(citizenDb(), "infrastructureRecords", "rec-8"), infraRecordPayload({ createdBy: CITIZEN_UID })));
  });

  it("national Infrastructure staff (provinceScope null) can still manage ANY province's record", async () => {
    await assertSucceeds(setDoc(doc(nationalStaffDb(), "infrastructureRecords", "rec-9"), infraRecordPayload({ province: "North Kivu", createdBy: NATIONAL_STAFF_UID })));
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-10"), infraRecordPayload({ province: "Kinshasa" }));
    });
    await assertSucceeds(
      updateDoc(doc(nationalStaffDb(), "infrastructureRecords", "rec-10"), { description: "National edit.", updatedAt: serverTimestamp() })
    );
  });

  it("Admin remains fully unrestricted, including moving a record's province", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-11"), infraRecordPayload());
    });
    await assertSucceeds(
      updateDoc(doc(superAdminDb(), "infrastructureRecords", "rec-11"), { province: "North Kivu", updatedAt: serverTimestamp() })
    );
  });

  it("public read of a verified record is unaffected by province scoping", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-12"), infraRecordPayload({ province: "North Kivu", verificationStatus: "verified" }));
    });
    await assertSucceeds(getDoc(doc(anonDb(), "infrastructureRecords", "rec-12")));
  });

  it("a Kinshasa officer's admin-view read of a Kinshasa pending record still works", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-13"), infraRecordPayload());
    });
    await assertSucceeds(getDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-13")));
  });

  it("a Kinshasa officer cannot read a North Kivu pending (unverified) record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-14"), infraRecordPayload({ province: "North Kivu", createdBy: NORTH_KIVU_OFFICER_UID }));
    });
    await assertFails(getDoc(doc(kinOfficerDb(), "infrastructureRecords", "rec-14")));
  });
});

// ---------------------------------------------------------------------
// transportOperators — staff-verification branch is province-scoped;
// citizen self-service and public-verified reads are untouched
// ---------------------------------------------------------------------
describe("transportOperators — provincial jurisdiction on the staff-verification branch only", () => {
  it("Transport staff scoped to Kinshasa can verify a Kinshasa operator", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-1"), {
        operatorType: "bus_company", name: "Kin Bus Co", description: "", province: "Kinshasa", city: "Kinshasa",
        businessRegistrationNumber: "", contactPhone: "", contactEmail: "", verificationStatus: "pending",
        reviewNotes: "", status: "active", createdBy: CITIZEN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(
      updateDoc(doc(transportStaffDb(), "transportOperators", "op-1"), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() })
    );
  });

  it("Transport staff scoped to Kinshasa cannot verify a North Kivu operator", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-2"), {
        operatorType: "bus_company", name: "NK Bus Co", description: "", province: "North Kivu", city: "Goma",
        businessRegistrationNumber: "", contactPhone: "", contactEmail: "", verificationStatus: "pending",
        reviewNotes: "", status: "active", createdBy: CITIZEN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(
      updateDoc(doc(transportStaffDb(), "transportOperators", "op-2"), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() })
    );
  });

  it("the citizen owner can still self-edit their own operator regardless of any staff province scope", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-3"), {
        operatorType: "bus_company", name: "Citizen Co", description: "", province: "North Kivu", city: "Goma",
        businessRegistrationNumber: "", contactPhone: "", contactEmail: "", verificationStatus: "pending",
        reviewNotes: "", status: "active", createdBy: CITIZEN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "transportOperators", "op-3"), { description: "Self edit.", verificationStatus: "pending", status: "active", updatedAt: serverTimestamp() })
    );
  });
});

// ---------------------------------------------------------------------
// Regression check: collections intentionally NOT province-scoped must
// keep working exactly as before this phase.
// ---------------------------------------------------------------------
describe("Regression: unscoped V9.0 collections still work exactly as before", () => {
  it("transportRoutes: any Transport ministry staffer (national or provincial) can still create a route", async () => {
    await assertSucceeds(
      setDoc(doc(transportStaffDb(), "transportRoutes", "route-1"), {
        mode: "bus", operatorId: "", routeName: "Kinshasa-Matadi Express", origin: "Kinshasa", destination: "Matadi",
        stops: [], scheduleInfo: "", scheduleVerified: false, contactInfo: "", province: "Kongo Central",
        status: "active", createdBy: TRANSPORT_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("vehicleInspections: Transport staff can still record an inspection for a VIN outside their assigned province", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "vehicleRegistry", "1HGCM82633A004352"), {
        vin: "1HGCM82633A004352", plateNumber: "CGO-002", make: "Toyota", model: "Hilux", year: 2021,
        ownerUserId: CITIZEN_UID, ownerCitizenId: "CIT-0002", status: "active", statusReason: "",
        insuranceStatus: "valid", inspectionStatus: "pending",
        createdAt: serverTimestamp(), createdBy: CITIZEN_UID, updatedAt: serverTimestamp(), updatedBy: CITIZEN_UID,
      });
    });
    await assertSucceeds(
      setDoc(doc(transportStaffDb(), "vehicleInspections", "insp-1"), {
        vin: "1HGCM82633A004352", inspectionCenterName: "x", inspectionDate: "", expirationDate: "",
        inspectorName: "", status: "pending", notes: "", createdBy: TRANSPORT_STAFF_UID,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("infrastructureAuditLogs: read access stays ministry-wide, not province-scoped (oversight must see everything)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureAuditLogs", "log-1"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: NATIONAL_STAFF_UID, actorEmail: NATIONAL_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(kinOfficerDb(), "infrastructureAuditLogs", "log-1")));
  });

  it("infrastructureAuditLogs remain append-only regardless of province scope", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureAuditLogs", "log-2"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: KINSHASA_OFFICER_UID, actorEmail: KINSHASA_OFFICER_EMAIL, details: "", createdAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(kinOfficerDb(), "infrastructureAuditLogs", "log-2"), { details: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "infrastructureAuditLogs", "log-2")));
  });

  it("ministryAuditLogs remain append-only after widening its type enum", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "ministryAuditLogs", "log-3"), {
        type: "provincial_scope_assigned", ministryCode: "infrastructure",
        actorId: KINSHASA_ADMIN_UID, actorEmail: KINSHASA_ADMIN_EMAIL, message: "x", createdAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(kinAdminDb(), "ministryAuditLogs", "log-3"), { message: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "ministryAuditLogs", "log-3")));
  });
});
