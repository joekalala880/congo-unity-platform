import { collection, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import { db } from "../firebase";
import { getUserEmail, logRegistryAuditEvent, notifyRegistryOwner } from "./registryAuditService";
import { listMyApplications } from "./serviceApplicationsService";
import { listMyLicenses } from "./driverLicensesService";

const COLLECTION = "nationalRegistry";

// The National Citizen Registry is deliberately a THIN index, not a copy
// of identity data — see the firestore.rules comment on this collection.
// Every function here either writes just the registry-specific fields
// (status/notes) or JOINS against existing collections at read time.

export async function getRegistryEntry(citizenId) {
  const snap = await getDoc(doc(db, COLLECTION, citizenId));
  return snap.exists() ? { citizenId: snap.id, ...snap.data() } : null;
}

export async function listRegistryEntries() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ citizenId: d.id, ...d.data() }));
}

// staffUser creates the registry index entry for an existing citizen
// profile — profile must already carry the citizenId being registered
// (enforced again server-side by firestore.rules' get() check).
export async function createRegistryEntry(staffUser, profile) {
  if (!profile?.citizenId) throw new Error("This citizen has no Citizen ID yet — they must complete identity verification first.");

  await setDoc(doc(db, COLLECTION, profile.citizenId), {
    citizenId: profile.citizenId,
    userId: profile.userId,
    status: "active",
    statusReason: "",
    notes: "",
    createdAt: serverTimestamp(),
    createdBy: staffUser.uid,
    updatedAt: serverTimestamp(),
  });

  await logRegistryAuditEvent({
    type: "created",
    registryType: "citizen",
    recordId: profile.citizenId,
    actor: staffUser,
    message: `Registry entry created for ${profile.firstName || profile.email}.`,
  });

  await notifyRegistryOwner(profile.email, staffUser, {
    type: "Registry Record Created",
    message: "You've been added to the National Citizen Registry.",
    relatedRoute: "/registry/mine",
  });

  return profile.citizenId;
}

export async function setRegistryStatus(staffUser, entry, status, reason) {
  await updateDoc(doc(db, COLLECTION, entry.citizenId), {
    status,
    statusReason: reason || "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });

  await logRegistryAuditEvent({
    type: status === "active" ? "updated" : "suspended",
    registryType: "citizen",
    recordId: entry.citizenId,
    actor: staffUser,
    message: `Status changed to ${status}${reason ? `: ${reason}` : ""}.`,
  });

  if (status === "suspended") {
    const email = await getUserEmail(entry.userId);
    await notifyRegistryOwner(email, staffUser, {
      type: "Registry Record Suspended",
      message: `Your National Citizen Registry record has been suspended${reason ? `: ${reason}` : "."}`,
      relatedRoute: "/registry/mine",
    });
  }
}

// Joins the citizen's linked documents from EXISTING collections — this is
// what "Link existing Citizen ID / Birth Certificate / Passport / Driver
// License / Government applications / Document Wallet" means in practice:
// read them where they already live, never copy them into the registry.
export async function getLinkedDocuments(userId) {
  const [applications, licenses] = await Promise.all([listMyApplications(userId), listMyLicenses(userId)]);
  const approvedBirthCertificate = applications.find((a) => a.serviceType === "birth_certificate" && a.status === "approved");
  const approvedPassport = applications.find((a) => a.serviceType === "passport" && a.status === "approved" && !a.supersededBy);
  const currentLicense = licenses[0] || null;
  return { applications, licenses, approvedBirthCertificate, approvedPassport, currentLicense };
}

// Search by Citizen ID, name, or province — reuses the same
// "fetch-and-filter-client-side" pattern AdminDocumentLookup.jsx already
// established (no free-text index in this app). Passport/driver-license
// number search is handled by matching against the caller's applications/
// licenses collections in the same pass, in the Citizen Registry page
// itself (kept there rather than here to avoid this service depending on
// every other service).
export async function searchCitizens(term) {
  const snap = await getDocs(collection(db, "congoleseProfiles"));
  const needle = term.trim().toLowerCase();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((p) =>
      [p.citizenId, p.email, p.firstName, p.lastName, p.memberNumber, p.province]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(needle))
    )
    .slice(0, 30);
}
