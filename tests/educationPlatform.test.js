import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Education Platform V1 (schools,
 * studentProfiles) and V2 (courses, courseRegistrations), plus the
 * append-only educationAuditLogs. Reuses the existing ministryCode/
 * ministryRole axis — ministryCode: 'education'.
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const STUDENT_UID = "edu-student-1";
const STUDENT_EMAIL = "student@example.com";

const STUDENT2_UID = "edu-student-2";
const STUDENT2_EMAIL = "student2@example.com";

const STRANGER_UID = "edu-stranger-1";
const STRANGER_EMAIL = "stranger@example.com";

const EDU_STAFF_UID = "edu-staff-1";
const EDU_STAFF_EMAIL = "edustaff@example.com";

const EDU_ADMIN_UID = "edu-admin-1";
const EDU_ADMIN_EMAIL = "eduadmin@example.com";

const OTHER_MINISTRY_STAFF_UID = "health-staff-x2";
const OTHER_MINISTRY_STAFF_EMAIL = "healthstaffx@example.com";

const SUPER_ADMIN_UID = "edu-super-admin-1";
const SUPER_ADMIN_EMAIL = "superadmin@example.com";

const TEACHER_UID = "edu-teacher-1";
const TEACHER_EMAIL = "teacher@example.com";

const TEACHER2_UID = "edu-teacher-2";
const TEACHER2_EMAIL = "teacher2@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-education",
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
    await setDoc(doc(db, "congoleseProfiles", STUDENT_UID), {
      userId: STUDENT_UID, email: STUDENT_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STUDENT2_UID), {
      userId: STUDENT2_UID, email: STUDENT2_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", EDU_STAFF_UID), {
      userId: EDU_STAFF_UID, email: EDU_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "education", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", EDU_ADMIN_UID), {
      userId: EDU_ADMIN_UID, email: EDU_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "education", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_MINISTRY_STAFF_UID), {
      userId: OTHER_MINISTRY_STAFF_UID, email: OTHER_MINISTRY_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPER_ADMIN_UID), {
      userId: SUPER_ADMIN_UID, email: SUPER_ADMIN_EMAIL, role: "admin", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", TEACHER_UID), {
      userId: TEACHER_UID, email: TEACHER_EMAIL, firstName: "Amina", lastName: "Teacher", role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", TEACHER2_UID), {
      userId: TEACHER2_UID, email: TEACHER2_EMAIL, firstName: "Paul", lastName: "Teacher2", role: "citizen", status: "verified",
    });
  });
});

function studentDb() { return testEnv.authenticatedContext(STUDENT_UID, { email: STUDENT_EMAIL }).firestore(); }
function student2Db() { return testEnv.authenticatedContext(STUDENT2_UID, { email: STUDENT2_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function eduStaffDb() { return testEnv.authenticatedContext(EDU_STAFF_UID, { email: EDU_STAFF_EMAIL }).firestore(); }
function eduAdminDb() { return testEnv.authenticatedContext(EDU_ADMIN_UID, { email: EDU_ADMIN_EMAIL }).firestore(); }
function otherMinistryStaffDb() { return testEnv.authenticatedContext(OTHER_MINISTRY_STAFF_UID, { email: OTHER_MINISTRY_STAFF_EMAIL }).firestore(); }
function superAdminDb() { return testEnv.authenticatedContext(SUPER_ADMIN_UID, { email: SUPER_ADMIN_EMAIL }).firestore(); }
function teacherDb() { return testEnv.authenticatedContext(TEACHER_UID, { email: TEACHER_EMAIL }).firestore(); }
function teacher2Db() { return testEnv.authenticatedContext(TEACHER2_UID, { email: TEACHER2_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

// ---------- studentProfiles ----------

describe("studentProfiles — strictly self + admin, never ministry staff", () => {
  function profilePayload(overrides = {}) {
    return {
      schoolId: "", schoolName: "", gradeLevel: "Secondary 3",
      guardianName: "Marie K.", guardianContact: "555-3000", updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a student can create and read their own profile", async () => {
    await assertSucceeds(setDoc(doc(studentDb(), "studentProfiles", STUDENT_UID), profilePayload()));
    await assertSucceeds(getDoc(doc(studentDb(), "studentProfiles", STUDENT_UID)));
  });

  it("a stranger cannot read or write another student's profile", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "studentProfiles", STUDENT_UID), profilePayload());
    });
    await assertFails(getDoc(doc(strangerDb(), "studentProfiles", STUDENT_UID)));
    await assertFails(setDoc(doc(strangerDb(), "studentProfiles", STUDENT_UID), profilePayload({ gradeLevel: "Primary 1" })));
  });

  it("education ministry staff CANNOT read a student's profile — no enrollment link in V1", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "studentProfiles", STUDENT_UID), profilePayload());
    });
    await assertFails(getDoc(doc(eduStaffDb(), "studentProfiles", STUDENT_UID)));
  });

  it("a signed-out user cannot create a student profile", async () => {
    await assertFails(setDoc(doc(anonDb(), "studentProfiles", "anon-uid"), profilePayload()));
  });
});

// ---------- schools ----------

describe("schools — public if active, education ministry staff (or admin) managed", () => {
  function schoolPayload(overrides = {}) {
    return {
      name: "Lycee de Kinshasa", schoolType: "public_school", province: "Kinshasa",
      city: "Kinshasa", address: "1 School Rd", principalName: "M. Tshisekedi",
      phone: "555-4000", email: "", programs: "Sciences, humanities",
      status: "active", createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("education ministry staff can create a school; a citizen and a different ministry's staff cannot", async () => {
    await assertSucceeds(addDoc(collection(eduStaffDb(), "schools"), schoolPayload()));
    await assertFails(addDoc(collection(strangerDb(), "schools"), schoolPayload({ createdBy: STRANGER_UID })));
    await assertFails(addDoc(collection(otherMinistryStaffDb(), "schools"), schoolPayload({ createdBy: OTHER_MINISTRY_STAFF_UID })));
  });

  it("a Super Admin can also create a school despite not being ministryCode='education'", async () => {
    await assertSucceeds(addDoc(collection(superAdminDb(), "schools"), schoolPayload({ createdBy: SUPER_ADMIN_UID })));
  });

  it("the public can read an active school but not an inactive one; staff still can", async () => {
    let schoolId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "schools"), schoolPayload());
      schoolId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "schools", schoolId)));

    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "schools", schoolId), { status: "inactive" });
    });
    await assertFails(getDoc(doc(anonDb(), "schools", schoolId)));
    await assertSucceeds(getDoc(doc(eduStaffDb(), "schools", schoolId)));
  });

  it("only an education ministry admin (or Super Admin) can delete a school", async () => {
    let schoolId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "schools"), schoolPayload());
      schoolId = ref.id;
    });
    await assertFails(deleteDoc(doc(eduStaffDb(), "schools", schoolId)));
    await assertSucceeds(deleteDoc(doc(eduAdminDb(), "schools", schoolId)));
  });
});

// ---------- courses & courseRegistrations ----------

describe("courses — ministry-managed, tied to a school", () => {
  function coursePayload(overrides = {}) {
    return {
      name: "Intro to Biology", schoolId: "s1", schoolName: "Test School",
      description: "Basic biology", capacity: 30,
      status: "active", createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("education ministry staff creates a course; a stranger cannot", async () => {
    await assertSucceeds(addDoc(collection(eduStaffDb(), "courses"), coursePayload()));
    await assertFails(addDoc(collection(strangerDb(), "courses"), coursePayload({ createdBy: STRANGER_UID })));
  });

  it("the public can read an active course", async () => {
    let courseId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courses"), coursePayload());
      courseId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "courses", courseId)));
  });

  it("only an education ministry admin (or Super Admin) can delete a course — staff cannot", async () => {
    let courseId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courses"), coursePayload());
      courseId = ref.id;
    });
    await assertFails(deleteDoc(doc(eduStaffDb(), "courses", courseId)));
    await assertSucceeds(deleteDoc(doc(eduAdminDb(), "courses", courseId)));
  });
});

describe("courseRegistrations — deterministic doc ID dedupes registration", () => {
  let courseId;

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courses"), {
        name: "Intro to Biology", schoolId: "s1", schoolName: "Test School",
        description: "", capacity: 30, status: "active",
        createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      courseId = ref.id;
    });
  });

  function registrationPayload(overrides = {}) {
    return {
      studentUserId: STUDENT_UID, courseId, courseName: "Intro to Biology", schoolName: "Test School",
      status: "registered", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("a student registers for an active course using the {courseId}_{uid} doc id", async () => {
    await assertSucceeds(setDoc(doc(studentDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), registrationPayload()));
  });

  it("a stranger cannot register on another student's behalf", async () => {
    await assertFails(
      setDoc(doc(strangerDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), registrationPayload())
    );
  });

  it("a student cannot register for an inactive course", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await updateDoc(doc(context.firestore(), "courses", courseId), { status: "inactive" });
    });
    await assertFails(setDoc(doc(studentDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), registrationPayload()));
  });

  it("another student cannot read someone else's registration", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), registrationPayload());
    });
    await assertFails(getDoc(doc(student2Db(), "courseRegistrations", `${courseId}_${STUDENT_UID}`)));
  });

  it("a student can drop their own course, but cannot self-re-register by editing status back", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), registrationPayload());
    });
    await assertSucceeds(updateDoc(doc(studentDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), { status: "dropped", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(studentDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), { status: "registered", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(eduStaffDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), { status: "registered", updatedAt: serverTimestamp() }));
  });
});

// ---------- educationAuditLogs — append-only ----------

describe("educationAuditLogs — append-only, education-ministry-scoped", () => {
  function logPayload(overrides = {}) {
    return {
      action: "school_created", targetType: "school", targetId: "s1",
      adminId: EDU_STAFF_UID, adminEmail: EDU_STAFF_EMAIL, details: "test",
      createdAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("education ministry staff can write an audit log entry; a stranger cannot", async () => {
    await assertSucceeds(addDoc(collection(eduStaffDb(), "educationAuditLogs"), logPayload()));
    await assertFails(addDoc(collection(strangerDb(), "educationAuditLogs"), logPayload({ adminId: STRANGER_UID })));
  });

  it("only an education ministry admin (or Super Admin) can read audit logs — regular staff cannot", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "educationAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(getDoc(doc(eduStaffDb(), "educationAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(eduAdminDb(), "educationAuditLogs", logId)));
    await assertSucceeds(getDoc(doc(superAdminDb(), "educationAuditLogs", logId)));
  });

  it("an audit log entry can never be updated or deleted, even by a Super Admin", async () => {
    let logId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "educationAuditLogs"), logPayload());
      logId = ref.id;
    });
    await assertFails(updateDoc(doc(superAdminDb(), "educationAuditLogs", logId), { details: "tampered" }));
    await assertFails(deleteDoc(doc(superAdminDb(), "educationAuditLogs", logId)));
  });
});

// ---------- teacherAssignments & courseAnnouncements (V5.0 V1) ----------

describe("teacherAssignments — data-driven teacher role, scoped to one course at a time", () => {
  let courseId;
  let course2Id;

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courses"), {
        name: "Intro to Biology", schoolId: "s1", schoolName: "Test School",
        description: "", capacity: 30, status: "active",
        createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      courseId = ref.id;
      const ref2 = await addDoc(collection(context.firestore(), "courses"), {
        name: "Intro to Chemistry", schoolId: "s1", schoolName: "Test School",
        description: "", capacity: 30, status: "active",
        createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      course2Id = ref2.id;
    });
  });

  function assignmentPayload(overrides = {}) {
    return {
      teacherUserId: TEACHER_UID, teacherName: "Amina Teacher", courseId, courseName: "Intro to Biology",
      schoolId: "s1", schoolName: "Test School", status: "active",
      createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("education ministry staff assigns a teacher using the {courseId}_{teacherUserId} doc id", async () => {
    await assertSucceeds(setDoc(doc(eduStaffDb(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), assignmentPayload()));
  });

  it("a stranger cannot assign themselves as a teacher", async () => {
    await assertFails(
      setDoc(doc(strangerDb(), "teacherAssignments", `${courseId}_${STRANGER_UID}`), assignmentPayload({ teacherUserId: STRANGER_UID, createdBy: STRANGER_UID }))
    );
  });

  it("a teacher can read their own assignment; a different teacher cannot", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), assignmentPayload());
    });
    await assertSucceeds(getDoc(doc(teacherDb(), "teacherAssignments", `${courseId}_${TEACHER_UID}`)));
    await assertFails(getDoc(doc(teacher2Db(), "teacherAssignments", `${courseId}_${TEACHER_UID}`)));
  });

  it("only education ministry staff/admin can deactivate an assignment — the teacher cannot self-modify it", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), assignmentPayload());
    });
    await assertFails(updateDoc(doc(teacherDb(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), { status: "inactive", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(eduStaffDb(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), { status: "inactive", updatedAt: serverTimestamp() }));
  });

  it("a teacher assigned to course A can read course A's roster, but not course B's", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), assignmentPayload());
      await setDoc(doc(context.firestore(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), {
        studentUserId: STUDENT_UID, courseId, courseName: "Intro to Biology", schoolName: "Test School",
        status: "registered", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      await setDoc(doc(context.firestore(), "courseRegistrations", `${course2Id}_${STUDENT_UID}`), {
        studentUserId: STUDENT_UID, courseId: course2Id, courseName: "Intro to Chemistry", schoolName: "Test School",
        status: "registered", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(getDoc(doc(teacherDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`)));
    await assertFails(getDoc(doc(teacherDb(), "courseRegistrations", `${course2Id}_${STUDENT_UID}`)));
  });

  it("an inactive (unassigned) teacher can no longer read the course roster", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), assignmentPayload({ status: "inactive" }));
      await setDoc(doc(context.firestore(), "courseRegistrations", `${courseId}_${STUDENT_UID}`), {
        studentUserId: STUDENT_UID, courseId, courseName: "Intro to Biology", schoolName: "Test School",
        status: "registered", createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(getDoc(doc(teacherDb(), "courseRegistrations", `${courseId}_${STUDENT_UID}`)));
  });
});

describe("courseAnnouncements — only the assigned teacher (or ministry) can post", () => {
  let courseId;

  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courses"), {
        name: "Intro to Biology", schoolId: "s1", schoolName: "Test School",
        description: "", capacity: 30, status: "active",
        createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      courseId = ref.id;
      await setDoc(doc(context.firestore(), "teacherAssignments", `${courseId}_${TEACHER_UID}`), {
        teacherUserId: TEACHER_UID, teacherName: "Amina Teacher", courseId, courseName: "Intro to Biology",
        schoolId: "s1", schoolName: "Test School", status: "active",
        createdBy: EDU_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
  });

  function announcementPayload(overrides = {}) {
    return {
      teacherUserId: TEACHER_UID, teacherName: "Amina Teacher", courseId, courseName: "Intro to Biology",
      title: "Quiz next week", message: "Please review chapters 1-3.", createdAt: serverTimestamp(),
      ...overrides,
    };
  }

  it("the assigned teacher can post an announcement; an unassigned teacher cannot", async () => {
    await assertSucceeds(addDoc(collection(teacherDb(), "courseAnnouncements"), announcementPayload()));
    await assertFails(addDoc(collection(teacher2Db(), "courseAnnouncements"), announcementPayload({ teacherUserId: TEACHER2_UID })));
  });

  it("announcements are publicly readable", async () => {
    let announcementId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courseAnnouncements"), announcementPayload());
      announcementId = ref.id;
    });
    await assertSucceeds(getDoc(doc(anonDb(), "courseAnnouncements", announcementId)));
  });

  it("the posting teacher can delete their own announcement; a stranger cannot", async () => {
    let announcementId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courseAnnouncements"), announcementPayload());
      announcementId = ref.id;
    });
    await assertFails(deleteDoc(doc(strangerDb(), "courseAnnouncements", announcementId)));
    await assertSucceeds(deleteDoc(doc(teacherDb(), "courseAnnouncements", announcementId)));
  });

  it("education ministry staff can moderate (delete) any announcement", async () => {
    let announcementId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "courseAnnouncements"), announcementPayload());
      announcementId = ref.id;
    });
    await assertSucceeds(deleteDoc(doc(eduStaffDb(), "courseAnnouncements", announcementId)));
  });
});
