import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Health Platform V1 (hospitals,
 * healthProfessionals, patientProfiles) and V2 (medicalAppointments), plus
 * the append-only healthAuditLogs. Reuses the existing ministryCode/
 * ministryRole axis — no new role infrastructure, so no new congoleseProfiles
 * shape beyond ministryCode: 'health'.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const PATIENT_UID = "health-patient-1";
const PATIENT_EMAIL = "patient@example.com";

const STRANGER_UID = "health-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const HEALTH_STAFF_UID = "health-staff-1";
const HEALTH_STAFF_EMAIL = "healthstaff@example.com";

const HEALTH_ADMIN_UID = "health-admin-1";
const HEALTH_ADMIN_EMAIL = "healthadmin@example.com";

const OTHER_MINISTRY_STAFF_UID = "justice-staff-x1";
const OTHER_MINISTRY_STAFF_EMAIL = "justicestaff@example.com";

const SUPER_ADMIN_UID = "health-super-admin-1";
const SUPER_ADMIN_EMAIL = "superadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-health",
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
    await setDoc(doc(db, "congoleseProfiles", PATIENT_UID), {
      userId: PATIENT_UID, email: PATIENT_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_ADMIN_UID), {
      userId: HEALTH_ADMIN_UID, email: HEALTH_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_MINISTRY_STAFF_UID), {
      userId: OTHER_MINISTRY_STAFF_UID, email: OTHER_MINISTRY_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "justice", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID, email: SUPER_ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function patientDb() { return testEnv.authenticatedContext(PATIENT_UID, { email: PATIENT_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function healthAdminDb() { return testEnv.authenticatedContext(HEALTH_ADMIN_UID, { email: HEALTH_ADMIN_EMAIL }).firestore(); }
function otherMinistryStaffDb() { return testEnv.authenticatedContext(OTHER_MINISTRY_STAFF_UID, { email: OTHER_MINISTRY_STAFF_EMAIL }).firestore(); }
function superAdminDb() { return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

// ---------- patientProfiles ----------

describe("patientProfiles — strictly self + admin, never ministry staff", () => {
  function profilePayload(overrides = {}) {
    return {
      bloodType: "O+", allergies: "Penicillin", chronicConditions: "",
      emergencyContacts: [{ name: "Jane Doe", relationship: "Sister", phone: "555-1111" }],
      updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a patient can create and read their own health profile", async () => {
    await assertSucceeds(setDoc(doc(patientDb(), "patientProfiles", PATIENT_UID), profilePayload()));
    await assertSucceeds(getDoc(doc(patientDb(), "patientProfiles", PATIENT_UID)));
  });

  it("a stranger cannot read or write another patient's health profile", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "patientProfiles", PATIENT_UID), profilePayload());
    });
    await assertFails(getDoc(doc(strangerDb(), "patientProfiles", PATIENT_UID)));
    await assertFails(setDoc(doc(strangerDb(), "patientProfiles", PATIENT_UID), profilePayload({ bloodType: "A-" })));
  });

  it("health ministry staff CANNOT read a patient's health profile — no doctor-patient link in V1", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "patientProfiles", PATIENT_UID), profilePayload());
    });
    await assertFails(getDoc(doc(healthStaffDb(), "patientProfiles", PATIENT_UID)));
    await assertFails(getDoc(doc(healthAdminDb(), "patientProfiles", PATIENT_UID)));
  });

  it("an admin can read any patient's health profile (support access)", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "patientProfiles", PATIENT_UID), profilePayload());
    });
    await assertSucceeds(getDoc(doc(superAdminDb(), "patientProfiles", PATIENT_UID)));
  });

  it("a patient cannot exceed 5 emergency contacts", async () => {
    const sixContacts = Array.from({ length: 6 }, (_, i) => ({ name: `C${i}`, relationship: "Friend", phone: "555-0000" }));
    await assertFails(setDoc(doc(patientDb(), "patientProfiles", PATIENT_UID), profilePayload({ emergencyContacts: sixContacts })));
  });

  it("a signed-out user cannot create a health profile", async () => {
    await assertFails(setDoc(doc(anonDb(), "patientProfiles", "anon-uid"), profilePayload()));
  });
});

// ---------- hospitals ----------

describe("hospitals — public if active, health ministry staff (or admin) managed", () => {
  function hospitalPayload(overrides = {}) {
    return {
      name: "Kinshasa General Hospital", facilityType: "public_hospital", province: "Kinshasa",
      city: "Kinshasa", services: "Emergency, maternity, surgery", phone: "555-2000", email: "",
      address: "1 Hospital Rd", operatingHours: "24/7", emergencyAvailable: true,
      status: "active", createdBy: HEALTH_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("health ministry staff can create a hospital; a citizen and a different ministry's staff cannot", async () => {
    await assertSucceeds(addDoc(collection(healthStaffDb(), "hospitals"), hospitalPayload()));
    await assertFails(addDoc(collection(strangerDb(), "hospitals"), hospitalPayload({ createdBy: STRANGER_UID })));
    await assertFails(addDoc(collection(otherMinistryStaffDb(), "hospitals"), hospitalPayload({ createdBy: OTHER_MINISTRY_STAFF_UID })));
  });

  it("a Super Admin can also create a hospital despite not being ministryCode='health'", async () => {
    await assertSucceeds(addDoc(collection(superAdminDb(), "hospitals"), hospitalPayload({ createdBy: SUPER_ADMIN_UID })));
  });

  it("the public (signed out) can read an active hospital but not an inactive one", async () => {
    let hospitalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "hospitals"), hospitalPayload());
      hospitalId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "hospitals", hospitalId)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "hospitals", hospitalId), { status: "inactive" });
    });
    await assertFails(getDoc(doc(anonDb(), "hospitals", hospitalId)));
    await assertSucceeds(getDoc(doc(healthStaffDb(), "hospitals", hospitalId)));
  });

  it("only a health ministry admin (or Super Admin) can delete a hospital — regular staff cannot", async () => {
    let hospitalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "hospitals"), hospitalPayload());
      hospitalId = ref.id;
    });
    await assertFails(deleteDoc(doc(healthStaffDb(), "hospitals", hospitalId)));
    await assertSucceeds(deleteDoc(doc(healthAdminDb(), "hospitals", hospitalId)));
  });
});

// ---------- healthProfessionals ----------

describe("healthProfessionals — public only once verified + active", () => {
  function professionalPayload(overrides = {}) {
    return {
      name: "Dr. Amina Kabongo", professionType: "doctor", licenseNumber: "DRC-12345",
      specialty: "Pediatrics", hospitalId: "", hospitalName: "",
      status: "active", verificationStatus: "pending",
      createdBy: HEALTH_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a pending (unverified) professional is not publicly readable", async () => {
    let professionalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "healthProfessionals"), professionalPayload());
      professionalId = ref.id;
    });
    await assertFails(getDoc(doc(anonDb(), "healthProfessionals", professionalId)));
    await assertSucceeds(getDoc(doc(healthStaffDb(), "healthProfessionals", professionalId)));
  });

  it("a verified + active professional is publicly readable", async () => {
    let professionalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(
        collection(context.firestore(), "healthProfessionals"),
        professionalPayload({ verificationStatus: "verified" })
      );
      professionalId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "healthProfessionals", professionalId)));
  });

  it("health ministry staff can verify a professional; a stranger cannot create one", async () => {
    let professionalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "healthProfessionals"), professionalPayload());
      professionalId = ref.id;
    });
    await assertSucceeds(updateDoc(doc(healthStaffDb(), "healthProfessionals", professionalId), { verificationStatus: "verified", updatedAt: serverTimestamp() }));
    await assertFails(addDoc(collection(strangerDb(), "healthProfessionals"), professionalPayload({ createdBy: STRANGER_UID })));
  });

  it("only a health ministry admin (or Super Admin) can delete a professional entry", async () => {
    let professionalId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "healthProfessionals"), professionalPayload());
      professionalId = ref.id;
    });
    await assertFails(deleteDoc(doc(healthStaffDb(), "healthProfessionals", professionalId)));
    await assertSucceeds(deleteDoc(doc(healthAdminDb(), "healthProfessionals", professionalId)));
  });
});

// ---------- medicalAppointments ----------

describe("medicalAppointments — citizen books/cancels, health ministry staff manage the lifecycle", () => {
  function appointmentPayload(overrides = {}) {
    return {
      citizenUserId: PATIENT_UID, hospitalId: "h1", hospitalName: "Test Hospital",
      professionalId: "", professionalName: "", reason: "Checkup",
      preferredDate: "2026-09-01", preferredTime: "Morning",
      status: "requested", staffNotes: "", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a citizen can book and read their own appointment; a stranger cannot read it", async () => {
    let appointmentId;
    await assertSucceeds(
      addDoc(collection(patientDb(), "medicalAppointments"), appointmentPayload()).then((ref) => { appointmentId = ref.id; })
    );
    await assertSucceeds(getDoc(doc(patientDb(), "medicalAppointments", appointmentId)));
    await assertFails(getDoc(doc(strangerDb(), "medicalAppointments", appointmentId)));
    await assertSucceeds(getDoc(doc(healthStaffDb(), "medicalAppointments", appointmentId)));
  });

  it("a citizen cannot self-confirm their own appointment or change the hospital", async () => {
    let appointmentId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "medicalAppointments"), appointmentPayload());
      appointmentId = ref.id;
    });
    await assertFails(updateDoc(doc(patientDb(), "medicalAppointments", appointmentId), { status: "confirmed", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(patientDb(), "medicalAppointments", appointmentId), { status: "cancelled", hospitalId: "different", updatedAt: serverTimestamp() }));
  });

  it("health staff confirms; the citizen can then cancel their own confirmed appointment", async () => {
    let appointmentId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "medicalAppointments"), appointmentPayload());
      appointmentId = ref.id;
    });
    await assertSucceeds(updateDoc(doc(healthStaffDb(), "medicalAppointments", appointmentId), { status: "confirmed", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(patientDb(), "medicalAppointments", appointmentId), { status: "cancelled", updatedAt: serverTimestamp() }));
  });

  it("a citizen cannot cancel an already-completed appointment", async () => {
    let appointmentId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "medicalAppointments"), appointmentPayload({ status: "completed" }));
      appointmentId = ref.id;
    });
    await assertFails(updateDoc(doc(patientDb(), "medicalAppointments", appointmentId), { status: "cancelled", updatedAt: serverTimestamp() }));
  });

  it("only a Super Admin can delete an appointment — health staff cannot", async () => {
    let appointmentId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "medicalAppointments"), appointmentPayload());
      appointmentId = ref.id;
    });
    await assertFails(deleteDoc(doc(healthStaffDb(), "medicalAppointments", appointmentId)));
    await assertSucceeds(deleteDoc(doc(superAdminDb(), "medicalAppointments", appointmentId)));
  });

  it("a signed-out user cannot book an appointment", async () => {
    await assertFails(addDoc(collection(anonDb(), "medicalAppointments"), appointmentPayload({ citizenUserId: "anon" })));
  });
});

// ---------- healthAuditLogs — append-only ----------

describe("healthAuditLogs — append-only, health-ministry-scoped", () => {
  function logPayload(overrides = {}) {
    return {
      action: "facility_created", targetType: "hospital", targetId: "h1",
      adminId: HEALTH_STAFF_UID, adminEmail: HEALTH_STAFF_EMAIL, details: "test",
      createdAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("health ministry staff can write an audit log entry; a stranger cannot", async () => {
    await assertSucceeds(addDoc(collection(healthStaffDb(), "healthAuditLogs"), logPayload()));
    await assertFails(addDoc(collection(strangerDb(), "healthAuditLogs"), logPayload({ adminId: STRANGER_UID })));
  });

  it("only a health ministry admin (or Super Admin) can read audit logs — regular staff cannot", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "healthAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(getDoc(doc(healthStaffDb(), "healthAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(healthAdminDb(), "healthAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(superAdminDb(), "healthAuditLogs", logId)));
  });

  it("an audit log entry can never be updated or deleted, even by a Super Admin", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "healthAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(updateDoc(doc(superAdminDb(), "healthAuditLogs", logId), { details: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "healthAuditLogs", logId)));
  });
});
