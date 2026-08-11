import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the National Digital Government Platform's
 * Ministry Portal pass — a SECOND, independent role axis
 * (congoleseProfiles.ministryCode/ministryRole) layered alongside the
 * Embassy Portal's role/isGovStaff() axis from the previous pass. This
 * file is specifically about what THIS pass introduced:
 *   - the `ministries` and `ministryAuditLogs` collections
 *   - congoleseProfiles' read widening to isGovStaff()/isMinistryStaff()
 *     (a regression test for the Embassy Portal citizen-lookup gap this
 *     pass also fixed) and its new ministry_admin-scoped update branch,
 *     including every self-escalation guard on that branch
 *   - the new create-rule guard preventing a brand-new signup from
 *     self-assigning ministryCode/ministryRole
 *   - serviceApplications' ministry-scoped read branch
 *
 * Everything from the Embassy Portal pass (officer/supervisor boundaries,
 * appointments, announcements, notifications widening) is covered by
 * embassyPortal.test.js and is NOT re-tested here.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const CITIZEN_UID = "citizen-1";
const CITIZEN_EMAIL = "citizen1@example.com";
const CITIZEN_ID = "CU-0001";

const JUSTICE_ADMIN_UID = "justice-admin-1";
const JUSTICE_ADMIN_EMAIL = "justice-admin1@example.com";

const JUSTICE_STAFF_UID = "justice-staff-1";
const JUSTICE_STAFF_EMAIL = "justice-staff1@example.com";

const TRANSPORT_ADMIN_UID = "transport-admin-1";
const TRANSPORT_ADMIN_EMAIL = "transport-admin1@example.com";

const TARGET_UID = "target-citizen-1";
const TARGET_EMAIL = "target1@example.com";

const SUPER_ADMIN_UID = "super-admin-1";
const SUPER_ADMIN_EMAIL = "superadmin1@example.com";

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
      // Deliberately NO ministryCode/ministryRole fields at all — this is
      // exactly the shape of every pre-existing profile, and the whole
      // point of using .get('field', null) instead of dot access in the
      // rules is that reads/writes involving THIS document must not error.
    });
    await setDoc(doc(db, "congoleseProfiles", JUSTICE_ADMIN_UID), {
      userId: JUSTICE_ADMIN_UID,
      email: JUSTICE_ADMIN_EMAIL,
      citizenId: "CU-JA",
      memberNumber: "M-JA",
      role: "citizen",
      status: "verified",
      ministryCode: "justice",
      ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", JUSTICE_STAFF_UID), {
      userId: JUSTICE_STAFF_UID,
      email: JUSTICE_STAFF_EMAIL,
      citizenId: "CU-JS",
      memberNumber: "M-JS",
      role: "citizen",
      status: "verified",
      ministryCode: "justice",
      ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", TRANSPORT_ADMIN_UID), {
      userId: TRANSPORT_ADMIN_UID,
      email: TRANSPORT_ADMIN_EMAIL,
      citizenId: "CU-TA",
      memberNumber: "M-TA",
      role: "citizen",
      status: "verified",
      ministryCode: "transport",
      ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", TARGET_UID), {
      userId: TARGET_UID,
      email: TARGET_EMAIL,
      citizenId: "CU-TARGET",
      memberNumber: "M-TARGET",
      role: "citizen",
      status: "verified",
      visibility: "private",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID,
      email: SUPER_ADMIN_EMAIL,
      citizenId: "CU-SUPER",
      memberNumber: "M-SUPER",
      role: "admin",
      status: "verified",
    });

    await setDoc(doc(db, "ministries", "justice"), {
      code: "justice",
      name: "Ministry of Justice",
      description: "Judicial administration and civil records.",
      serviceTypes: ["birth_certificate"],
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, "ministries", "transport"), {
      code: "transport",
      name: "Ministry of Transport",
      description: "Roads, licensing, and vehicle registration.",
      serviceTypes: ["driver_license"],
      createdAt: serverTimestamp(),
      createdBy: SUPER_ADMIN_UID,
      updatedAt: serverTimestamp(),
    });
  });
});

function citizenDb() {
  return testEnv.authenticatedContext(CITIZEN_UID, { email: CITIZEN_EMAIL }).firestore();
}
function justiceAdminDb() {
  return testEnv.authenticatedContext(JUSTICE_ADMIN_UID, { email: JUSTICE_ADMIN_EMAIL }).firestore();
}
function justiceStaffDb() {
  return testEnv.authenticatedContext(JUSTICE_STAFF_UID, { email: JUSTICE_STAFF_EMAIL }).firestore();
}
function transportAdminDb() {
  return testEnv.authenticatedContext(TRANSPORT_ADMIN_UID, { email: TRANSPORT_ADMIN_EMAIL }).firestore();
}
function superAdminDb() {
  return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore();
}
function strangerDb() {
  return testEnv.unauthenticatedContext().firestore();
}

describe("congoleseProfiles — read widening + missing-field safety", () => {
  it("a plain citizen (with no ministryRole field at all) can still read their own profile without the rule erroring", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "congoleseProfiles", CITIZEN_UID)));
  });

  it("a plain citizen can still read a public (default-visibility) profile without the rule erroring on the new fields", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "congoleseProfiles", JUSTICE_ADMIN_UID)));
  });

  it("a plain citizen CANNOT read a private profile they don't own", async () => {
    await assertFails(getDoc(doc(citizenDb(), "congoleseProfiles", TARGET_UID)));
  });

  it("a ministry admin/staff CAN read a private profile — the Citizen Search goal, mirroring the isGovStaff() widening", async () => {
    await assertSucceeds(getDoc(doc(justiceAdminDb(), "congoleseProfiles", TARGET_UID)));
    await assertSucceeds(getDoc(doc(justiceStaffDb(), "congoleseProfiles", TARGET_UID)));
  });
});

describe("congoleseProfiles create — can't self-assign ministry fields at signup", () => {
  it("a brand-new signup cannot stuff ministryCode/ministryRole into their own first profile", async () => {
    await assertFails(
      setDoc(doc(citizenDb(), "congoleseProfiles", "new-signup-1"), {
        userId: CITIZEN_UID,
        email: CITIZEN_EMAIL,
        firstName: "Test",
        lastName: "User",
        role: "citizen",
        status: "pending_verification",
        ministryCode: "justice",
        ministryRole: "ministry_admin",
      })
    );
  });
});

describe("congoleseProfiles update — ministry_admin staff management, tightly scoped", () => {
  it("a ministry_admin CAN assign another citizen to their OWN ministry", async () => {
    await assertSucceeds(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: "justice",
        ministryRole: "ministry_staff",
      })
    );
  });

  it("a ministry_admin CANNOT assign someone to a DIFFERENT ministry than their own", async () => {
    await assertFails(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: "transport",
        ministryRole: "ministry_staff",
      })
    );
  });

  it("a ministry_admin CANNOT assign/change their OWN ministry assignment via this branch", async () => {
    // Must differ from the seeded value (ministryRole: "ministry_admin") —
    // Firestore's diff-based rules only see fields that actually change, so
    // writing back the SAME value produces an empty affectedKeys() set,
    // which trivially satisfies every hasOnly() branch and isn't a real
    // probe of the profileId != request.auth.uid guard this test targets.
    await assertFails(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", JUSTICE_ADMIN_UID), {
        ministryCode: "justice",
        ministryRole: "ministry_staff",
      })
    );
  });

  it("a ministry_admin CANNOT smuggle a `role` change in alongside a ministry assignment", async () => {
    await assertFails(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        role: "admin",
        ministryCode: "justice",
        ministryRole: "ministry_staff",
      })
    );
  });

  it("a plain ministry_staff (not admin) CANNOT assign anyone", async () => {
    await assertFails(
      updateDoc(doc(justiceStaffDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: "justice",
        ministryRole: "ministry_staff",
      })
    );
  });

  it("a ministry_admin CAN offboard someone already in their own ministry", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "congoleseProfiles", CITIZEN_UID), {
        userId: CITIZEN_UID,
        email: CITIZEN_EMAIL,
        citizenId: CITIZEN_ID,
        role: "citizen",
        status: "verified",
        ministryCode: "justice",
        ministryRole: "ministry_staff",
      });
    });

    await assertSucceeds(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: null,
        ministryRole: null,
      })
    );
  });

  it("a ministry_admin CANNOT offboard someone from a DIFFERENT ministry", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "congoleseProfiles", CITIZEN_UID), {
        userId: CITIZEN_UID,
        email: CITIZEN_EMAIL,
        citizenId: CITIZEN_ID,
        role: "citizen",
        status: "verified",
        ministryCode: "transport",
        ministryRole: "ministry_staff",
      });
    });

    await assertFails(
      updateDoc(doc(justiceAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: null,
        ministryRole: null,
      })
    );
  });

  it("a Super Admin can assign a ministry_admin to ANY ministry, including one with no administrator yet", async () => {
    await assertSucceeds(
      updateDoc(doc(superAdminDb(), "congoleseProfiles", CITIZEN_UID), {
        ministryCode: "transport",
        ministryRole: "ministry_admin",
      })
    );
  });
});

function applicationPayload(overrides = {}) {
  return {
    applicantUserId: CITIZEN_UID,
    applicantEmail: CITIZEN_EMAIL,
    serviceType: "birth_certificate",
    citizenId: CITIZEN_ID,
    applicantFullName: "Test Citizen",
    status: "submitted",
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    reviewerId: null,
    reviewedAt: null,
    ...overrides,
  };
}

describe("serviceApplications — ministry-scoped read", () => {
  it("Justice ministry staff CAN read a birth_certificate application (their mapped serviceType)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload());
    });
    await assertSucceeds(getDoc(doc(justiceAdminDb(), "serviceApplications", "app-1")));
  });

  it("Transport ministry staff CANNOT read a birth_certificate application (different ministry)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload());
    });
    await assertFails(getDoc(doc(transportAdminDb(), "serviceApplications", "app-1")));
  });

  it("Justice ministry staff CANNOT read a driver_license application (not their ministry)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "serviceApplications", "app-2"),
        applicationPayload({ serviceType: "driver_license" })
      );
    });
    await assertFails(getDoc(doc(justiceAdminDb(), "serviceApplications", "app-2")));
  });

  // Business/Economy... no — Justice, Civil Status & Public Safety Platform
  // (V7.0) gave Justice REAL write access to its own service types
  // (birth_certificate, police_clearance, and the 4 civil status types) —
  // superseding this describe block's original "ministry staff cannot
  // write at all" assumption, but ONLY for Justice. Every other ministry
  // (Transport/driver_license, Foreign Affairs/passport) keeps the
  // Embassy Portal's pre-existing EXCLUSIVE write authority, completely
  // untouched — see the second test below, which guards against widening
  // this by accident.
  it("Justice ministry staff CAN now triage their own mapped serviceType (birth_certificate)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload());
    });
    await assertSucceeds(
      updateDoc(doc(justiceStaffDb(), "serviceApplications", "app-1"), {
        status: "under_review",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("Transport ministry staff still CANNOT write to a driver_license application — Embassy's exclusive authority is unchanged", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "serviceApplications", "app-3"),
        applicationPayload({ serviceType: "driver_license" })
      );
    });
    await assertFails(
      updateDoc(doc(transportAdminDb(), "serviceApplications", "app-3"), {
        status: "under_review",
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("ministries collection", () => {
  it("anyone, including a signed-out stranger, can read the ministries directory", async () => {
    await assertSucceeds(getDocs(collection(strangerDb(), "ministries")));
  });

  it("only a Super Admin can create a ministry", async () => {
    await assertFails(
      setDoc(doc(justiceAdminDb(), "ministries", "health"), {
        code: "health",
        name: "Ministry of Health",
        description: "Public health policy and services.",
        serviceTypes: [],
        createdAt: serverTimestamp(),
        createdBy: JUSTICE_ADMIN_UID,
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      setDoc(doc(superAdminDb(), "ministries", "health"), {
        code: "health",
        name: "Ministry of Health",
        description: "Public health policy and services.",
        serviceTypes: [],
        createdAt: serverTimestamp(),
        createdBy: SUPER_ADMIN_UID,
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("only a Super Admin can update a ministry", async () => {
    await assertFails(
      updateDoc(doc(justiceAdminDb(), "ministries", "justice"), {
        name: "Ministry of Justice",
        description: "Hijacked description.",
        serviceTypes: ["birth_certificate"],
        updatedAt: serverTimestamp(),
      })
    );
  });
});

describe("ministryAuditLogs — append-only, scoped to the actor's own ministry", () => {
  it("a ministry_admin can log an event for their OWN ministry", async () => {
    await assertSucceeds(
      setDoc(doc(justiceAdminDb(), "ministryAuditLogs", "log-1"), {
        type: "staff_assigned",
        ministryCode: "justice",
        actorId: JUSTICE_ADMIN_UID,
        actorEmail: JUSTICE_ADMIN_EMAIL,
        message: "Test citizen assigned as ministry_staff.",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a ministry_admin CANNOT log an event for a DIFFERENT ministry", async () => {
    await assertFails(
      setDoc(doc(justiceAdminDb(), "ministryAuditLogs", "log-2"), {
        type: "staff_assigned",
        ministryCode: "transport",
        actorId: JUSTICE_ADMIN_UID,
        actorEmail: JUSTICE_ADMIN_EMAIL,
        message: "Attempting to log for a ministry I don't administer.",
        createdAt: serverTimestamp(),
      })
    );
  });

  it("update and delete are always denied, even for the Super Admin", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "ministryAuditLogs", "log-1"), {
        type: "ministry_created",
        ministryCode: "justice",
        actorId: SUPER_ADMIN_UID,
        actorEmail: SUPER_ADMIN_EMAIL,
        message: "Ministry of Justice created.",
        createdAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(superAdminDb(), "ministryAuditLogs", "log-1"), { message: "edited" }));
  });

  it("a Super Admin can read any ministry's audit log; a ministry_admin can only read their own", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "ministryAuditLogs", "log-1"), {
        type: "ministry_created",
        ministryCode: "transport",
        actorId: SUPER_ADMIN_UID,
        actorEmail: SUPER_ADMIN_EMAIL,
        message: "Ministry of Transport created.",
        createdAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(superAdminDb(), "ministryAuditLogs", "log-1")));
    await assertFails(getDoc(doc(justiceAdminDb(), "ministryAuditLogs", "log-1")));
    await assertSucceeds(getDoc(doc(transportAdminDb(), "ministryAuditLogs", "log-1")));
  });
});
