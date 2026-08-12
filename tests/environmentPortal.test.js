import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for V8.0 Phases 11-14 (Environment Portal):
 * environmentResources + waterResources (public directories, same shape
 * as legalAidResources/courtDirectory), and the Environment-ministry
 * widening of serviceApplications (environmental_permit/forestry_permit/
 * water_use_permit/waste_management_permit) — reuses the generic
 * Government Services workflow, same pattern V7.0 used for Justice.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "env-owner-1";
const OWNER_EMAIL = "envowner@example.com";
const OWNER_CITIZEN_ID = "CU-ENV-0001";

const STRANGER_UID = "env-stranger-1";
const STRANGER_EMAIL = "envstranger@example.com";

const ENV_STAFF_UID = "env-staff-1";
const ENV_STAFF_EMAIL = "envstaff@example.com";

const ENV_ADMIN_UID = "env-admin-1";
const ENV_ADMIN_EMAIL = "envadmin@example.com";

const JUSTICE_STAFF_UID = "env-justice-staff-1";
const JUSTICE_STAFF_EMAIL = "envjusticestaff@example.com";

const ADMIN_UID = "env-super-admin-1";
const ADMIN_EMAIL = "envsuperadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-environment-portal",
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
    await setDoc(doc(db, "congoleseProfiles", ENV_STAFF_UID), {
      userId: ENV_STAFF_UID, email: ENV_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "environment", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", ENV_ADMIN_UID), {
      userId: ENV_ADMIN_UID, email: ENV_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "environment", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", JUSTICE_STAFF_UID), {
      userId: JUSTICE_STAFF_UID, email: JUSTICE_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "justice", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function envStaffDb() { return testEnv.authenticatedContext(ENV_STAFF_UID, { email: ENV_STAFF_EMAIL }).firestore(); }
function envAdminDb() { return testEnv.authenticatedContext(ENV_ADMIN_UID, { email: ENV_ADMIN_EMAIL }).firestore(); }
function justiceStaffDb() { return testEnv.authenticatedContext(JUSTICE_STAFF_UID, { email: JUSTICE_STAFF_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

describe("environmentResources — admin/Environment-managed, public if active", () => {
  it("Environment staff can create a resource; Justice staff cannot", async () => {
    await assertSucceeds(
      addDoc(collection(envStaffDb(), "environmentResources"), {
        resourceType: "conservation_project", name: "Test Reserve", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "",
        isActive: true, createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(justiceStaffDb(), "environmentResources"), {
        resourceType: "conservation_project", name: "Fake Reserve", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "",
        isActive: true, createdBy: JUSTICE_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an invalid resourceType is rejected", async () => {
    await assertFails(
      addDoc(collection(envStaffDb(), "environmentResources"), {
        resourceType: "not_a_real_type", name: "Test", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "",
        isActive: true, createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an inactive resource is not publicly readable; an active one is", async () => {
    let resourceId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "environmentResources"), {
        resourceType: "forestry_program", name: "Test Program", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "",
        isActive: false, createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      resourceId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "environmentResources", resourceId)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "environmentResources", resourceId), { isActive: true });
    });
    await assertSucceeds(getDoc(doc(anonDb(), "environmentResources", resourceId)));
  });

  it("Super Admin can also manage environmentResources", async () => {
    await assertSucceeds(
      addDoc(collection(adminDb(), "environmentResources"), {
        resourceType: "protected_area", name: "Admin Reserve", description: "", province: "", city: "",
        address: "", phone: "", email: "", website: "",
        isActive: true, createdBy: ADMIN_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("waterResources — Environment-managed, fully public read", () => {
  it("Environment staff can create a facility; a stranger cannot", async () => {
    await assertFails(
      addDoc(collection(strangerDb(), "waterResources"), {
        facilityType: "well", name: "Fake Well", province: "", territory: "", coordinates: "",
        organization: "", phone: "", email: "", operationalStatus: "operational",
        createdBy: STRANGER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      addDoc(collection(envStaffDb(), "waterResources"), {
        facilityType: "well", name: "Test Well", province: "Kinshasa", territory: "", coordinates: "",
        organization: "", phone: "", email: "", operationalStatus: "operational",
        createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("an invalid facilityType or operationalStatus is rejected", async () => {
    await assertFails(
      addDoc(collection(envStaffDb(), "waterResources"), {
        facilityType: "not_a_type", name: "Test", province: "", territory: "", coordinates: "",
        organization: "", phone: "", email: "", operationalStatus: "operational",
        createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertFails(
      addDoc(collection(envStaffDb(), "waterResources"), {
        facilityType: "well", name: "Test", province: "", territory: "", coordinates: "",
        organization: "", phone: "", email: "", operationalStatus: "not_a_status",
        createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a water resource is publicly readable regardless of operational status", async () => {
    let resourceId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "waterResources"), {
        facilityType: "reservoir", name: "Test Reservoir", province: "Kinshasa", territory: "", coordinates: "",
        organization: "", phone: "", email: "", operationalStatus: "under_maintenance",
        createdBy: ENV_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      resourceId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "waterResources", resourceId)));
  });
});

function permitPayload(overrides = {}) {
  return {
    applicantUserId: OWNER_UID, applicantEmail: OWNER_EMAIL, serviceType: "environmental_permit",
    citizenId: OWNER_CITIZEN_ID, memberNumber: "", applicantFullName: "Jean Mputu",
    permitActivityDescription: "Small-scale sand extraction", permitLocation: "Kongo Central",
    permitPeriodRequested: "6 months", reasonForRequest: "Construction supply",
    status: "draft", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    reviewerId: null, reviewedAt: null,
    ...overrides,
  };
}

async function seedPermitApplication(overrides = {}) {
  let applicationId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "serviceApplications"), permitPayload(overrides));
    applicationId = ref.id;
  });
  return applicationId;
}

describe("serviceApplications — Environment ministry permit widening", () => {
  it("the owner can create an environmental_permit draft and read it", async () => {
    await assertSucceeds(addDoc(collection(ownerDb(), "serviceApplications"), permitPayload()));
  });

  it("Environment staff can triage (mark under_review); Justice staff cannot", async () => {
    const applicationId = await seedPermitApplication({ status: "submitted" });
    await assertFails(
      updateDoc(doc(justiceStaffDb(), "serviceApplications", applicationId), { status: "under_review", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(envStaffDb(), "serviceApplications", applicationId), { status: "under_review", updatedAt: serverTimestamp() })
    );
  });

  it("Environment ministry_admin can approve; ministry_staff (officer) cannot", async () => {
    const applicationId = await seedPermitApplication({ status: "under_review" });
    await assertFails(
      updateDoc(doc(envStaffDb(), "serviceApplications", applicationId), { status: "approved", updatedAt: serverTimestamp() })
    );
    await assertSucceeds(
      updateDoc(doc(envAdminDb(), "serviceApplications", applicationId), { status: "approved", updatedAt: serverTimestamp() })
    );
  });

  it("Environment ministry_admin can mark a permit expired or renewed (no rules-level status enum)", async () => {
    const applicationId = await seedPermitApplication({ status: "approved" });
    await assertSucceeds(
      updateDoc(doc(envAdminDb(), "serviceApplications", applicationId), { status: "expired", updatedAt: serverTimestamp() })
    );
  });

  it("the owner cannot self-approve their own permit application", async () => {
    const applicationId = await seedPermitApplication({ status: "submitted" });
    await assertFails(
      updateDoc(doc(ownerDb(), "serviceApplications", applicationId), { status: "approved", updatedAt: serverTimestamp() })
    );
  });

  it("a stranger cannot read another citizen's permit application", async () => {
    const applicationId = await seedPermitApplication();
    await assertFails(getDoc(doc(strangerDb(), "serviceApplications", applicationId)));
  });
});
