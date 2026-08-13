import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Congo Unity Platform V9.0: National
 * Infrastructure, Transportation & Smart Cities Platform.
 *
 * Covers: infrastructureRecords, infrastructureProjects,
 * infrastructureReports + publicInfrastructureAlerts, transportOperators,
 * transportRoutes, vehicleInspections, infrastructureAuditLogs, and the
 * contentReports targetType widening.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "infra-owner-1";
const OWNER_EMAIL = "infraowner@example.com";

const STRANGER_UID = "infra-stranger-1";
const STRANGER_EMAIL = "infrastranger@example.com";

const INFRA_STAFF_UID = "infra-staff-1";
const INFRA_STAFF_EMAIL = "infrastaff@example.com";

const INFRA_ADMIN_UID = "infra-ministry-admin-1";
const INFRA_ADMIN_EMAIL = "infraministryadmin@example.com";

const TRANSPORT_STAFF_UID = "infra-transport-staff-1";
const TRANSPORT_STAFF_EMAIL = "transportstaff@example.com";

const AGRICULTURE_STAFF_UID = "infra-agriculture-staff-1";
const AGRICULTURE_STAFF_EMAIL = "agriculturestaff@example.com";

const SUPER_ADMIN_UID = "infra-super-admin-1";
const SUPER_ADMIN_EMAIL = "infrasuperadmin@example.com";

const VEHICLE_OWNER_UID = "infra-vehicle-owner-1";
const VEHICLE_OWNER_EMAIL = "vehicleowner@example.com";

const VIN = "1HGCM82633A004352";
const BUSINESS_REG_NUMBER = "BRN-2026-000999";
const OWNER_CITIZEN_ID = "CIT-INFRA-0001";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-infrastructure-registry",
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
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", INFRA_STAFF_UID), {
      userId: INFRA_STAFF_UID, email: INFRA_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", INFRA_ADMIN_UID), {
      userId: INFRA_ADMIN_UID, email: INFRA_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "infrastructure", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", TRANSPORT_STAFF_UID), {
      userId: TRANSPORT_STAFF_UID, email: TRANSPORT_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "transport", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", AGRICULTURE_STAFF_UID), {
      userId: AGRICULTURE_STAFF_UID, email: AGRICULTURE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID, email: SUPER_ADMIN_EMAIL, role: "admin", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", VEHICLE_OWNER_UID), {
      userId: VEHICLE_OWNER_UID, email: VEHICLE_OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "vehicleRegistry", VIN), {
      vin: VIN, plateNumber: "CGO-001", make: "Toyota", model: "Hilux", year: 2020,
      ownerUserId: VEHICLE_OWNER_UID, ownerCitizenId: "CIT-0001", status: "active",
      statusReason: "", insuranceStatus: "valid", inspectionStatus: "pending",
      createdAt: serverTimestamp(), createdBy: VEHICLE_OWNER_UID, updatedAt: serverTimestamp(), updatedBy: VEHICLE_OWNER_UID,
    });
    await setDoc(doc(db, "businessRegistry", BUSINESS_REG_NUMBER), {
      registrationNumber: BUSINESS_REG_NUMBER, directoryListingId: "biz-1", ownerUserId: OWNER_UID,
      businessName: "Owner Logistics Ltd.", status: "active", statusReason: "", licenses: [],
      createdAt: serverTimestamp(), createdBy: OWNER_UID, updatedAt: serverTimestamp(), updatedBy: OWNER_UID,
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function infraStaffDb() { return testEnv.authenticatedContext(INFRA_STAFF_UID, { email: INFRA_STAFF_EMAIL }).firestore(); }
function infraAdminDb() { return testEnv.authenticatedContext(INFRA_ADMIN_UID, { email: INFRA_ADMIN_EMAIL }).firestore(); }
function transportStaffDb() { return testEnv.authenticatedContext(TRANSPORT_STAFF_UID, { email: TRANSPORT_STAFF_EMAIL }).firestore(); }
function agricultureStaffDb() { return testEnv.authenticatedContext(AGRICULTURE_STAFF_UID, { email: AGRICULTURE_STAFF_EMAIL }).firestore(); }
function superAdminDb() { return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore(); }
function vehicleOwnerDb() { return testEnv.authenticatedContext(VEHICLE_OWNER_UID, { email: VEHICLE_OWNER_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function infraRecordPayload(overrides = {}) {
  return {
    infrastructureType: "bridge", name: "Test Bridge", province: "Kinshasa", territory: "", city: "Kinshasa",
    coordinates: "", sensitiveLocation: false, description: "A test bridge.", operationalStatus: "operational",
    constructionDate: "2020", responsibleAuthority: "Ministry of Infrastructure",
    photos: [], verificationStatus: "pending", reviewNotes: "",
    createdBy: INFRA_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("infrastructureRecords — ministry-managed registry, not self-service", () => {
  it("Infrastructure ministry staff can create a record", async () => {
    await assertSucceeds(setDoc(doc(infraStaffDb(), "infrastructureRecords", "rec-1"), infraRecordPayload()));
  });

  it("a plain citizen cannot create an infrastructure record", async () => {
    await assertFails(setDoc(doc(ownerDb(), "infrastructureRecords", "rec-2"), infraRecordPayload({ createdBy: OWNER_UID })));
  });

  it("Transport ministry staff (wrong ministry) cannot create an infrastructure record", async () => {
    await assertFails(setDoc(doc(transportStaffDb(), "infrastructureRecords", "rec-3"), infraRecordPayload({ createdBy: TRANSPORT_STAFF_UID })));
  });

  it("a sensitiveLocation record cannot carry non-empty coordinates", async () => {
    await assertFails(
      setDoc(doc(infraStaffDb(), "infrastructureRecords", "rec-4"), infraRecordPayload({ sensitiveLocation: true, coordinates: "-4.3, 15.3" }))
    );
  });

  it("a sensitiveLocation record with empty coordinates is allowed", async () => {
    await assertSucceeds(
      setDoc(doc(infraStaffDb(), "infrastructureRecords", "rec-5"), infraRecordPayload({ sensitiveLocation: true, coordinates: "" }))
    );
  });

  it("an unverified record is hidden from the public but visible to Infrastructure staff", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-6"), infraRecordPayload({ verificationStatus: "pending" }));
    });
    await assertFails(getDoc(doc(strangerDb(), "infrastructureRecords", "rec-6")));
    await assertSucceeds(getDoc(doc(infraStaffDb(), "infrastructureRecords", "rec-6")));
  });

  it("a verified record is publicly readable", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-7"), infraRecordPayload({ verificationStatus: "verified" }));
    });
    await assertSucceeds(getDoc(doc(anonDb(), "infrastructureRecords", "rec-7")));
  });

  it("Super Admin can verify a record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-8"), infraRecordPayload());
    });
    await assertSucceeds(
      updateDoc(doc(superAdminDb(), "infrastructureRecords", "rec-8"), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() })
    );
  });

  it("an Infrastructure ministry_admin (not just ministry_staff) can also verify a record", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureRecords", "rec-9"), infraRecordPayload());
    });
    await assertSucceeds(
      updateDoc(doc(infraAdminDb(), "infrastructureRecords", "rec-9"), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() })
    );
  });
});

function projectPayload(overrides = {}) {
  return {
    name: "Test Road Project", description: "Paving a road.", province: "Kinshasa", territory: "",
    infrastructureType: "road", responsibleAuthority: "Ministry of Infrastructure", contractorName: "",
    startDate: "2026-01-01", expectedCompletionDate: "2026-12-31", actualCompletionDate: "",
    stage: "proposed", budgetAmount: "", budgetAuthorized: false, progressPercentage: 0,
    photos: [], publicUpdates: [], isPrototype: true, published: false,
    createdBy: INFRA_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("infrastructureProjects — public transparency, prototype-marking, budget gating", () => {
  it("Infrastructure ministry staff can create a project", async () => {
    await assertSucceeds(setDoc(doc(infraStaffDb(), "infrastructureProjects", "proj-1"), projectPayload()));
  });

  it("a stranger cannot create a project", async () => {
    await assertFails(setDoc(doc(strangerDb(), "infrastructureProjects", "proj-2"), projectPayload({ createdBy: STRANGER_UID })));
  });

  it("an unpublished project is hidden from the public", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureProjects", "proj-3"), projectPayload({ published: false }));
    });
    await assertFails(getDoc(doc(anonDb(), "infrastructureProjects", "proj-3")));
    await assertSucceeds(getDoc(doc(infraStaffDb(), "infrastructureProjects", "proj-3")));
  });

  it("a published project is publicly readable", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureProjects", "proj-4"), projectPayload({ published: true }));
    });
    await assertSucceeds(getDoc(doc(anonDb(), "infrastructureProjects", "proj-4")));
  });

  it("progressPercentage outside 0-100 is rejected", async () => {
    await assertFails(setDoc(doc(infraStaffDb(), "infrastructureProjects", "proj-5"), projectPayload({ progressPercentage: 150 })));
  });
});

function reportPayload(overrides = {}) {
  return {
    reporterId: OWNER_UID, category: "pothole", province: "Kinshasa", territoryOrCity: "Kinshasa",
    approximateLocation: "Near the market", description: "Big pothole.", photos: [], dateObserved: "2026-08-01",
    severity: "medium", status: "submitted", assignedTo: null, adminMessage: "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("infrastructureReports — private, reporter + Infrastructure ministry only", () => {
  it("a citizen can submit their own report", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "infrastructureReports", "rep-1"), reportPayload()));
  });

  it("a citizen cannot submit a report claiming to be someone else", async () => {
    await assertFails(setDoc(doc(ownerDb(), "infrastructureReports", "rep-2"), reportPayload({ reporterId: STRANGER_UID })));
  });

  it("the reporter can read their own report; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureReports", "rep-3"), reportPayload());
    });
    await assertSucceeds(getDoc(doc(ownerDb(), "infrastructureReports", "rep-3")));
    await assertFails(getDoc(doc(strangerDb(), "infrastructureReports", "rep-3")));
  });

  it("Infrastructure ministry staff can read any report; Transport staff cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureReports", "rep-4"), reportPayload());
    });
    await assertSucceeds(getDoc(doc(infraStaffDb(), "infrastructureReports", "rep-4")));
    await assertFails(getDoc(doc(transportStaffDb(), "infrastructureReports", "rep-4")));
  });

  it("Infrastructure staff can move a report through the workflow", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureReports", "rep-5"), reportPayload());
    });
    await assertSucceeds(
      updateDoc(doc(infraStaffDb(), "infrastructureReports", "rep-5"), { status: "under_review", adminMessage: "Looking into it.", updatedAt: serverTimestamp() })
    );
  });

  it("the reporter cannot self-approve their report into a staff-only status", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureReports", "rep-6"), reportPayload());
    });
    await assertFails(
      updateDoc(doc(ownerDb(), "infrastructureReports", "rep-6"), { status: "resolved", updatedAt: serverTimestamp() })
    );
  });

  it("the reporter can edit their own report while still submitted", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureReports", "rep-7"), reportPayload());
    });
    await assertSucceeds(
      updateDoc(doc(ownerDb(), "infrastructureReports", "rep-7"), { description: "Updated description.", status: "submitted", updatedAt: serverTimestamp() })
    );
  });
});

describe("publicInfrastructureAlerts — public, ministry-authored only", () => {
  it("Infrastructure ministry staff can publish an alert", async () => {
    await assertSucceeds(
      setDoc(doc(infraStaffDb(), "publicInfrastructureAlerts", "alert-1"), {
        category: "flooded_road", title: "Flooding near Central Market", description: "Road impassable.",
        province: "Kinshasa", territory: "", severity: "high", startDate: "2026-08-01", endDate: "",
        safetyGuidance: "Avoid the area.", verifiedBy: INFRA_STAFF_UID, sourceInfrastructureReportId: null,
        status: "active", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a plain citizen cannot publish an alert", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "publicInfrastructureAlerts", "alert-2"), {
        category: "flooded_road", title: "Fake Alert", description: "x", province: "", territory: "",
        severity: "low", startDate: "", endDate: "", safetyGuidance: "", verifiedBy: OWNER_UID,
        sourceInfrastructureReportId: null, status: "active", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("published alerts are publicly readable", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicInfrastructureAlerts", "alert-3"), {
        category: "pothole", title: "x", description: "x", province: "", territory: "", severity: "low",
        startDate: "", endDate: "", safetyGuidance: "", verifiedBy: INFRA_STAFF_UID, sourceInfrastructureReportId: null,
        status: "active", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "publicInfrastructureAlerts", "alert-3")));
  });
});

function operatorPayload(overrides = {}) {
  return {
    operatorType: "bus_company", name: "Test Bus Co", description: "A bus operator.", province: "Kinshasa",
    city: "Kinshasa", businessRegistrationNumber: "", contactPhone: "", contactEmail: "",
    verificationStatus: "pending", reviewNotes: "", status: "active",
    createdBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("transportOperators — self-service registration, Transport ministry verification", () => {
  it("a citizen can register a transport operator", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "transportOperators", "op-1"), operatorPayload()));
  });

  it("a citizen can link a business they own via businessRegistrationNumber", async () => {
    await assertSucceeds(
      setDoc(doc(ownerDb(), "transportOperators", "op-2"), operatorPayload({ businessRegistrationNumber: BUSINESS_REG_NUMBER }))
    );
  });

  it("a citizen cannot link a business they do not own", async () => {
    await assertFails(
      setDoc(doc(strangerDb(), "transportOperators", "op-3"), operatorPayload({ createdBy: STRANGER_UID, businessRegistrationNumber: BUSINESS_REG_NUMBER }))
    );
  });

  it("a citizen cannot self-verify their own operator", async () => {
    await assertFails(setDoc(doc(ownerDb(), "transportOperators", "op-4"), operatorPayload({ verificationStatus: "verified" })));
  });

  it("Transport ministry staff can verify an operator; Infrastructure staff cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-5"), operatorPayload());
    });
    await assertSucceeds(
      updateDoc(doc(transportStaffDb(), "transportOperators", "op-5"), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() })
    );
    await assertFails(
      updateDoc(doc(infraStaffDb(), "transportOperators", "op-5"), { verificationStatus: "rejected", reviewNotes: "", updatedAt: serverTimestamp() })
    );
  });

  it("an unverified operator is hidden from the public but visible to its owner", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-6"), operatorPayload());
    });
    await assertFails(getDoc(doc(strangerDb(), "transportOperators", "op-6")));
    await assertSucceeds(getDoc(doc(ownerDb(), "transportOperators", "op-6")));
  });

  it("the owner can edit content but not self-escalate verificationStatus via a content edit", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportOperators", "op-7"), operatorPayload());
    });
    await assertFails(
      updateDoc(doc(ownerDb(), "transportOperators", "op-7"), { description: "Updated.", verificationStatus: "verified", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(ownerDb(), "transportOperators", "op-7"), { description: "Updated.", verificationStatus: "pending", updatedAt: serverTimestamp() })
    );
  });
});

describe("transportRoutes — Transport-ministry-managed only, not operator self-service", () => {
  it("Transport ministry staff can create a route", async () => {
    await assertSucceeds(
      setDoc(doc(transportStaffDb(), "transportRoutes", "route-1"), {
        mode: "bus", operatorId: "", routeName: "Kinshasa-Matadi Express", origin: "Kinshasa", destination: "Matadi",
        stops: [], scheduleInfo: "Daily at 8am", scheduleVerified: false, contactInfo: "", province: "Kinshasa",
        status: "active", createdBy: TRANSPORT_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an operator (plain citizen) cannot self-publish a route", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "transportRoutes", "route-2"), {
        mode: "bus", operatorId: "", routeName: "Fake Route", origin: "", destination: "",
        stops: [], scheduleInfo: "", scheduleVerified: true, contactInfo: "", province: "",
        status: "active", createdBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a suspended route is hidden from the public", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "transportRoutes", "route-3"), {
        mode: "rail", operatorId: "", routeName: "x", origin: "", destination: "", stops: [], scheduleInfo: "",
        scheduleVerified: false, contactInfo: "", province: "", status: "suspended",
        createdBy: TRANSPORT_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(getDoc(doc(anonDb(), "transportRoutes", "route-3")));
    await assertSucceeds(getDoc(doc(transportStaffDb(), "transportRoutes", "route-3")));
  });
});

describe("vehicleInspections — private between the owner and Transport ministry", () => {
  it("Transport ministry staff can record an inspection against an existing VIN", async () => {
    await assertSucceeds(
      setDoc(doc(transportStaffDb(), "vehicleInspections", "insp-1"), {
        vin: VIN, inspectionCenterName: "Kinshasa Central", inspectionDate: "2026-08-01", expirationDate: "2027-08-01",
        inspectorName: "J. Mbala", status: "passed", notes: "", createdBy: TRANSPORT_STAFF_UID,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a plain citizen cannot record an inspection", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "vehicleInspections", "insp-2"), {
        vin: VIN, inspectionCenterName: "Fake Center", inspectionDate: "", expirationDate: "",
        inspectorName: "", status: "passed", notes: "", createdBy: OWNER_UID,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an inspection referencing a nonexistent VIN is rejected", async () => {
    await assertFails(
      setDoc(doc(transportStaffDb(), "vehicleInspections", "insp-3"), {
        vin: "NONEXISTENT000001", inspectionCenterName: "x", inspectionDate: "", expirationDate: "",
        inspectorName: "", status: "pending", notes: "", createdBy: TRANSPORT_STAFF_UID,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("the vehicle's owner can read their own inspection record; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "vehicleInspections", "insp-4"), {
        vin: VIN, inspectionCenterName: "x", inspectionDate: "", expirationDate: "", inspectorName: "",
        status: "passed", notes: "", createdBy: TRANSPORT_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(vehicleOwnerDb(), "vehicleInspections", "insp-4")));
    await assertFails(getDoc(doc(strangerDb(), "vehicleInspections", "insp-4")));
  });
});

describe("infrastructureAuditLogs — append-only, ministry_staff only", () => {
  it("Infrastructure ministry staff can log an action", async () => {
    await assertSucceeds(
      setDoc(doc(infraStaffDb(), "infrastructureAuditLogs", "log-1"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: INFRA_STAFF_UID, actorEmail: INFRA_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
  });

  it("Transport ministry staff can log an action too (shared collection)", async () => {
    await assertSucceeds(
      setDoc(doc(transportStaffDb(), "infrastructureAuditLogs", "log-2"), {
        action: "transport_operator_verified", targetType: "transportOperator", targetId: "op-1",
        actorId: TRANSPORT_STAFF_UID, actorEmail: TRANSPORT_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
  });

  it("Agriculture ministry staff (unrelated ministry) cannot log an infrastructure audit entry", async () => {
    await assertFails(
      setDoc(doc(agricultureStaffDb(), "infrastructureAuditLogs", "log-3"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: AGRICULTURE_STAFF_UID, actorEmail: AGRICULTURE_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
  });

  it("a plain citizen cannot log an audit entry", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "infrastructureAuditLogs", "log-4"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: OWNER_UID, actorEmail: OWNER_EMAIL, details: "", createdAt: serverTimestamp(),
      })
    );
  });

  it("audit log entries are append-only — no update, no delete", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "infrastructureAuditLogs", "log-5"), {
        action: "infrastructure_verified", targetType: "infrastructureRecord", targetId: "rec-1",
        actorId: INFRA_STAFF_UID, actorEmail: INFRA_STAFF_EMAIL, details: "", createdAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(infraStaffDb(), "infrastructureAuditLogs", "log-5"), { details: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "infrastructureAuditLogs", "log-5")));
  });
});

describe("contentReports — V9.0 targetType widening", () => {
  it("a signed-in user can report an infrastructure record, project, or transport operator", async () => {
    const { addDoc, collection } = await import("firebase/firestore");
    await assertSucceeds(
      addDoc(collection(strangerDb(), "contentReports"), {
        reporterUserId: STRANGER_UID, targetType: "infrastructureRecord", targetId: "rec-1",
        targetTitle: "Fake Record", reason: "Misleading information.", status: "pending", createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      addDoc(collection(strangerDb(), "contentReports"), {
        reporterUserId: STRANGER_UID, targetType: "infrastructureProject", targetId: "proj-1",
        targetTitle: "Fake Project", reason: "Fabricated project.", status: "pending", createdAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      addDoc(collection(strangerDb(), "contentReports"), {
        reporterUserId: STRANGER_UID, targetType: "transportOperator", targetId: "op-1",
        targetTitle: "Fraudulent Operator", reason: "Not a real operator.", status: "pending", createdAt: serverTimestamp(),
      })
    );
  });
});

describe("V9.0 Phase 11: Transport permit service types on serviceApplications", () => {
  it("a citizen can create a draft commercial_transport_permit application", async () => {
    const { addDoc, collection } = await import("firebase/firestore");
    await assertSucceeds(
      addDoc(collection(ownerDb(), "serviceApplications"), {
        applicantUserId: OWNER_UID, applicantEmail: OWNER_EMAIL, serviceType: "commercial_transport_permit",
        citizenId: OWNER_CITIZEN_ID, applicantFullName: "Test Applicant", status: "draft",
        reviewerId: null, reviewedAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("Transport ministry staff can triage a transport-permit application but not a driver_license one", async () => {
    const ids = {};
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const { addDoc, collection } = await import("firebase/firestore");
      const permitRef = await addDoc(collection(context.firestore(), "serviceApplications"), {
        applicantUserId: OWNER_UID, applicantEmail: OWNER_EMAIL, serviceType: "commercial_transport_permit",
        citizenId: "", applicantFullName: "Test Applicant", status: "submitted",
        reviewerId: null, reviewedAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      ids.permit = permitRef.id;
      const driverRef = await addDoc(collection(context.firestore(), "serviceApplications"), {
        applicantUserId: OWNER_UID, applicantEmail: OWNER_EMAIL, serviceType: "driver_license",
        citizenId: "", applicantFullName: "Test Applicant", status: "submitted",
        reviewerId: null, reviewedAt: null, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      ids.driver = driverRef.id;
    });

    await assertSucceeds(
      updateDoc(doc(transportStaffDb(), "serviceApplications", ids.permit), {
        status: "under_review", reviewerId: TRANSPORT_STAFF_UID, reviewedBy: TRANSPORT_STAFF_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      updateDoc(doc(transportStaffDb(), "serviceApplications", ids.driver), {
        status: "under_review", reviewerId: TRANSPORT_STAFF_UID, reviewedBy: TRANSPORT_STAFF_EMAIL, reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});
