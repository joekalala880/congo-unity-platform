import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";

/**
 * V12.0 "Public Internet Launch" §17 — a dedicated, comprehensive sweep
 * confirming a completely signed-out visitor CANNOT read any private
 * collection (dashboards, wallet, applications, messages, notifications,
 * health, education, candidate applications, internal government data,
 * admin/ministry/registry tools, audit logs) even via a direct document ID
 * or an unfiltered list query — Firestore rules are the actual boundary
 * here, not React route guards. Complements the public-read regression
 * tests in homePagePublicReads.test.js and the domain-specific rules
 * suites (justicePlatform.test.js etc.), which already cover the public
 * side of this in depth; this file is deliberately narrow-and-wide: one
 * representative seeded document per private collection, asserting both
 * `get` and `list` fail for an anonymous caller.
 */
let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-anon-sweep",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

function anonDb() {
  return testEnv.unauthenticatedContext().firestore();
}

const PRIVATE_DOCS = [
  // Digital Document Wallet / identity documents
  ["identityDocuments", "doc-1", { userId: "citizen-1", documentType: "national_id", status: "verified" }],
  // Unified Applications Center
  ["serviceApplications", "app-1", { applicantUserId: "citizen-1", serviceType: "passport", status: "pending" }],
  // Messages / Inbox
  ["conversations", "conv-1", { participants: ["citizen-1", "citizen-2"] }],
  ["messages", "msg-1", { conversationId: "conv-1", senderId: "citizen-1", text: "hello" }],
  // Notifications Center
  ["notifications", "notif-1", { to: "citizen-1@example.com", type: "Info", message: "test" }],
  // Health/patient records
  ["patientProfiles", "patient-1", { userId: "citizen-1", bloodType: "O+" }],
  ["medicalAppointments", "appt-1", { citizenUserId: "citizen-1", serviceType: "checkup", status: "scheduled" }],
  // Student/private education records
  ["studentProfiles", "student-1", { userId: "citizen-1", schoolId: "school-1" }],
  // Candidate applications/resumes
  ["candidateProfiles", "candidate-1", { userId: "citizen-1", resumeUrl: "https://example.com/r.pdf" }],
  // Internal government / national identity records
  ["nationalRegistry", "CU-2026-000001", { citizenId: "CU-2026-000001", firstName: "Test", dob: "1990-01-01" }],
  ["businessRegistry", "REG-1", { registrationNumber: "REG-1", ownerUserId: "citizen-1" }],
  ["vehicleRegistry", "VIN12345", { vin: "VIN12345", ownerUserId: "citizen-1" }],
  ["propertyRegistry", "parcel-1", { parcelId: "parcel-1", ownerUserId: "citizen-1" }],
  ["driverLicenses", "LIC-1", { licenseNumber: "LIC-1", holderUserId: "citizen-1" }],
  ["policeClearanceCertificates", "CERT-1", { certificateNumber: "CERT-1", applicantUserId: "citizen-1" }],
  // Support staff internal tools
  ["supportTickets", "ticket-1", { userId: "citizen-1", subject: "Help", status: "open" }],
  // Audit logs (representative sample — this pattern repeats across every
  // domain's *AuditLogs collection; all are admin/staff-only by the same
  // rule shape)
  ["verificationAuditLogs", "log-1", { action: "verify", performedBy: "staff-1" }],
  ["ministryAuditLogs", "log-2", { action: "update", performedBy: "staff-1" }],
  ["registryAuditLogs", "log-3", { action: "update", performedBy: "staff-1" }],
  ["healthAuditLogs", "log-4", { action: "update", performedBy: "staff-1" }],
  ["educationAuditLogs", "log-5", { action: "update", performedBy: "staff-1" }],
  ["crisisAuditLogs", "log-6", { action: "update", performedBy: "staff-1" }],
  ["aiUsageLogs", "log-7", { userId: "citizen-1", feature: "assistant" }],
  ["accountDeletionRequests", "req-1", { userId: "citizen-1", status: "pending" }],
];

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const [col, id, data] of PRIVATE_DOCS) {
      await setDoc(doc(db, col, id), { ...data, createdAt: serverTimestamp() });
    }
  });
});

describe("Anonymous visitor sweep — private collections must deny direct-document and list access", () => {
  for (const [col, id] of PRIVATE_DOCS) {
    it(`cannot read a single ${col} document by ID`, async () => {
      await assertFails(getDoc(doc(anonDb(), col, id)));
    });

    it(`cannot list the ${col} collection`, async () => {
      await assertFails(getDocs(collection(anonDb(), col)));
    });
  }
});
