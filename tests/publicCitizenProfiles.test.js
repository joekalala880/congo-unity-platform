import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, deleteDoc, where } from "firebase/firestore";

/**
 * V12.0 "Public Profile Privacy Fix" — publicCitizenProfiles is a
 * sanitized public mirror of congoleseProfiles (see firestore.rules and
 * src/services/publicCitizenProfileService.js). These tests prove the 12
 * scenarios called out in the fix spec: an anonymous visitor can read a
 * public mirror but never the private collection or a citizenId; the
 * mirror's write rule rejects every disallowed field; owners can manage
 * only their own mirror; staff can sync the verification badge; and
 * switching a profile away from public visibility blocks further mirror
 * writes.
 */
let testEnv;

const OWNER_UID = "owner-uid";
const OTHER_UID = "other-uid";
const ADMIN_UID = "admin-uid";

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-public-citizen-profiles",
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

    await setDoc(doc(db, "congoleseProfiles", OWNER_UID), {
      userId: OWNER_UID,
      email: "owner@example.com",
      firstName: "Owner",
      lastName: "Test",
      phone: "+243000000",
      dateOfBirth: "1990-01-01",
      citizenId: "CD-2026-000001",
      province: "Kinshasa",
      currentCountry: "DRC",
      role: "citizen",
      status: "verified",
      visibility: "public",
    });

    await setDoc(doc(db, "congoleseProfiles", OTHER_UID), {
      userId: OTHER_UID,
      email: "other@example.com",
      firstName: "Other",
      lastName: "Citizen",
      province: "Kongo Central",
      currentCountry: "DRC",
      role: "citizen",
      status: "pending_verification",
      visibility: "private",
    });

    await setDoc(doc(db, "congoleseProfiles", ADMIN_UID), {
      userId: ADMIN_UID,
      email: "admin@example.com",
      firstName: "Admin",
      lastName: "Staff",
      role: "admin",
      status: "verified",
      visibility: "private",
    });

    await setDoc(doc(db, "publicCitizenProfiles", OWNER_UID), {
      userId: OWNER_UID,
      firstName: "Owner",
      lastName: "Test",
      preferredName: "",
      profileImageUrl: "",
      province: "Kinshasa",
      currentCountry: "DRC",
      status: "verified",
      followerIds: [],
      updatedAt: serverTimestamp(),
    });
  });
});

function anonDb() {
  return testEnv.unauthenticatedContext().firestore();
}
function ownerDb() {
  return testEnv.authenticatedContext(OWNER_UID, { email: "owner@example.com" }).firestore();
}
function otherDb() {
  return testEnv.authenticatedContext(OTHER_UID, { email: "other@example.com" }).firestore();
}
function adminDb() {
  return testEnv.authenticatedContext(ADMIN_UID, { email: "admin@example.com" }).firestore();
}

describe("publicCitizenProfiles — read access", () => {
  it("1. an anonymous visitor can read an intentionally public profile", async () => {
    const snap = await assertSucceeds(getDoc(doc(anonDb(), "publicCitizenProfiles", OWNER_UID)));
    if (!snap.exists()) throw new Error("expected the public mirror to exist");
  });

  it("2. an anonymous visitor cannot read the private congoleseProfiles document at all", async () => {
    await assertFails(getDoc(doc(anonDb(), "congoleseProfiles", OWNER_UID)));
    await assertFails(getDoc(doc(anonDb(), "congoleseProfiles", OTHER_UID)));
  });

  it("3. an anonymous visitor never receives citizenId — the mirror document simply has no such field", async () => {
    const snap = await assertSucceeds(getDoc(doc(anonDb(), "publicCitizenProfiles", OWNER_UID)));
    if ("citizenId" in snap.data()) throw new Error("mirror document must never contain citizenId");
    if ("email" in snap.data()) throw new Error("mirror document must never contain email");
    if ("phone" in snap.data()) throw new Error("mirror document must never contain phone");
    if ("dateOfBirth" in snap.data()) throw new Error("mirror document must never contain dateOfBirth");
  });

  it("8. a private profile with no mirror produces no anonymous fallback — the read just reports not-found, never the private doc", async () => {
    const snap = await assertSucceeds(getDoc(doc(anonDb(), "publicCitizenProfiles", OTHER_UID)));
    if (snap.exists()) throw new Error("OTHER_UID never opted into public visibility and must have no mirror");
    await assertFails(getDoc(doc(anonDb(), "congoleseProfiles", OTHER_UID)));
  });

  it("anonymous listing publicCitizenProfiles only ever returns mirror documents (still no citizenId anywhere)", async () => {
    const snap = await assertSucceeds(getDocs(collection(anonDb(), "publicCitizenProfiles")));
    snap.docs.forEach((d) => {
      if ("citizenId" in d.data()) throw new Error(`document ${d.id} leaked citizenId`);
    });
  });
});

describe("Search privacy — citizenId is never a usable search key", () => {
  it("an anonymous visitor cannot query congoleseProfiles by citizenId to discover a profile", async () => {
    await assertFails(
      getDocs(query(collection(anonDb(), "congoleseProfiles"), where("citizenId", "==", "CD-2026-000001")))
    );
  });

  it("publicCitizenProfiles has no citizenId field to query by in the first place", async () => {
    const snap = await assertSucceeds(getDocs(collection(anonDb(), "publicCitizenProfiles")));
    snap.docs.forEach((d) => {
      if ("citizenId" in d.data()) throw new Error(`document ${d.id} exposes citizenId to search`);
    });
  });
});

describe("publicCitizenProfiles — write allowlist rejects every disallowed field", () => {
  it("4. rejects citizenId", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), {
        userId: OWNER_UID, firstName: "Owner", lastName: "Test", status: "verified", citizenId: "CD-2026-000001",
      })
    );
  });

  it("5. rejects dateOfBirth", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), {
        userId: OWNER_UID, firstName: "Owner", lastName: "Test", status: "verified", dateOfBirth: "1990-01-01",
      })
    );
  });

  it("6. rejects private email and phone", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), {
        userId: OWNER_UID, firstName: "Owner", lastName: "Test", status: "verified", email: "owner@example.com",
      })
    );
    await assertFails(
      setDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), {
        userId: OWNER_UID, firstName: "Owner", lastName: "Test", status: "verified", phone: "+243000000",
      })
    );
  });

  it("7. rejects an unknown extra field", async () => {
    await assertFails(
      setDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), {
        userId: OWNER_UID, firstName: "Owner", lastName: "Test", status: "verified", someRandomField: "nope",
      })
    );
  });
});

describe("publicCitizenProfiles — ownership", () => {
  it("9. the owner can update permitted public fields on their own mirror", async () => {
    await assertSucceeds(
      updateDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), { firstName: "Updated", province: "Kinshasa" })
    );
  });

  it("10. a stranger cannot modify another user's public mirror", async () => {
    await assertFails(
      updateDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID), { firstName: "Hijacked" })
    );
  });

  it("a stranger cannot delete another user's public mirror", async () => {
    await assertFails(deleteDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID)));
  });
});

describe("publicCitizenProfiles — admin/staff sync still works", () => {
  it("11. an admin can sync just the status field on any mirror", async () => {
    await assertSucceeds(
      updateDoc(doc(adminDb(), "publicCitizenProfiles", OWNER_UID), { status: "suspended" })
    );
  });

  it("an admin cannot use the status-sync branch to change other fields", async () => {
    await assertFails(
      updateDoc(doc(adminDb(), "publicCitizenProfiles", OWNER_UID), { status: "suspended", firstName: "Hijacked" })
    );
  });

  it("a non-admin citizen cannot sync another user's status", async () => {
    // Must differ from the seeded "verified" value — an update that
    // changes nothing produces an empty diff, which would trivially (and
    // correctly) satisfy every hasOnly() branch without exercising the
    // role check this test is actually after.
    await assertFails(
      updateDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID), { status: "suspended" })
    );
  });
});

describe("publicCitizenProfiles — visibility transition", () => {
  it("12. once the private profile switches away from public visibility, the owner can no longer write to (refresh) the mirror", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "congoleseProfiles", OWNER_UID), { visibility: "private" });
    });

    await assertFails(
      updateDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID), { firstName: "StillTryingToPublish" })
    );
  });

  it("12b. the owner CAN delete their own now-stale mirror after switching to private", async () => {
    await testEnv.withSecurityRulesDisabled(async (ctx) => {
      await updateDoc(doc(ctx.firestore(), "congoleseProfiles", OWNER_UID), { visibility: "private" });
    });

    await assertSucceeds(deleteDoc(doc(ownerDb(), "publicCitizenProfiles", OWNER_UID)));

    const snap = await getDoc(doc(anonDb(), "publicCitizenProfiles", OWNER_UID));
    if (snap.exists()) throw new Error("mirror should no longer exist after the owner deleted it");
  });
});

describe("publicCitizenProfiles — followerIds (uid-keyed, safe to expose)", () => {
  it("any signed-in user may add exactly their own uid to another citizen's followerIds", async () => {
    await assertSucceeds(
      updateDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID), { followerIds: [OTHER_UID] })
    );
  });

  it("a signed-in user cannot inject someone else's uid into followerIds", async () => {
    await assertFails(
      updateDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID), { followerIds: [ADMIN_UID] })
    );
  });

  it("changing followerIds cannot smuggle a change to another field in the same write", async () => {
    await assertFails(
      updateDoc(doc(otherDb(), "publicCitizenProfiles", OWNER_UID), {
        followerIds: [OTHER_UID],
        firstName: "Hijacked",
      })
    );
  });
});
