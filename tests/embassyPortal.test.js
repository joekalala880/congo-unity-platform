import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for the Embassy & Government Portal pass — the
 * new Embassy Officer / Embassy Supervisor role model layered on top of
 * the existing admin/citizen system. This file is specifically about the
 * NEW permission boundaries this pass introduced:
 *   - officer vs supervisor vs admin on serviceApplications, driverLicenses,
 *     appointments, governmentAnnouncements
 *   - self-approval prevention now also applies to embassy roles, not just
 *     admin
 *   - the notifications collection's create rule widening (isAdmin() ->
 *     isGovStaff())
 *
 * Everything already covered by driverLicense.test.js,
 * governmentServicesDashboard.test.js, and citizenPortal.test.js (basic
 * admin-vs-citizen boundaries, field validation, audit log append-only-ness,
 * etc.) is deliberately NOT re-tested here — see those files instead.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const CITIZEN_UID = "citizen-1";
const CITIZEN_EMAIL = "citizen1@example.com";
const CITIZEN_ID = "CU-0001";

const OFFICER_UID = "officer-1";
const OFFICER_EMAIL = "officer1@example.com";

const SUPERVISOR_UID = "supervisor-1";
const SUPERVISOR_EMAIL = "supervisor1@example.com";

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
    await setDoc(doc(db, "congoleseProfiles", OFFICER_UID), {
      userId: OFFICER_UID,
      email: OFFICER_EMAIL,
      citizenId: "CU-OFFICER",
      memberNumber: "M-OFFICER",
      role: "embassy_officer",
      status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPERVISOR_UID), {
      userId: SUPERVISOR_UID,
      email: SUPERVISOR_EMAIL,
      citizenId: "CU-SUPERVISOR",
      memberNumber: "M-SUPERVISOR",
      role: "embassy_supervisor",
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
function officerDb() {
  return testEnv.authenticatedContext(OFFICER_UID, { email: OFFICER_EMAIL }).firestore();
}
function supervisorDb() {
  return testEnv.authenticatedContext(SUPERVISOR_UID, { email: SUPERVISOR_EMAIL }).firestore();
}
function adminDb() {
  return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore();
}
function strangerDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function applicationPayload(overrides = {}) {
  return {
    applicantUserId: CITIZEN_UID,
    applicantEmail: CITIZEN_EMAIL,
    serviceType: "passport",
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

describe("serviceApplications — officer vs supervisor vs admin", () => {
  it("officer can read any application; supervisor and admin too", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload());
    });
    await assertSucceeds(getDocs(collection(officerDb(), "serviceApplications")));
    await assertSucceeds(getDocs(collection(supervisorDb(), "serviceApplications")));
    await assertSucceeds(getDocs(collection(adminDb(), "serviceApplications")));
  });

  it("officer can triage (mark under_review) but not approve or reject", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload());
    });

    await assertSucceeds(
      updateDoc(doc(officerDb(), "serviceApplications", "app-1"), {
        status: "under_review",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("officer cannot approve an application", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload({ status: "under_review" }));
    });

    await assertFails(
      updateDoc(doc(officerDb(), "serviceApplications", "app-1"), {
        status: "approved",
        reviewerId: OFFICER_UID,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("officer cannot reject an application", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload({ status: "under_review" }));
    });

    await assertFails(
      updateDoc(doc(officerDb(), "serviceApplications", "app-1"), {
        status: "rejected",
        rejectionReason: "Missing documents",
        reviewerId: OFFICER_UID,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("supervisor CAN approve an application", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "serviceApplications", "app-1"), applicationPayload({ status: "under_review" }));
    });

    await assertSucceeds(
      updateDoc(doc(supervisorDb(), "serviceApplications", "app-1"), {
        status: "approved",
        reviewerId: SUPERVISOR_UID,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("self-approval prevention applies to embassy roles too: an officer who is also the applicant cannot triage their own application", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "serviceApplications", "app-officer-self"),
        applicationPayload({ applicantUserId: OFFICER_UID, applicantEmail: OFFICER_EMAIL, citizenId: "CU-OFFICER" })
      );
    });

    // Falls through to the citizen branch, which doesn't allow a
    // submitted -> under_review transition at all (only -> withdrawn).
    await assertFails(
      updateDoc(doc(officerDb(), "serviceApplications", "app-officer-self"), {
        status: "under_review",
        updatedAt: serverTimestamp(),
      })
    );
  });

  it("self-approval prevention applies to a supervisor applying for their own service too", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(
        doc(context.firestore(), "serviceApplications", "app-supervisor-self"),
        applicationPayload({ applicantUserId: SUPERVISOR_UID, applicantEmail: SUPERVISOR_EMAIL, citizenId: "CU-SUPERVISOR", status: "under_review" })
      );
    });

    await assertFails(
      updateDoc(doc(supervisorDb(), "serviceApplications", "app-supervisor-self"), {
        status: "approved",
        reviewerId: SUPERVISOR_UID,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  });
});

function licensePayload(overrides = {}) {
  return {
    licenseNumber: "LIC-0001",
    userId: CITIZEN_UID,
    citizenId: CITIZEN_ID,
    applicationId: "app-1",
    holderFullName: "Test Citizen",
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

describe("driverLicenses — officer vs supervisor", () => {
  it("officer can read licenses but cannot issue one", async () => {
    await assertSucceeds(getDocs(collection(officerDb(), "driverLicenses")));
    await assertFails(setDoc(doc(officerDb(), "driverLicenses", "LIC-0001"), licensePayload()));
  });

  it("supervisor CAN issue a license", async () => {
    await assertSucceeds(setDoc(doc(supervisorDb(), "driverLicenses", "LIC-0001"), licensePayload()));
  });

  it("officer cannot suspend a license; supervisor can", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "driverLicenses", "LIC-0001"), licensePayload());
    });

    await assertFails(
      updateDoc(doc(officerDb(), "driverLicenses", "LIC-0001"), {
        status: "suspended",
        statusReason: "Reported lost",
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(doc(supervisorDb(), "driverLicenses", "LIC-0001"), {
        status: "suspended",
        statusReason: "Reported lost",
        updatedAt: serverTimestamp(),
      })
    );
  });
});

function appointmentPayload(overrides = {}) {
  return {
    citizenUserId: CITIZEN_UID,
    citizenId: CITIZEN_ID,
    title: "Passport Interview",
    location: "Congo Unity Consular Office",
    scheduledAt: serverTimestamp(),
    status: "scheduled",
    notes: "",
    createdAt: serverTimestamp(),
    createdBy: OFFICER_UID,
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("appointments — widened to gov staff (this pass's first real writer)", () => {
  it("an officer CAN create an appointment (widened from admin-only)", async () => {
    await assertSucceeds(setDoc(doc(officerDb(), "appointments", "appt-1"), appointmentPayload()));
  });

  it("a citizen still cannot create an appointment", async () => {
    await assertFails(setDoc(doc(citizenDb(), "appointments", "appt-1"), appointmentPayload()));
  });

  it("an officer CAN reschedule/update an appointment", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });
    await assertSucceeds(
      updateDoc(doc(officerDb(), "appointments", "appt-1"), { status: "completed", updatedAt: serverTimestamp() })
    );
  });

  it("an officer can read the full appointments queue (not just their own)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });
    await assertSucceeds(getDocs(collection(officerDb(), "appointments")));
  });

  it("deletion still stays admin-only — an officer cannot delete an appointment", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "appointments", "appt-1"), appointmentPayload());
    });
    await assertFails(deleteDoc(doc(officerDb(), "appointments", "appt-1")));
    await assertSucceeds(deleteDoc(doc(adminDb(), "appointments", "appt-1")));
  });
});

function announcementPayload(overrides = {}) {
  return {
    title: "Consulate Closed for Holiday",
    body: "The consulate will be closed on the 15th.",
    authorId: SUPERVISOR_UID,
    authorEmail: SUPERVISOR_EMAIL,
    pinned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("governmentAnnouncements — public read, supervisor+/admin write", () => {
  it("anyone, including a signed-out stranger, can read announcements", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "governmentAnnouncements", "ann-1"), announcementPayload());
    });
    await assertSucceeds(getDocs(collection(strangerDb(), "governmentAnnouncements")));
  });

  it("an officer cannot publish an announcement", async () => {
    await assertFails(
      addDoc(collection(officerDb(), "governmentAnnouncements"), announcementPayload({ authorId: OFFICER_UID, authorEmail: OFFICER_EMAIL }))
    );
  });

  it("a supervisor CAN publish an announcement", async () => {
    await assertSucceeds(addDoc(collection(supervisorDb(), "governmentAnnouncements"), announcementPayload()));
  });

  it("an officer cannot delete an announcement; a supervisor can", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "governmentAnnouncements", "ann-1"), announcementPayload());
    });
    await assertFails(deleteDoc(doc(officerDb(), "governmentAnnouncements", "ann-1")));
    await assertSucceeds(deleteDoc(doc(supervisorDb(), "governmentAnnouncements", "ann-1")));
  });
});

describe("notifications — create rule widened from isAdmin() to isGovStaff()", () => {
  it("an officer can notify a citizen (e.g. appointment scheduled)", async () => {
    await assertSucceeds(
      addDoc(collection(officerDb(), "notifications"), {
        to: CITIZEN_EMAIL,
        from: "Congo Unity — Embassy Services",
        fromUserId: OFFICER_UID,
        type: "Appointment Scheduled",
        message: "An appointment has been scheduled.",
        relatedRoute: "/appointments",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });

  it("a plain citizen still cannot create an arbitrary-type notification addressed to someone else", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "notifications"), {
        to: SUPERVISOR_EMAIL,
        from: "Congo Unity — Embassy Services",
        fromUserId: CITIZEN_UID,
        type: "Appointment Scheduled",
        message: "Fake notification.",
        relatedRoute: "/appointments",
        read: false,
        createdAt: serverTimestamp(),
      })
    );
  });
});
