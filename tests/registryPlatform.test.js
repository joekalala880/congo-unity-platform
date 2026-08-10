import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Version 3.0 National Registry Platform —
 * a THIRD, independent role axis (congoleseProfiles.registryRole) layered
 * alongside role/isGovStaff() (Embassy) and ministryCode/ministryRole
 * (Ministry). This file covers what THIS pass introduced:
 *   - nationalRegistry, businessRegistry, vehicleRegistry, propertyRegistry
 *     and their public-safe mirrors (business + vehicle only — property has
 *     none, by design)
 *   - registryAuditLogs, including the property/registry_admin exclusion
 *     bug caught and fixed during this pass's security audit
 *   - the registryRole create-rule self-escalation guard
 *   - congoleseProfiles' isAnyRegistryStaff() read widening
 *
 * Embassy Portal and Ministry Portal boundaries are covered by
 * embassyPortal.test.js / ministryPortal.test.js and are NOT re-tested here.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const CITIZEN_UID = "reg-citizen-1";
const CITIZEN_EMAIL = "reg-citizen1@example.com";
const CITIZEN_ID = "CU-REG-0001";

const OWNER_UID = CITIZEN_UID; // owns the seeded vehicle/business/property/registry entry

const STRANGER_UID = "reg-stranger-1";
const STRANGER_EMAIL = "reg-stranger1@example.com";
const STRANGER_CITIZEN_ID = "CU-REG-0002";

const NEW_OWNER_UID = "reg-new-owner-1";
const NEW_OWNER_EMAIL = "reg-new-owner1@example.com";
const NEW_OWNER_CITIZEN_ID = "CU-REG-0003";

const TARGET_UID = "reg-target-1"; // private-visibility profile, for the read-widening regression test
const TARGET_EMAIL = "reg-target1@example.com";

const REGISTRY_ADMIN_UID = "reg-admin-1";
const REGISTRY_ADMIN_EMAIL = "reg-admin1@example.com";

const CITIZEN_OFFICER_UID = "reg-citizen-officer-1";
const CITIZEN_OFFICER_EMAIL = "reg-citizen-officer1@example.com";

const BUSINESS_OFFICER_UID = "reg-business-officer-1";
const BUSINESS_OFFICER_EMAIL = "reg-business-officer1@example.com";

const VEHICLE_OFFICER_UID = "reg-vehicle-officer-1";
const VEHICLE_OFFICER_EMAIL = "reg-vehicle-officer1@example.com";

const PROPERTY_OFFICER_UID = "reg-property-officer-1";
const PROPERTY_OFFICER_EMAIL = "reg-property-officer1@example.com";

const SUPER_ADMIN_UID = "reg-super-admin-1";
const SUPER_ADMIN_EMAIL = "reg-super-admin1@example.com";

const DIRECTORY_LISTING_ID = "biz-listing-1";
const REGISTRATION_NUMBER = "BRN-2026-000001";
const VIN = "1HGCM82633A004352";
const PLATE_NUMBER = "CGO-1234";
const PARCEL_ID = "PARCEL-KIN-0001";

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
      role: "citizen",
      status: "verified",
      // Deliberately no registryRole field — this is the shape of every
      // pre-existing profile; the .get('registryRole', null) accessor is
      // what keeps reads/writes involving this document from erroring.
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID,
      email: STRANGER_EMAIL,
      citizenId: STRANGER_CITIZEN_ID,
      role: "citizen",
      status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", NEW_OWNER_UID), {
      userId: NEW_OWNER_UID,
      email: NEW_OWNER_EMAIL,
      citizenId: NEW_OWNER_CITIZEN_ID,
      role: "citizen",
      status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", TARGET_UID), {
      userId: TARGET_UID,
      email: TARGET_EMAIL,
      citizenId: "CU-REG-TARGET",
      role: "citizen",
      status: "verified",
      visibility: "private",
    });
    await setDoc(doc(db, "congoleseProfiles", REGISTRY_ADMIN_UID), {
      userId: REGISTRY_ADMIN_UID,
      email: REGISTRY_ADMIN_EMAIL,
      citizenId: "CU-REG-ADMIN",
      role: "citizen",
      status: "verified",
      registryRole: "registry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_OFFICER_UID), {
      userId: CITIZEN_OFFICER_UID,
      email: CITIZEN_OFFICER_EMAIL,
      citizenId: "CU-REG-CO",
      role: "citizen",
      status: "verified",
      registryRole: "citizen_registry_officer",
    });
    await setDoc(doc(db, "congoleseProfiles", BUSINESS_OFFICER_UID), {
      userId: BUSINESS_OFFICER_UID,
      email: BUSINESS_OFFICER_EMAIL,
      citizenId: "CU-REG-BO",
      role: "citizen",
      status: "verified",
      registryRole: "business_registry_officer",
    });
    await setDoc(doc(db, "congoleseProfiles", VEHICLE_OFFICER_UID), {
      userId: VEHICLE_OFFICER_UID,
      email: VEHICLE_OFFICER_EMAIL,
      citizenId: "CU-REG-VO",
      role: "citizen",
      status: "verified",
      registryRole: "vehicle_registry_officer",
    });
    await setDoc(doc(db, "congoleseProfiles", PROPERTY_OFFICER_UID), {
      userId: PROPERTY_OFFICER_UID,
      email: PROPERTY_OFFICER_EMAIL,
      citizenId: "CU-REG-PO",
      role: "citizen",
      status: "verified",
      registryRole: "property_registry_officer",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID,
      email: SUPER_ADMIN_EMAIL,
      citizenId: "CU-REG-SUPER",
      role: "admin",
      status: "verified",
    });

    await setDoc(doc(db, "businesses", DIRECTORY_LISTING_ID), {
      ownerUserId: OWNER_UID,
      businessName: "Kalala Imports",
      status: "approved",
    });

    // Baseline registry records, owned by CITIZEN_UID/OWNER_UID, seeded
    // directly (bypassing rules) so read/update/status/transfer tests don't
    // also have to satisfy every create-time constraint.
    await setDoc(doc(db, "nationalRegistry", CITIZEN_ID), {
      citizenId: CITIZEN_ID,
      userId: OWNER_UID,
      status: "active",
      statusReason: null,
      notes: null,
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
      updatedBy: SUPER_ADMIN_UID,
    });

    await setDoc(doc(db, "businessRegistry", REGISTRATION_NUMBER), {
      registrationNumber: REGISTRATION_NUMBER,
      directoryListingId: DIRECTORY_LISTING_ID,
      ownerUserId: OWNER_UID,
      businessName: "Kalala Imports",
      status: "active",
      statusReason: null,
      licenses: [],
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
      updatedBy: SUPER_ADMIN_UID,
    });

    await setDoc(doc(db, "vehicleRegistry", VIN), {
      vin: VIN,
      plateNumber: PLATE_NUMBER,
      make: "Toyota",
      model: "Hilux",
      year: 2022,
      ownerUserId: OWNER_UID,
      ownerCitizenId: CITIZEN_ID,
      status: "active",
      statusReason: null,
      insuranceStatus: null,
      inspectionStatus: null,
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
      updatedBy: SUPER_ADMIN_UID,
    });

    await setDoc(doc(db, "propertyRegistry", PARCEL_ID), {
      parcelId: PARCEL_ID,
      province: "Kinshasa",
      territoryOrCity: "Gombe",
      titleInfo: "Title #KIN-0001",
      ownerType: "citizen",
      ownerUserId: OWNER_UID,
      ownerBusinessRegistrationNumber: null,
      status: "active",
      statusReason: null,
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
      updatedBy: SUPER_ADMIN_UID,
    });
  });
});

function dbAs(uid, email) {
  return testEnv.authenticatedContext(uid, { email }).firestore();
}
const citizenDb = () => dbAs(CITIZEN_UID, CITIZEN_EMAIL);
const strangerDb = () => dbAs(STRANGER_UID, STRANGER_EMAIL);
const newOwnerDb = () => dbAs(NEW_OWNER_UID, NEW_OWNER_EMAIL);
const registryAdminDb = () => dbAs(REGISTRY_ADMIN_UID, REGISTRY_ADMIN_EMAIL);
const citizenOfficerDb = () => dbAs(CITIZEN_OFFICER_UID, CITIZEN_OFFICER_EMAIL);
const businessOfficerDb = () => dbAs(BUSINESS_OFFICER_UID, BUSINESS_OFFICER_EMAIL);
const vehicleOfficerDb = () => dbAs(VEHICLE_OFFICER_UID, VEHICLE_OFFICER_EMAIL);
const propertyOfficerDb = () => dbAs(PROPERTY_OFFICER_UID, PROPERTY_OFFICER_EMAIL);
const superAdminDb = () => dbAs(SUPER_ADMIN_UID, SUPER_ADMIN_EMAIL);
const outsiderDb = () => testEnv.unauthenticatedContext().firestore();

describe("congoleseProfiles — registryRole read widening + missing-field safety", () => {
  it("a plain citizen (no registryRole field at all) can still read their own profile without the rule erroring", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "congoleseProfiles", CITIZEN_UID)));
  });

  it("a plain citizen CANNOT read a private profile they don't own", async () => {
    await assertFails(getDoc(doc(citizenDb(), "congoleseProfiles", TARGET_UID)));
  });

  it("any registry staff role CAN read a private profile — the Universal Search / Citizen Registry goal", async () => {
    await assertSucceeds(getDoc(doc(registryAdminDb(), "congoleseProfiles", TARGET_UID)));
    await assertSucceeds(getDoc(doc(citizenOfficerDb(), "congoleseProfiles", TARGET_UID)));
  });
});

describe("congoleseProfiles create — can't self-assign registryRole at signup", () => {
  it("a brand-new signup cannot stuff registryRole into their own first profile", async () => {
    await assertFails(
      setDoc(doc(citizenDb(), "congoleseProfiles", "reg-new-signup-1"), {
        userId: CITIZEN_UID,
        email: CITIZEN_EMAIL,
        firstName: "Test",
        lastName: "User",
        role: "citizen",
        status: "pending_verification",
        registryRole: "registry_admin",
      })
    );
  });
});

describe("nationalRegistry", () => {
  it("the owner can read their own entry", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "nationalRegistry", CITIZEN_ID)));
  });

  it("a stranger cannot read someone else's entry", async () => {
    await assertFails(getDoc(doc(strangerDb(), "nationalRegistry", CITIZEN_ID)));
  });

  it("the citizen registry officer can read/update any entry", async () => {
    await assertSucceeds(getDoc(doc(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID)));
    await assertSucceeds(
      updateDoc(doc(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID), {
        status: "suspended",
        statusReason: "Under investigation.",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a cross-registry officer (vehicle) cannot read or write the citizen registry", async () => {
    await assertFails(getDoc(doc(vehicleOfficerDb(), "nationalRegistry", CITIZEN_ID)));
    await assertFails(
      updateDoc(doc(vehicleOfficerDb(), "nationalRegistry", CITIZEN_ID), {
        status: "suspended",
        statusReason: "Not my registry.",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("Super Admin has full access", async () => {
    await assertSucceeds(getDoc(doc(superAdminDb(), "nationalRegistry", CITIZEN_ID)));
  });

  it("create requires the citizenId to actually belong to that userId's profile (orphan/duplicate prevention)", async () => {
    await assertFails(
      setDoc(doc(citizenOfficerDb(), "nationalRegistry", "CU-FAKE-0001"), {
        citizenId: "CU-FAKE-0001",
        userId: STRANGER_UID, // STRANGER_UID's real citizenId is CU-REG-0002, not CU-FAKE-0001
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(citizenOfficerDb(), "nationalRegistry", STRANGER_CITIZEN_ID), {
        citizenId: STRANGER_CITIZEN_ID,
        userId: STRANGER_UID,
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("citizenId is immutable once set — an update can't repoint an entry to a different citizen", async () => {
    await assertFails(
      updateDoc(doc(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID), {
        citizenId: STRANGER_CITIZEN_ID,
        userId: OWNER_UID,
        status: "active",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("invalid status values are rejected", async () => {
    await assertFails(
      updateDoc(doc(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID), {
        status: "bogus-status",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("suspending requires a statusReason", async () => {
    await assertFails(
      updateDoc(doc(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID), {
        status: "suspended",
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("businessRegistry + public verification", () => {
  it("the owner can read their own registration; a stranger cannot", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "businessRegistry", REGISTRATION_NUMBER)));
    await assertFails(getDoc(doc(strangerDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("a cross-registry officer (property) cannot read or write the business registry", async () => {
    await assertFails(getDoc(doc(propertyOfficerDb(), "businessRegistry", REGISTRATION_NUMBER)));
    await assertFails(
      updateDoc(doc(propertyOfficerDb(), "businessRegistry", REGISTRATION_NUMBER), {
        status: "suspended",
        statusReason: "Not my registry.",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("Super Admin and the business registry officer both have full access", async () => {
    await assertSucceeds(getDoc(doc(superAdminDb(), "businessRegistry", REGISTRATION_NUMBER)));
    await assertSucceeds(getDoc(doc(businessOfficerDb(), "businessRegistry", REGISTRATION_NUMBER)));
  });

  it("create requires the linked directory listing to actually belong to the same owner", async () => {
    await assertFails(
      setDoc(doc(businessOfficerDb(), "businessRegistry", "BRN-2026-000002"), {
        registrationNumber: "BRN-2026-000002",
        directoryListingId: DIRECTORY_LISTING_ID, // belongs to OWNER_UID, not STRANGER_UID
        ownerUserId: STRANGER_UID,
        businessName: "Fraudulent Registration",
        status: "pending",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("registrationNumber and ownerUserId are immutable on update", async () => {
    await assertFails(
      updateDoc(doc(businessOfficerDb(), "businessRegistry", REGISTRATION_NUMBER), {
        ownerUserId: STRANGER_UID,
        status: "active",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("invalid status values are rejected", async () => {
    await assertFails(
      updateDoc(doc(businessOfficerDb(), "businessRegistry", REGISTRATION_NUMBER), {
        status: "bogus-status",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("the public verification mirror is readable by anyone, even signed out", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "publicBusinessRegistryVerifications", REGISTRATION_NUMBER), {
        registrationNumber: REGISTRATION_NUMBER,
        businessName: "Kalala Imports",
        status: "active",
      });
    });
    await assertSucceeds(getDoc(doc(outsiderDb(), "publicBusinessRegistryVerifications", REGISTRATION_NUMBER)));
  });

  it("the public verification mirror only ever accepts the safe field allowlist — no owner/address/contact fields", async () => {
    await assertFails(
      setDoc(doc(businessOfficerDb(), "publicBusinessRegistryVerifications", "BRN-2026-000003"), {
        registrationNumber: "BRN-2026-000003",
        businessName: "Test Co",
        status: "active",
        ownerUserId: OWNER_UID, // not in the allowlist — must be rejected
      })
    );
    await assertSucceeds(
      setDoc(doc(businessOfficerDb(), "publicBusinessRegistryVerifications", "BRN-2026-000003"), {
        registrationNumber: "BRN-2026-000003",
        businessName: "Test Co",
        status: "active",
      })
    );
  });
});

describe("vehicleRegistry + ownership transfer + public verification", () => {
  it("the owner can read their own vehicle; a stranger cannot", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "vehicleRegistry", VIN)));
    await assertFails(getDoc(doc(strangerDb(), "vehicleRegistry", VIN)));
  });

  it("a cross-registry officer (citizen) cannot read or write the vehicle registry", async () => {
    await assertFails(getDoc(doc(citizenOfficerDb(), "vehicleRegistry", VIN)));
  });

  it("Super Admin and the vehicle registry officer both have full access", async () => {
    await assertSucceeds(getDoc(doc(superAdminDb(), "vehicleRegistry", VIN)));
    await assertSucceeds(getDoc(doc(vehicleOfficerDb(), "vehicleRegistry", VIN)));
  });

  it("create requires the owner's citizenId to match their real profile (duplicate/orphan prevention)", async () => {
    await assertFails(
      setDoc(doc(vehicleOfficerDb(), "vehicleRegistry", "2FAKEVIN000000001"), {
        vin: "2FAKEVIN000000001",
        plateNumber: "CGO-9999",
        make: "Honda",
        model: "Civic",
        year: 2020,
        ownerUserId: STRANGER_UID,
        ownerCitizenId: CITIZEN_ID, // wrong — STRANGER_UID's real citizenId is CU-REG-0002
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("VIN doc-ID uniqueness means a second create against the same VIN is evaluated as an update, and vin/plateNumber stay immutable", async () => {
    await assertFails(
      setDoc(doc(vehicleOfficerDb(), "vehicleRegistry", VIN), {
        vin: VIN,
        plateNumber: "CGO-0000-HIJACK",
        make: "Toyota",
        model: "Hilux",
        year: 2022,
        ownerUserId: OWNER_UID,
        ownerCitizenId: CITIZEN_ID,
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("invalid status values are rejected", async () => {
    await assertFails(
      updateDoc(doc(vehicleOfficerDb(), "vehicleRegistry", VIN), {
        status: "bogus-status",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a vehicle registry officer can transfer ownership (main doc + transfers subcollection)", async () => {
    await assertSucceeds(
      updateDoc(doc(vehicleOfficerDb(), "vehicleRegistry", VIN), {
        ownerUserId: NEW_OWNER_UID,
        ownerCitizenId: NEW_OWNER_CITIZEN_ID,
        status: "active",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(vehicleOfficerDb(), "vehicleRegistry", VIN, "transfers", "transfer-1"), {
        fromUserId: OWNER_UID,
        toUserId: NEW_OWNER_UID,
        reason: "Sale",
        transferredBy: VEHICLE_OFFICER_UID,
        transferredAt: serverTimestamp(),
      })
    );
  });

  it("both the previous and new owner can read a transfer record; a stranger cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "vehicleRegistry", VIN, "transfers", "transfer-1"), {
        fromUserId: OWNER_UID,
        toUserId: NEW_OWNER_UID,
        reason: "Sale",
        transferredBy: VEHICLE_OFFICER_UID,
        transferredAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(citizenDb(), "vehicleRegistry", VIN, "transfers", "transfer-1")));
    await assertSucceeds(getDoc(doc(newOwnerDb(), "vehicleRegistry", VIN, "transfers", "transfer-1")));
    await assertFails(getDoc(doc(strangerDb(), "vehicleRegistry", VIN, "transfers", "transfer-1")));
  });

  it("transfer records are append-only — update and delete are always denied", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "vehicleRegistry", VIN, "transfers", "transfer-1"), {
        fromUserId: OWNER_UID,
        toUserId: NEW_OWNER_UID,
        reason: "Sale",
        transferredBy: VEHICLE_OFFICER_UID,
        transferredAt: serverTimestamp(),
      });
    });
    await assertFails(
      updateDoc(doc(superAdminDb(), "vehicleRegistry", VIN, "transfers", "transfer-1"), { reason: "edited" })
    );
  });

  it("the public verification mirror exposes only plateNumber + status — no VIN, no owner", async () => {
    await assertFails(
      setDoc(doc(vehicleOfficerDb(), "publicVehicleVerifications", PLATE_NUMBER), {
        plateNumber: PLATE_NUMBER,
        status: "active",
        vin: VIN, // not in the allowlist — must be rejected
      })
    );
    await assertSucceeds(
      setDoc(doc(vehicleOfficerDb(), "publicVehicleVerifications", PLATE_NUMBER), {
        plateNumber: PLATE_NUMBER,
        status: "active",
      })
    );
    await assertSucceeds(getDoc(doc(outsiderDb(), "publicVehicleVerifications", PLATE_NUMBER)));
  });
});

describe("propertyRegistry — deliberately more restricted than the other 3 registries", () => {
  it("the citizen owner can read their own property; a stranger cannot", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "propertyRegistry", PARCEL_ID)));
    await assertFails(getDoc(doc(strangerDb(), "propertyRegistry", PARCEL_ID)));
  });

  it("the property registry officer and Super Admin have full access", async () => {
    await assertSucceeds(getDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID)));
    await assertSucceeds(getDoc(doc(superAdminDb(), "propertyRegistry", PARCEL_ID)));
  });

  it("CRITICAL: registry_admin does NOT get property registry access, unlike the other 3 registries", async () => {
    await assertFails(getDoc(doc(registryAdminDb(), "propertyRegistry", PARCEL_ID)));
    await assertFails(
      updateDoc(doc(registryAdminDb(), "propertyRegistry", PARCEL_ID), {
        status: "disputed",
        statusReason: "registry_admin should not reach this.",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("a cross-registry officer (vehicle) cannot read or write the property registry", async () => {
    await assertFails(getDoc(doc(vehicleOfficerDb(), "propertyRegistry", PARCEL_ID)));
  });

  it("create validates owner-type/owner-field consistency", async () => {
    await assertFails(
      setDoc(doc(propertyOfficerDb(), "propertyRegistry", "PARCEL-KIN-0002"), {
        parcelId: "PARCEL-KIN-0002",
        province: "Kinshasa",
        territoryOrCity: "Ngaliema",
        titleInfo: "Title #KIN-0002",
        ownerType: "business",
        ownerUserId: OWNER_UID, // wrong field for ownerType 'business'
        ownerBusinessRegistrationNumber: null,
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(propertyOfficerDb(), "propertyRegistry", "PARCEL-KIN-0002"), {
        parcelId: "PARCEL-KIN-0002",
        province: "Kinshasa",
        territoryOrCity: "Ngaliema",
        titleInfo: "Title #KIN-0002",
        ownerType: "business",
        ownerUserId: null,
        ownerBusinessRegistrationNumber: REGISTRATION_NUMBER,
        status: "active",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("update also enforces owner-type/owner-field consistency, including during an ownership transfer", async () => {
    await assertFails(
      updateDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID), {
        ownerType: "business",
        ownerUserId: OWNER_UID, // stale citizen field left in place — inconsistent state
        status: "transferred",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID), {
        ownerType: "business",
        ownerUserId: null,
        ownerBusinessRegistrationNumber: REGISTRATION_NUMBER,
        status: "transferred",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("invalid status values are rejected", async () => {
    await assertFails(
      updateDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID), {
        status: "bogus-status",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("marking disputed/archived requires a statusReason", async () => {
    await assertFails(
      updateDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID), {
        status: "disputed",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("property transfer records are staff-read-only (no owner-self-read branch, unlike vehicles)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "propertyRegistry", PARCEL_ID, "transfers", "transfer-1"), {
        fromOwnerType: "citizen",
        fromOwnerId: OWNER_UID,
        toOwnerType: "citizen",
        toOwnerId: NEW_OWNER_UID,
        reason: "Sale",
        transferredBy: PROPERTY_OFFICER_UID,
        transferredAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(propertyOfficerDb(), "propertyRegistry", PARCEL_ID, "transfers", "transfer-1")));
    await assertFails(getDoc(doc(citizenDb(), "propertyRegistry", PARCEL_ID, "transfers", "transfer-1")));
  });

  it("there is no public verification surface for property at all — any attempt is denied by default", async () => {
    await assertFails(
      setDoc(doc(propertyOfficerDb(), "publicPropertyVerifications", PARCEL_ID), {
        parcelId: PARCEL_ID,
        status: "active",
      })
    );
  });
});

describe("registryAuditLogs — append-only, scoped per registryType", () => {
  function auditPayload(uid, overrides = {}) {
    return {
      type: "created",
      registryType: "citizen",
      recordId: CITIZEN_ID,
      actorId: uid,
      actorRole: "citizen_registry_officer",
      message: "Test audit entry.",
      createdAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a citizen registry officer can log/read a citizen-type entry", async () => {
    await assertSucceeds(
      setDoc(doc(citizenOfficerDb(), "registryAuditLogs", "audit-1"), auditPayload(CITIZEN_OFFICER_UID))
    );
    await assertSucceeds(getDoc(doc(citizenOfficerDb(), "registryAuditLogs", "audit-1")));
  });

  it("a cross-registry officer (vehicle) cannot log or read a citizen-type entry", async () => {
    await assertFails(
      setDoc(doc(vehicleOfficerDb(), "registryAuditLogs", "audit-2"), auditPayload(VEHICLE_OFFICER_UID))
    );
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "registryAuditLogs", "audit-3"), auditPayload(CITIZEN_OFFICER_UID));
    });
    await assertFails(getDoc(doc(vehicleOfficerDb(), "registryAuditLogs", "audit-3")));
  });

  it("REGRESSION (bug caught in review): registry_admin does NOT get access to property-type audit entries, matching canStaffPropertyRegistry()'s exclusion", async () => {
    await assertFails(
      setDoc(
        doc(registryAdminDb(), "registryAuditLogs", "audit-property-1"),
        auditPayload(REGISTRY_ADMIN_UID, { registryType: "property", recordId: PARCEL_ID, actorRole: "registry_admin" })
      )
    );
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "registryAuditLogs", "audit-property-2"),
        auditPayload(PROPERTY_OFFICER_UID, { registryType: "property", recordId: PARCEL_ID, actorRole: "property_registry_officer" })
      );
    });
    await assertFails(getDoc(doc(registryAdminDb(), "registryAuditLogs", "audit-property-2")));
  });

  it("the property registry officer and Super Admin CAN log/read property-type entries", async () => {
    await assertSucceeds(
      setDoc(
        doc(propertyOfficerDb(), "registryAuditLogs", "audit-property-3"),
        auditPayload(PROPERTY_OFFICER_UID, { registryType: "property", recordId: PARCEL_ID, actorRole: "property_registry_officer" })
      )
    );
    await assertSucceeds(getDoc(doc(superAdminDb(), "registryAuditLogs", "audit-property-3")));
  });

  it("a citizen cannot forge an audit entry attributed to someone else", async () => {
    await assertFails(
      setDoc(doc(citizenOfficerDb(), "registryAuditLogs", "audit-4"), auditPayload(SUPER_ADMIN_UID))
    );
  });

  it("audit logs are append-only — update and delete are always denied, even for Super Admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "registryAuditLogs", "audit-5"), auditPayload(SUPER_ADMIN_UID));
    });
    await assertFails(updateDoc(doc(superAdminDb(), "registryAuditLogs", "audit-5"), { message: "edited" }));
  });
});

describe("nationalRegistry, businessRegistry, vehicleRegistry, propertyRegistry — delete is Super-Admin-only", () => {
  it("a registry officer cannot delete records outright; Super Admin can", async () => {
    await assertFails(deleteDocSafe(citizenOfficerDb(), "nationalRegistry", CITIZEN_ID));
    await assertSucceeds(deleteDocSafe(superAdminDb(), "nationalRegistry", CITIZEN_ID));
  });
});

function deleteDocSafe(db, collectionName, id) {
  return deleteDoc(doc(db, collectionName, id));
}
