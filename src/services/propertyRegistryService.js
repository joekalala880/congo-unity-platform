import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { getUserEmail, logRegistryAuditEvent, notifyRegistryOwner } from "./registryAuditService";

const COLLECTION = "propertyRegistry";

// Resolves the userId to notify for a given owner reference — a citizen
// owner IS a userId already; a business owner requires one hop through
// businessRegistry to find who actually manages that registration. Never
// throws: a resolution failure just means no notification is sent.
async function resolveOwnerUserId(ownerType, ownerUserId, ownerBusinessRegistrationNumber) {
  if (ownerType === "citizen") return ownerUserId;
  try {
    const snap = await getDoc(doc(db, "businessRegistry", ownerBusinessRegistrationNumber));
    return snap.exists() ? snap.data().ownerUserId : null;
  } catch (err) {
    console.error("Failed to resolve business owner for a property notification:", err);
    return null;
  }
}

// No public verification collection for this registry at all — property
// is explicitly restricted/sensitive per the spec (see the firestore.rules
// comment on propertyRegistry).

export async function getProperty(parcelId) {
  const snap = await getDoc(doc(db, COLLECTION, parcelId));
  return snap.exists() ? { parcelId: snap.id, ...snap.data() } : null;
}

export async function listProperties() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ parcelId: d.id, ...d.data() }));
}

export async function listMyProperties(userId) {
  const snapshot = await getDocs(
    query(collection(db, COLLECTION), where("ownerType", "==", "citizen"), where("ownerUserId", "==", userId))
  );
  return snapshot.docs.map((d) => ({ parcelId: d.id, ...d.data() }));
}

export async function registerProperty(staffUser, fields, owner) {
  if (!fields.parcelId?.trim()) throw new Error("Parcel identifier is required.");
  const parcelId = fields.parcelId.trim();

  const existing = await getDoc(doc(db, COLLECTION, parcelId));
  if (existing.exists()) throw new Error(`Parcel ${parcelId} is already registered.`);

  const payload = {
    parcelId,
    province: fields.province.trim(),
    territoryOrCity: fields.territoryOrCity.trim(),
    titleInfo: fields.titleInfo.trim(),
    ownerType: owner.type,
    createdAt: serverTimestamp(),
    createdBy: staffUser.uid,
    updatedAt: serverTimestamp(),
    status: "active",
    statusReason: "",
  };
  if (owner.type === "citizen") payload.ownerUserId = owner.userId;
  else payload.ownerBusinessRegistrationNumber = owner.registrationNumber;

  await setDoc(doc(db, COLLECTION, parcelId), payload);

  await logRegistryAuditEvent({
    type: "created",
    registryType: "property",
    recordId: parcelId,
    actor: staffUser,
    message: `Property ${parcelId} registered in ${fields.province}.`,
  });

  const ownerUserId = await resolveOwnerUserId(owner.type, owner.userId, owner.registrationNumber);
  const email = ownerUserId ? await getUserEmail(ownerUserId) : null;
  await notifyRegistryOwner(email, staffUser, {
    type: "Property Registered",
    message: `Property ${parcelId} in ${fields.province} has been registered to you.`,
    relatedRoute: "/registry/mine",
  });

  return parcelId;
}

export async function setPropertyStatus(staffUser, property, status, reason) {
  await updateDoc(doc(db, COLLECTION, property.parcelId), {
    status,
    statusReason: reason || "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });

  await logRegistryAuditEvent({
    type: status === "active" ? "updated" : "suspended",
    registryType: "property",
    recordId: property.parcelId,
    actor: staffUser,
    message: `Status changed to ${status}${reason ? `: ${reason}` : ""}.`,
  });

  if (status === "disputed" || status === "archived") {
    const ownerUserId = await resolveOwnerUserId(property.ownerType, property.ownerUserId, property.ownerBusinessRegistrationNumber);
    const email = ownerUserId ? await getUserEmail(ownerUserId) : null;
    await notifyRegistryOwner(email, staffUser, {
      type: "Property Status Changed",
      message: `Property ${property.parcelId} is now ${status}${reason ? `: ${reason}` : "."}`,
      relatedRoute: "/registry/mine",
    });
  }
}

export async function transferProperty(staffUser, property, newOwner, reason) {
  const updates = {
    ownerType: newOwner.type,
    status: "transferred",
    statusReason: "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  };
  if (newOwner.type === "citizen") {
    updates.ownerUserId = newOwner.userId;
    updates.ownerBusinessRegistrationNumber = null;
  } else {
    updates.ownerBusinessRegistrationNumber = newOwner.registrationNumber;
    updates.ownerUserId = null;
  }

  await updateDoc(doc(db, COLLECTION, property.parcelId), updates);

  await addDoc(collection(db, COLLECTION, property.parcelId, "transfers"), {
    fromOwnerType: property.ownerType,
    fromOwnerId: property.ownerType === "citizen" ? property.ownerUserId : property.ownerBusinessRegistrationNumber,
    toOwnerType: newOwner.type,
    toOwnerId: newOwner.type === "citizen" ? newOwner.userId : newOwner.registrationNumber,
    reason: reason || "",
    transferredBy: staffUser.uid,
    transferredAt: serverTimestamp(),
  });

  await logRegistryAuditEvent({
    type: "ownership_transferred",
    registryType: "property",
    recordId: property.parcelId,
    actor: staffUser,
    message: `Ownership transferred to ${newOwner.type === "citizen" ? newOwner.firstName || newOwner.email : newOwner.businessName}.`,
  });

  const newOwnerUserId = await resolveOwnerUserId(newOwner.type, newOwner.userId, newOwner.registrationNumber);
  const newOwnerEmail = newOwner.type === "citizen" ? newOwner.email : (newOwnerUserId ? await getUserEmail(newOwnerUserId) : null);
  await notifyRegistryOwner(newOwnerEmail, staffUser, {
    type: "Property Ownership Transferred",
    message: `Property ${property.parcelId} has been transferred to you.`,
    relatedRoute: "/registry/mine",
  });

  const previousOwnerUserId = await resolveOwnerUserId(property.ownerType, property.ownerUserId, property.ownerBusinessRegistrationNumber);
  const previousOwnerEmail = previousOwnerUserId ? await getUserEmail(previousOwnerUserId) : null;
  await notifyRegistryOwner(previousOwnerEmail, staffUser, {
    type: "Property Ownership Transferred",
    message: `Property ${property.parcelId} has been transferred out of your name.`,
    relatedRoute: "/registry/mine",
  });
}

export async function listTransfers(parcelId) {
  const snapshot = await getDocs(collection(db, COLLECTION, parcelId, "transfers"));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.transferredAt?.toMillis?.() || 0) - (a.transferredAt?.toMillis?.() || 0));
}
