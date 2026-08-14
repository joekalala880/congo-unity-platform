import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, where } from "firebase/firestore";

/**
 * V12.0 "Public Internet Launch" / "Public Profile Privacy Fix" — Home()
 * and other public/anonymous-reachable pages in App.jsx originally ran
 * UNFILTERED `getDocs(collection(db, X))` calls. Against the emulator with
 * the CURRENT firestore.rules, two distinct bugs were confirmed (not a
 * stale-deployed-rules artifact):
 *
 * 1. jobs/events: an unfiltered list query fails outright, because their
 *    read rule depends on `resource.data.status`, which Firestore can't
 *    prove safe without a matching `where()` clause. Fixed with an
 *    explicit `where("status","==","published")` filter.
 * 2. congoleseProfiles: an unfiltered list query did NOT fail and did NOT
 *    filter per-document — it returned EVERY profile regardless of
 *    `visibility`, including ones marked "private" or "verified-only",
 *    because the read rule mixed role-based OR-branches with
 *    document-dependent ones and Firestore couldn't statically narrow it.
 *    The "Public Profile Privacy Fix" pass closed this at the ROOT: the
 *    visibility-based branches of congoleseProfiles' read rule now also
 *    require isSignedIn(), so an anonymous caller is denied outright on
 *    ANY congoleseProfiles read (filtered or not) — see the rule's own
 *    comment in firestore.rules. The app itself no longer reads
 *    congoleseProfiles for any public/anonymous-reachable page at all; it
 *    reads the sanitized publicCitizenProfiles mirror instead (see
 *    tests/publicCitizenProfiles.test.js for that collection's full
 *    coverage).
 */
let testEnv;

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: "congo-unity-test-home-public-reads",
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
    await setDoc(doc(db, "jobs", "job-published"), {
      title: "Test Job", status: "published", employerId: "someone", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "jobs", "job-draft"), {
      title: "Draft Job", status: "draft", employerId: "someone", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "scholarships", "sch-1"), {
      title: "Test Scholarship", status: "published", createdBy: "a@example.com", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "events", "evt-published"), {
      title: "Test Event", status: "published", createdBy: "b@example.com", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "events", "evt-draft"), {
      title: "Draft Event", status: "draft", createdBy: "b@example.com", createdAt: serverTimestamp(),
    });
    await setDoc(doc(db, "communityPosts", "post-1"), {
      text: "Hello", createdBy: "c@example.com", createdAt: serverTimestamp(),
    });
    // A profile with NO visibility field (pre-Phase-3 default) and one
    // explicitly public, one explicitly private, and one verified-only.
    await setDoc(doc(db, "congoleseProfiles", "profile-default"), {
      userId: "profile-default", email: "d@example.com", firstName: "D", lastName: "D", role: "citizen", status: "verified",
    });
    await setDoc(doc(db, "congoleseProfiles", "profile-public"), {
      userId: "profile-public", email: "e@example.com", firstName: "E", lastName: "E", role: "citizen", status: "verified", visibility: "public",
    });
    await setDoc(doc(db, "congoleseProfiles", "profile-private"), {
      userId: "profile-private", email: "f@example.com", firstName: "F", lastName: "F", role: "citizen", status: "verified", visibility: "private",
    });
    await setDoc(doc(db, "congoleseProfiles", "profile-verified-only"), {
      userId: "profile-verified-only", email: "g@example.com", firstName: "G", lastName: "G", role: "citizen", status: "verified", visibility: "verified-only",
    });
    await setDoc(doc(db, "publicCitizenProfiles", "profile-public"), {
      userId: "profile-public", firstName: "E", lastName: "E", status: "verified",
    });
  });
});

describe("Home() page — filtered public reads (the shape the app code now uses)", () => {
  it("an anonymous visitor can list published jobs via a status filter", async () => {
    const anon = testEnv.unauthenticatedContext();
    const snap = await assertSucceeds(
      getDocs(query(collection(anon.firestore(), "jobs"), where("status", "==", "published")))
    );
    const ids = snap.docs.map((d) => d.id).sort();
    if (ids.join(",") !== "job-published") {
      throw new Error(`expected only job-published, got: ${ids.join(",")}`);
    }
  });

  it("an anonymous visitor can list scholarships unfiltered (rule has no field dependency)", async () => {
    const anon = testEnv.unauthenticatedContext();
    await assertSucceeds(getDocs(collection(anon.firestore(), "scholarships")));
  });

  it("an anonymous visitor can list published events via a status filter", async () => {
    const anon = testEnv.unauthenticatedContext();
    const snap = await assertSucceeds(
      getDocs(query(collection(anon.firestore(), "events"), where("status", "==", "published")))
    );
    const ids = snap.docs.map((d) => d.id).sort();
    if (ids.join(",") !== "evt-published") {
      throw new Error(`expected only evt-published, got: ${ids.join(",")}`);
    }
  });

  it("an anonymous visitor can list community posts unfiltered (rule has no field dependency)", async () => {
    const anon = testEnv.unauthenticatedContext();
    await assertSucceeds(getDocs(collection(anon.firestore(), "communityPosts")));
  });

  it("an anonymous visitor can list the sanitized publicCitizenProfiles mirror — this is what Home() actually reads", async () => {
    const anon = testEnv.unauthenticatedContext();
    const snap = await assertSucceeds(getDocs(collection(anon.firestore(), "publicCitizenProfiles")));
    const ids = snap.docs.map((d) => d.id).sort();
    if (ids.join(",") !== "profile-public") {
      throw new Error(`expected only profile-public, got: ${ids.join(",")}`);
    }
  });
});

describe("Regression proof — the underlying bugs the filters above work around", () => {
  it("an UNFILTERED anonymous jobs list fails outright (status-dependent rule)", async () => {
    const anon = testEnv.unauthenticatedContext();
    await assertFails(getDocs(collection(anon.firestore(), "jobs")));
  });

  it("an UNFILTERED anonymous events list fails outright (status-dependent rule)", async () => {
    const anon = testEnv.unauthenticatedContext();
    await assertFails(getDocs(collection(anon.firestore(), "events")));
  });

  it("an anonymous congoleseProfiles read — filtered or not — is now denied outright, not over-broad", async () => {
    // "Public Profile Privacy Fix" closed the original over-broad-return
    // bug at the rules level (isSignedIn() now required on every
    // visibility-based branch), so there is no longer a "safe filtered
    // subset" of congoleseProfiles for an anonymous caller at all — every
    // anonymous read of this collection fails, full stop.
    const anon = testEnv.unauthenticatedContext();
    await assertFails(getDocs(collection(anon.firestore(), "congoleseProfiles")));
    await assertFails(
      getDocs(query(collection(anon.firestore(), "congoleseProfiles"), where("visibility", "==", "public")))
    );
    await assertFails(getDoc(doc(anon.firestore(), "congoleseProfiles", "profile-public")));
  });
});
