import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, setDoc, Timestamp, updateDoc } from "firebase/firestore";

// V12.0 Phase 31/32/33 — supportTickets: citizen create/read-own/reply,
// support_staff triage (narrow role, no other collection access), admin
// full triage, and the array-append technique (isValidTicketResponseAppend)
// that lets a reply be added without letting the writer rewrite history.

let testEnv;

const CITIZEN_UID = "ticket-citizen-1";
const CITIZEN_EMAIL = "ticketcitizen@example.com";

const OTHER_CITIZEN_UID = "ticket-citizen-2";
const OTHER_CITIZEN_EMAIL = "ticketcitizen2@example.com";

const SUPPORT_UID = "ticket-support-1";
const SUPPORT_EMAIL = "ticketsupport@example.com";

const ADMIN_UID = "ticket-admin-1";
const ADMIN_EMAIL = "ticketadmin@example.com";

function citizenDb() { return testEnv.authenticatedContext(CITIZEN_UID, { email: CITIZEN_EMAIL }).firestore(); }
function otherCitizenDb() { return testEnv.authenticatedContext(OTHER_CITIZEN_UID, { email: OTHER_CITIZEN_EMAIL }).firestore(); }
function supportDb() { return testEnv.authenticatedContext(SUPPORT_UID, { email: SUPPORT_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-support-tickets",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});

afterAll(async () => {
  if (testEnv) await testEnv.cleanup();
});

beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "congoleseProfiles", CITIZEN_UID), {
      firstName: "Ticket", lastName: "Citizen", email: CITIZEN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", OTHER_CITIZEN_UID), {
      firstName: "Other", lastName: "Citizen", email: OTHER_CITIZEN_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", SUPPORT_UID), {
      firstName: "Support", lastName: "Staffer", email: SUPPORT_EMAIL, role: "support_staff", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      firstName: "Admin", lastName: "User", email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
  });
});

function baseTicket(overrides = {}) {
  return {
    userId: CITIZEN_UID,
    userEmail: CITIZEN_EMAIL,
    category: "account",
    severity: "medium",
    subject: "Can't log in",
    description: "I keep getting an error when I try to log in.",
    status: "open",
    assignedTo: null,
    assignedToName: null,
    responses: [],
    createdAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
    ...overrides,
  };
}

describe("supportTickets — create", () => {
  it("a citizen can create their own ticket", async () => {
    await assertSucceeds(addDoc(collection(citizenDb(), "supportTickets"), baseTicket()));
  });

  it("a citizen cannot create a ticket claiming to be someone else", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "supportTickets"), baseTicket({ userId: OTHER_CITIZEN_UID }))
    );
  });

  it("an anonymous visitor cannot create a ticket", async () => {
    await assertFails(addDoc(collection(anonDb(), "supportTickets"), baseTicket()));
  });

  it("rejects an invalid category", async () => {
    await assertFails(
      addDoc(collection(citizenDb(), "supportTickets"), baseTicket({ category: "not_a_real_category" }))
    );
  });

  it("rejects a ticket that isn't created with status 'open'", async () => {
    await assertFails(addDoc(collection(citizenDb(), "supportTickets"), baseTicket({ status: "resolved" })));
  });
});

describe("supportTickets — read scoping", () => {
  let ticketId;
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const ref = await addDoc(collection(ctx.firestore(), "supportTickets"), baseTicket());
      ticketId = ref.id;
    });
  });

  it("the ticket owner can read it", async () => {
    await assertSucceeds(getDoc(doc(citizenDb(), "supportTickets", ticketId)));
  });

  it("a different citizen cannot read someone else's ticket", async () => {
    await assertFails(
      getDoc(doc(otherCitizenDb(), "supportTickets", ticketId)).then((s) => { if (s.exists()) throw Object.assign(new Error("read succeeded"), { code: "unexpected" }); })
    );
  });

  it("support staff can read any ticket", async () => {
    await assertSucceeds(getDoc(doc(supportDb(), "supportTickets", ticketId)));
  });

  it("admin can read any ticket", async () => {
    await assertSucceeds(getDoc(doc(adminDb(), "supportTickets", ticketId)));
  });
});

describe("supportTickets — replies and triage", () => {
  let ticketId;
  beforeEach(async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      const ref = await addDoc(collection(ctx.firestore(), "supportTickets"), baseTicket());
      ticketId = ref.id;
    });
  });

  it("the owner can append their own reply", async () => {
    await assertSucceeds(
      updateDoc(doc(citizenDb(), "supportTickets", ticketId), {
        responses: [{ authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "citizen", message: "Any update?", createdAt: Timestamp.now() }],
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("the owner cannot author a reply pretending to be support", async () => {
    await assertFails(
      updateDoc(doc(citizenDb(), "supportTickets", ticketId), {
        responses: [{ authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "support", message: "Fake support reply", createdAt: Timestamp.now() }],
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("a different citizen cannot reply to someone else's ticket", async () => {
    await assertFails(
      updateDoc(doc(otherCitizenDb(), "supportTickets", ticketId), {
        responses: [{ authorId: OTHER_CITIZEN_UID, authorName: OTHER_CITIZEN_EMAIL, authorRole: "citizen", message: "Not my ticket", createdAt: Timestamp.now() }],
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("the owner cannot rewrite an existing reply while appending a new one", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "supportTickets", ticketId), {
        responses: [{ authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "citizen", message: "Original", createdAt: Timestamp.now() }],
      });
    });
    await assertFails(
      updateDoc(doc(citizenDb(), "supportTickets", ticketId), {
        responses: [
          { authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "citizen", message: "TAMPERED", createdAt: Timestamp.now() },
          { authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "citizen", message: "New one", createdAt: Timestamp.now() },
        ],
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("the owner cannot reply once the ticket is closed", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "supportTickets", ticketId), { status: "closed" });
    });
    await assertFails(
      updateDoc(doc(citizenDb(), "supportTickets", ticketId), {
        responses: [{ authorId: CITIZEN_UID, authorName: CITIZEN_EMAIL, authorRole: "citizen", message: "Reopen please", createdAt: Timestamp.now() }],
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("support staff can assign a ticket to themselves and change status", async () => {
    await assertSucceeds(
      updateDoc(doc(supportDb(), "supportTickets", ticketId), {
        assignedTo: SUPPORT_UID, assignedToName: SUPPORT_EMAIL, status: "assigned", updatedAt: Timestamp.now(),
      })
    );
  });

  it("support staff can reply as 'support'", async () => {
    await assertSucceeds(
      updateDoc(doc(supportDb(), "supportTickets", ticketId), {
        responses: [{ authorId: SUPPORT_UID, authorName: SUPPORT_EMAIL, authorRole: "support", message: "We're looking into it.", createdAt: Timestamp.now() }],
        status: "in_progress",
        updatedAt: Timestamp.now(),
      })
    );
  });

  it("support staff cannot change the ticket's category or subject", async () => {
    await assertFails(
      updateDoc(doc(supportDb(), "supportTickets", ticketId), { category: "bug_report", updatedAt: Timestamp.now() })
    );
  });

  it("a citizen with no elevated role cannot triage someone else's ticket", async () => {
    await assertFails(
      updateDoc(doc(otherCitizenDb(), "supportTickets", ticketId), { status: "resolved", updatedAt: Timestamp.now() })
    );
  });

  it("only admin can delete a ticket", async () => {
    await assertFails(deleteDoc(doc(supportDb(), "supportTickets", ticketId)));
    await assertSucceeds(deleteDoc(doc(adminDb(), "supportTickets", ticketId)));
  });
});
