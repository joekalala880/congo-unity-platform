import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for V8.0 Phase 15/16 (Crop Disease Reporting &
 * Agriculture Alerts): cropDiseaseReports (private, mirrors crisisReports
 * exactly) and publicAgricultureAlerts (public, admin/ministry-entered
 * only — no weather data fabricated, mirrors publicCrisisAlerts).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const REPORTER_UID = "cd-reporter-1";
const REPORTER_EMAIL = "cdreporter@example.com";

const STRANGER_UID = "cd-stranger-1";
const STRANGER_EMAIL = "cdstranger@example.com";

const AG_STAFF_UID = "cd-ag-staff-1";
const AG_STAFF_EMAIL = "cdagstaff@example.com";

const HEALTH_STAFF_UID = "cd-health-staff-1";
const HEALTH_STAFF_EMAIL = "cdhealthstaff@example.com";

const ADMIN_UID = "cd-admin-1";
const ADMIN_EMAIL = "cdadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-crop-disease-alerts",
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
    await setDoc(doc(db, "congoleseProfiles", REPORTER_UID), {
      userId: REPORTER_UID, email: REPORTER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_STAFF_UID), {
      userId: AG_STAFF_UID, email: AG_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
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

function reporterDb() { return testEnv.authenticatedContext(REPORTER_UID, { email: REPORTER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function agStaffDb() { return testEnv.authenticatedContext(AG_STAFF_UID, { email: AG_STAFF_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function reportPayload(overrides = {}) {
  return {
    reporterId: REPORTER_UID, farmerId: null, crop: "Cassava", suspectedDisease: "Cassava mosaic disease",
    description: "Leaves show yellow mosaic pattern.", province: "Kongo Central", territory: "",
    approximateLocation: "Near Matadi", severity: "medium", dateObserved: "2026-08-01",
    photoUrl: "", status: "submitted", adminMessage: "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedReport(overrides = {}) {
  let reportId;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore(), "cropDiseaseReports"), reportPayload(overrides));
    reportId = ref.id;
  });
  return reportId;
}

describe("cropDiseaseReports — private reporter-filed, Agriculture ministry oversight", () => {
  it("a citizen can submit their own report", async () => {
    await assertSucceeds(addDoc(collection(reporterDb(), "cropDiseaseReports"), reportPayload()));
  });

  it("a citizen cannot submit a report on someone else's behalf", async () => {
    await assertFails(addDoc(collection(strangerDb(), "cropDiseaseReports"), reportPayload({ reporterId: REPORTER_UID })));
  });

  it("the reporter can read their own report; a stranger cannot; Agriculture staff can", async () => {
    const reportId = await seedReport();
    await assertSucceeds(getDoc(doc(reporterDb(), "cropDiseaseReports", reportId)));
    await assertFails(getDoc(doc(strangerDb(), "cropDiseaseReports", reportId)));
    await assertSucceeds(getDoc(doc(agStaffDb(), "cropDiseaseReports", reportId)));
  });

  it("a report is never publicly readable", async () => {
    const reportId = await seedReport();
    await assertFails(getDoc(doc(anonDb(), "cropDiseaseReports", reportId)));
  });

  it("health ministry staff cannot read a crop disease report", async () => {
    const reportId = await seedReport();
    await assertFails(getDoc(doc(healthStaffDb(), "cropDiseaseReports", reportId)));
  });

  it("Agriculture staff can move a report to under_review or verified; health staff cannot", async () => {
    const reportId = await seedReport();
    await assertFails(updateDoc(doc(healthStaffDb(), "cropDiseaseReports", reportId), { status: "under_review", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(agStaffDb(), "cropDiseaseReports", reportId), { status: "under_review", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(agStaffDb(), "cropDiseaseReports", reportId), { status: "verified", adminMessage: "Confirmed via field visit.", updatedAt: serverTimestamp() }));
  });

  it("the reporter can resubmit while more_info_requested, but cannot self-verify", async () => {
    const reportId = await seedReport({ status: "more_info_requested", adminMessage: "Please add a photo." });
    await assertSucceeds(updateDoc(doc(reporterDb(), "cropDiseaseReports", reportId), { description: "Updated with more detail.", status: "submitted", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(reporterDb(), "cropDiseaseReports", reportId), { status: "verified", updatedAt: serverTimestamp() }));
  });

  it("the reporter can delete their own still-submitted report; cannot once under review", async () => {
    const submittedId = await seedReport();
    const underReviewId = await seedReport({ status: "under_review" });
    await assertSucceeds(deleteDoc(doc(reporterDb(), "cropDiseaseReports", submittedId)));
    await assertFails(deleteDoc(doc(reporterDb(), "cropDiseaseReports", underReviewId)));
  });
});

function alertPayload(overrides = {}) {
  return {
    alertCategory: "crop_disease", title: "Cassava Mosaic Disease Outbreak", description: "Reports confirmed in several territories.",
    province: "Kongo Central", territory: "", severity: "medium", startDate: "2026-08-01", endDate: "",
    safetyGuidance: "Remove and destroy infected plants; use disease-resistant cuttings.",
    verifiedBy: AG_STAFF_UID, sourceCropDiseaseReportId: null,
    status: "active", publishedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

describe("publicAgricultureAlerts — public, ministry/admin-entered only", () => {
  it("Agriculture ministry staff can publish an alert; a stranger cannot", async () => {
    await assertFails(addDoc(collection(strangerDb(), "publicAgricultureAlerts"), alertPayload({ verifiedBy: STRANGER_UID })));
    await assertSucceeds(addDoc(collection(agStaffDb(), "publicAgricultureAlerts"), alertPayload()));
  });

  it("health ministry staff cannot publish an agriculture alert", async () => {
    await assertFails(addDoc(collection(healthStaffDb(), "publicAgricultureAlerts"), alertPayload({ verifiedBy: HEALTH_STAFF_UID })));
  });

  it("an active alert is publicly readable", async () => {
    let alertId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "publicAgricultureAlerts"), alertPayload());
      alertId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "publicAgricultureAlerts", alertId)));
  });

  it("an invalid alertCategory is rejected", async () => {
    await assertFails(addDoc(collection(agStaffDb(), "publicAgricultureAlerts"), alertPayload({ alertCategory: "made_up_category" })));
  });

  it("Agriculture ministry (or admin) can expire an alert", async () => {
    let alertId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "publicAgricultureAlerts"), alertPayload());
      alertId = ref.id;
    });
    await assertSucceeds(updateDoc(doc(agStaffDb(), "publicAgricultureAlerts", alertId), { status: "expired", updatedAt: serverTimestamp() }));
  });

  it("Super Admin can also publish an alert (fallback)", async () => {
    await assertSucceeds(addDoc(collection(adminDb(), "publicAgricultureAlerts"), alertPayload({ verifiedBy: ADMIN_UID })));
  });
});
