import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertFails, assertSucceeds } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";

/**
 * Firebase Emulator tests for Version 8.0 Phases 1-3 (Agriculture, Land &
 * Environment Platform): farmers (Farmer Registry), cooperatives +
 * cooperativeMembers (Cooperative Registry), and farmPropertyLinks
 * (Farm/Property Registry linking, reusing the existing propertyRegistry —
 * no second land database).
 *
 * BEFORE RUNNING: `npm run emulators` in one terminal, `npm test` in another.
 */

let testEnv;

const OWNER_UID = "ag-owner-1";
const OWNER_EMAIL = "agowner@example.com";

const STRANGER_UID = "ag-stranger-1";
const STRANGER_EMAIL = "agstranger@example.com";

const AG_STAFF_UID = "ag-staff-1";
const AG_STAFF_EMAIL = "agstaff@example.com";

const AG_ADMIN_UID = "ag-admin-1";
const AG_ADMIN_EMAIL = "agadmin@example.com";

const HEALTH_STAFF_UID = "ag-health-staff-1";
const HEALTH_STAFF_EMAIL = "aghealthstaff@example.com";

const NEUTRAL_MEMBER_UID = "ag-neutral-member-1";
const NEUTRAL_MEMBER_EMAIL = "agneutralmember@example.com";

const ADMIN_UID = "ag-super-admin-1";
const ADMIN_EMAIL = "agsuperadmin@example.com";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-agriculture-registry",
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
      userId: OWNER_UID, email: OWNER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", STRANGER_UID), {
      userId: STRANGER_UID, email: STRANGER_EMAIL, role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_STAFF_UID), {
      userId: AG_STAFF_UID, email: AG_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", AG_ADMIN_UID), {
      userId: AG_ADMIN_UID, email: AG_ADMIN_EMAIL, role: "citizen", status: "verified",
      ministryCode: "agriculture", ministryRole: "ministry_admin",
    });
    await setDoc(doc(db, "congoleseProfiles", HEALTH_STAFF_UID), {
      userId: HEALTH_STAFF_UID, email: HEALTH_STAFF_EMAIL, role: "citizen", status: "verified",
      ministryCode: "health", ministryRole: "ministry_staff",
    });
    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID, email: ADMIN_EMAIL, role: "admin", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", NEUTRAL_MEMBER_UID), {
      userId: NEUTRAL_MEMBER_UID, email: NEUTRAL_MEMBER_EMAIL, role: "citizen", status: "verified",
    });
  });
});

function ownerDb() { return testEnv.authenticatedContext(OWNER_UID, { email: OWNER_EMAIL }).firestore(); }
function strangerDb() { return testEnv.authenticatedContext(STRANGER_UID, { email: STRANGER_EMAIL }).firestore(); }
function agStaffDb() { return testEnv.authenticatedContext(AG_STAFF_UID, { email: AG_STAFF_EMAIL }).firestore(); }
function neutralMemberDb() { return testEnv.authenticatedContext(NEUTRAL_MEMBER_UID, { email: NEUTRAL_MEMBER_EMAIL }).firestore(); }
function healthStaffDb() { return testEnv.authenticatedContext(HEALTH_STAFF_UID, { email: HEALTH_STAFF_EMAIL }).firestore(); }
function adminDb() { return testEnv.authenticatedContext(ADMIN_UID, { email: ADMIN_EMAIL }).firestore(); }
function anonDb() { return testEnv.unauthenticatedContext().firestore(); }

function farmerPayload(overrides = {}) {
  return {
    farmerId: "FARM-TEST-1", userId: OWNER_UID, province: "Kinshasa", territory: "",
    cityOrVillage: "Kinshasa", farmType: "crop_farming", crops: ["Cassava"], livestock: [],
    farmSize: 2, farmSizeUnit: "hectares", cooperativeId: null,
    verificationStatus: "pending", status: "active", reviewNotes: "",
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedFarmer(overrides = {}) {
  const farmerId = overrides.farmerId || "FARM-TEST-1";
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), "farmers", farmerId), farmerPayload({ farmerId, ...overrides }));
  });
  return farmerId;
}

describe("farmers — self-service registry, verification-gated visibility", () => {
  it("a citizen can self-submit a pending farm record", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "farmers", "FARM-A"), farmerPayload({ farmerId: "FARM-A" })));
  });

  it("a citizen cannot self-verify on create", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "farmers", "FARM-A"), farmerPayload({ farmerId: "FARM-A", verificationStatus: "verified" }))
    );
  });

  it("a citizen cannot self-suspend/self-activate a non-active status on create", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "farmers", "FARM-A"), farmerPayload({ farmerId: "FARM-A", status: "suspended" }))
    );
  });

  it("owner can read their own pending farm; a stranger cannot", async () => {
    const farmerId = await seedFarmer();
    await assertSucceeds(getDoc(doc(ownerDb(), "farmers", farmerId)));
    await assertFails(getDoc(doc(strangerDb(), "farmers", farmerId)));
  });

  it("owner can edit content but not verificationStatus/status on update", async () => {
    const farmerId = await seedFarmer();
    await assertSucceeds(updateDoc(doc(ownerDb(), "farmers", farmerId), { farmSize: 5, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "farmers", farmerId), { verificationStatus: "verified", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "farmers", farmerId), { status: "suspended", updatedAt: serverTimestamp() }));
  });

  it("Agriculture staff can verify a farmer; health staff cannot", async () => {
    const farmerId = await seedFarmer();
    await assertFails(updateDoc(doc(healthStaffDb(), "farmers", farmerId), { verificationStatus: "verified", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(agStaffDb(), "farmers", farmerId), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() }));
  });

  it("Agriculture staff can suspend a verified+active farmer; the farmer cannot self-reactivate", async () => {
    const farmerId = await seedFarmer({ verificationStatus: "verified" });
    await assertSucceeds(updateDoc(doc(agStaffDb(), "farmers", farmerId), { status: "suspended", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "farmers", farmerId), { status: "active", updatedAt: serverTimestamp() }));
  });

  it("Super Admin can also verify a farmer (fallback, independent of ministry role)", async () => {
    const farmerId = await seedFarmer();
    await assertSucceeds(updateDoc(doc(adminDb(), "farmers", farmerId), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() }));
  });

  it("public read only surfaces verified AND active farmers", async () => {
    const pendingId = await seedFarmer({ farmerId: "FARM-PENDING" });
    const verifiedId = await seedFarmer({ farmerId: "FARM-VERIFIED", verificationStatus: "verified" });
    await assertFails(getDoc(doc(anonDb(), "farmers", pendingId)));
    await assertSucceeds(getDoc(doc(anonDb(), "farmers", verifiedId)));
  });

  it("owner can delete their own still-pending record; cannot once verified", async () => {
    const pendingId = await seedFarmer({ farmerId: "FARM-DEL-PENDING" });
    const verifiedId = await seedFarmer({ farmerId: "FARM-DEL-VERIFIED", verificationStatus: "verified" });
    await assertSucceeds(deleteDoc(doc(ownerDb(), "farmers", pendingId)));
    await assertFails(deleteDoc(doc(ownerDb(), "farmers", verifiedId)));
  });
});

function cooperativePayload(overrides = {}) {
  return {
    cooperativeId: "COOP-TEST-1", name: "Test Cooperative", registrationNumber: "", province: "Kinshasa",
    territory: "", city: "Kinshasa", description: "", mainProducts: ["Cassava"], leadership: "",
    contactPhone: "", contactEmail: "", memberCount: 1, verificationStatus: "pending", status: "active",
    reviewNotes: "", createdBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    ...overrides,
  };
}

async function seedCooperativeWithAdmin(overrides = {}) {
  const cooperativeId = overrides.cooperativeId || "COOP-TEST-1";
  const createdBy = overrides.createdBy || OWNER_UID;
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "cooperatives", cooperativeId), cooperativePayload({ cooperativeId, createdBy, ...overrides }));
    await setDoc(doc(db, "cooperativeMembers", `${cooperativeId}_${createdBy}`), {
      cooperativeId, userId: createdBy, userEmail: createdBy === OWNER_UID ? OWNER_EMAIL : "", role: "admin", status: "active", requestMessage: "",
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    });
  });
  return cooperativeId;
}

describe("cooperatives — self-service founding, verification-gated visibility", () => {
  it("a citizen can found a cooperative (memberCount 1, pending verification)", async () => {
    await assertSucceeds(setDoc(doc(ownerDb(), "cooperatives", "COOP-A"), cooperativePayload({ cooperativeId: "COOP-A" })));
  });

  it("the founder's admin membership doc can be created, tied to being the creator", async () => {
    await setDoc(doc(ownerDb(), "cooperatives", "COOP-B"), cooperativePayload({ cooperativeId: "COOP-B" }));
    await assertSucceeds(
      setDoc(doc(ownerDb(), "cooperativeMembers", "COOP-B_" + OWNER_UID), {
        cooperativeId: "COOP-B", userId: OWNER_UID, userEmail: OWNER_EMAIL, role: "admin", status: "active", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a stranger cannot self-appoint as admin of someone else's cooperative", async () => {
    await setDoc(doc(ownerDb(), "cooperatives", "COOP-C"), cooperativePayload({ cooperativeId: "COOP-C" }));
    await assertFails(
      setDoc(doc(strangerDb(), "cooperativeMembers", "COOP-C_" + STRANGER_UID), {
        cooperativeId: "COOP-C", userId: STRANGER_UID, role: "admin", status: "active", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("coop admin can edit content but not verificationStatus/memberCount", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    await assertSucceeds(updateDoc(doc(ownerDb(), "cooperatives", cooperativeId), { description: "Updated", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "cooperatives", cooperativeId), { verificationStatus: "verified", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "cooperatives", cooperativeId), { memberCount: 5, updatedAt: serverTimestamp() }));
  });

  it("coop admin can close (active to closed) but not reopen", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    await assertSucceeds(updateDoc(doc(ownerDb(), "cooperatives", cooperativeId), { status: "closed", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(ownerDb(), "cooperatives", cooperativeId), { status: "active", updatedAt: serverTimestamp() }));
  });

  it("Agriculture ministry can verify a cooperative; health ministry cannot", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    await assertFails(updateDoc(doc(healthStaffDb(), "cooperatives", cooperativeId), { verificationStatus: "verified", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(agStaffDb(), "cooperatives", cooperativeId), { verificationStatus: "verified", reviewNotes: "", updatedAt: serverTimestamp() }));
  });

  it("a stranger cannot read an unverified cooperative; a non-admin active member can", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "cooperativeMembers", `${cooperativeId}_${STRANGER_UID}`), {
        cooperativeId, userId: STRANGER_UID, role: "member", status: "active", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(getDoc(doc(testEnv.authenticatedContext("ag-nobody", { email: "nobody@example.com" }).firestore(), "cooperatives", cooperativeId)));
    await assertSucceeds(getDoc(doc(strangerDb(), "cooperatives", cooperativeId)));
  });

  it("public read only surfaces verified cooperatives", async () => {
    const pendingId = await seedCooperativeWithAdmin({ cooperativeId: "COOP-PENDING" });
    const verifiedId = await seedCooperativeWithAdmin({ cooperativeId: "COOP-VERIFIED", verificationStatus: "verified" });
    await assertFails(getDoc(doc(anonDb(), "cooperatives", pendingId)));
    await assertSucceeds(getDoc(doc(anonDb(), "cooperatives", verifiedId)));
  });
});

describe("cooperativeMembers — join/accept/decline/remove, cross-cooperative denial", () => {
  it("a citizen can request to join a cooperative", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    await assertSucceeds(
      setDoc(doc(strangerDb(), "cooperativeMembers", `${cooperativeId}_${STRANGER_UID}`), {
        cooperativeId, userId: STRANGER_UID, userEmail: STRANGER_EMAIL, role: "member", status: "pending", requestMessage: "I farm nearby.",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("the cooperative's admin can accept a pending request; a non-admin member cannot", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    const memberId = `${cooperativeId}_${STRANGER_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "cooperativeMembers", memberId), {
        cooperativeId, userId: STRANGER_UID, role: "member", status: "pending", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      await setDoc(doc(context.firestore(), "cooperativeMembers", `${cooperativeId}_${NEUTRAL_MEMBER_UID}`), {
        cooperativeId, userId: NEUTRAL_MEMBER_UID, role: "member", status: "active", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(neutralMemberDb(), "cooperativeMembers", memberId), { status: "active", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(ownerDb(), "cooperativeMembers", memberId), { status: "active", updatedAt: serverTimestamp() }));
  });

  it("an admin of a DIFFERENT cooperative cannot accept this cooperative's request", async () => {
    const cooperativeId = await seedCooperativeWithAdmin({ cooperativeId: "COOP-X" });
    await seedCooperativeWithAdmin({ cooperativeId: "COOP-Y", createdBy: STRANGER_UID });
    const memberId = `${cooperativeId}_${AG_STAFF_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "cooperativeMembers", memberId), {
        cooperativeId, userId: AG_STAFF_UID, role: "member", status: "pending", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(strangerDb(), "cooperativeMembers", memberId), { status: "active", updatedAt: serverTimestamp() }));
  });

  it("the cooperative admin can remove an active member", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    const memberId = `${cooperativeId}_${STRANGER_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "cooperativeMembers", memberId), {
        cooperativeId, userId: STRANGER_UID, role: "member", status: "active", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertSucceeds(updateDoc(doc(ownerDb(), "cooperativeMembers", memberId), { status: "removed", updatedAt: serverTimestamp() }));
  });

  it("a member can withdraw their own pending request; cannot withdraw someone else's", async () => {
    const cooperativeId = await seedCooperativeWithAdmin();
    const memberId = `${cooperativeId}_${STRANGER_UID}`;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "cooperativeMembers", memberId), {
        cooperativeId, userId: STRANGER_UID, role: "member", status: "pending", requestMessage: "",
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
    await assertFails(updateDoc(doc(neutralMemberDb(), "cooperativeMembers", memberId), { status: "declined", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(strangerDb(), "cooperativeMembers", memberId), { status: "declined", updatedAt: serverTimestamp() }));
  });
});

describe("farmPropertyLinks — ownership-verified self-service, staff-only authorized relationships", () => {
  async function seedCitizenOwnedParcel(parcelId, ownerUserId) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), "propertyRegistry", parcelId), {
        parcelId, province: "Kinshasa", territoryOrCity: "Kinshasa", titleInfo: "Test Title",
        ownerType: "citizen", ownerUserId, status: "active", statusReason: "",
        createdAt: serverTimestamp(), createdBy: ADMIN_UID, updatedAt: serverTimestamp(), updatedBy: ADMIN_UID,
      });
    });
  }

  it("a citizen can link property they actually own (per Property Registry) to their own farm", async () => {
    const farmerId = await seedFarmer();
    await seedCitizenOwnedParcel("PARCEL-1", OWNER_UID);
    await assertSucceeds(
      addDoc(collection(ownerDb(), "farmPropertyLinks"), {
        farmerId, cooperativeId: null, parcelId: "PARCEL-1", relationshipType: "owner", status: "active",
        farmUseMetadata: "", linkedBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot link property they do not own", async () => {
    const farmerId = await seedFarmer();
    await seedCitizenOwnedParcel("PARCEL-2", STRANGER_UID);
    await assertFails(
      addDoc(collection(ownerDb(), "farmPropertyLinks"), {
        farmerId, cooperativeId: null, parcelId: "PARCEL-2", relationshipType: "owner", status: "active",
        farmUseMetadata: "", linkedBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot link their own property to another citizen's farm", async () => {
    const strangerFarmerId = await seedFarmer({ farmerId: "FARM-STRANGER", userId: STRANGER_UID });
    await seedCitizenOwnedParcel("PARCEL-3", OWNER_UID);
    await assertFails(
      addDoc(collection(ownerDb(), "farmPropertyLinks"), {
        farmerId: strangerFarmerId, cooperativeId: null, parcelId: "PARCEL-3", relationshipType: "owner",
        status: "active", farmUseMetadata: "", linkedBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("a citizen cannot self-create an authorized_manager link; Agriculture staff can", async () => {
    const farmerId = await seedFarmer();
    await seedCitizenOwnedParcel("PARCEL-4", STRANGER_UID);
    await assertFails(
      addDoc(collection(ownerDb(), "farmPropertyLinks"), {
        farmerId, cooperativeId: null, parcelId: "PARCEL-4", relationshipType: "authorized_manager",
        status: "active", farmUseMetadata: "", linkedBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      addDoc(collection(agStaffDb(), "farmPropertyLinks"), {
        farmerId, cooperativeId: null, parcelId: "PARCEL-4", relationshipType: "authorized_manager",
        status: "active", farmUseMetadata: "", linkedBy: AG_STAFF_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      })
    );
  });

  it("the citizen who created a link can revoke it; a stranger cannot", async () => {
    const farmerId = await seedFarmer();
    await seedCitizenOwnedParcel("PARCEL-5", OWNER_UID);
    let linkId;
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const ref = await addDoc(collection(context.firestore(), "farmPropertyLinks"), {
        farmerId, cooperativeId: null, parcelId: "PARCEL-5", relationshipType: "owner", status: "active",
        farmUseMetadata: "", linkedBy: OWNER_UID, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      linkId = ref.id;
    });
    await assertFails(updateDoc(doc(strangerDb(), "farmPropertyLinks", linkId), { status: "revoked", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(ownerDb(), "farmPropertyLinks", linkId), { status: "revoked", updatedAt: serverTimestamp() }));
  });
});
