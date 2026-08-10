import { addDoc, collection, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "firebase/firestore";
import { db } from "../firebase";
import { getUserEmail, logRegistryAuditEvent, notifyRegistryOwner } from "./registryAuditService";

const COLLECTION = "vehicleRegistry";
const PUBLIC_COLLECTION = "publicVehicleVerifications";

export async function getVehicle(vin) {
  const snap = await getDoc(doc(db, COLLECTION, vin));
  return snap.exists() ? { vin: snap.id, ...snap.data() } : null;
}

export async function listVehicles() {
  const snapshot = await getDocs(collection(db, COLLECTION));
  return snapshot.docs.map((d) => ({ vin: d.id, ...d.data() }));
}

export async function listMyVehicles(userId) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("ownerUserId", "==", userId)));
  return snapshot.docs.map((d) => ({ vin: d.id, ...d.data() }));
}

// Best-effort uniqueness check for plateNumber — VIN (the doc ID) is the
// one the rules actually enforce; see the firestore.rules comment on this
// collection for why plateNumber can't be the doc ID instead.
export async function isPlateNumberTaken(plateNumber) {
  const snapshot = await getDocs(query(collection(db, COLLECTION), where("plateNumber", "==", plateNumber)));
  return !snapshot.empty;
}

export async function registerVehicle(staffUser, owner, fields) {
  if (!fields.vin?.trim()) throw new Error("VIN is required.");
  if (!fields.plateNumber?.trim()) throw new Error("Plate number is required.");
  if (!owner?.userId || !owner?.citizenId) throw new Error("An owner must be selected.");

  const vin = fields.vin.trim().toUpperCase();
  const existing = await getDoc(doc(db, COLLECTION, vin));
  if (existing.exists()) throw new Error(`A vehicle with VIN ${vin} is already registered.`);
  if (await isPlateNumberTaken(fields.plateNumber.trim())) {
    throw new Error(`Plate number ${fields.plateNumber.trim()} is already registered to another vehicle.`);
  }

  await setDoc(doc(db, COLLECTION, vin), {
    vin,
    plateNumber: fields.plateNumber.trim(),
    make: fields.make.trim(),
    model: fields.model.trim(),
    year: parseInt(fields.year, 10),
    ownerUserId: owner.userId,
    ownerCitizenId: owner.citizenId,
    status: "active",
    statusReason: "",
    insuranceStatus: fields.insuranceStatus || null,
    inspectionStatus: fields.inspectionStatus || null,
    createdAt: serverTimestamp(),
    createdBy: staffUser.uid,
    updatedAt: serverTimestamp(),
  });
  await setDoc(doc(db, PUBLIC_COLLECTION, fields.plateNumber.trim()), {
    plateNumber: fields.plateNumber.trim(),
    status: "active",
  });

  await logRegistryAuditEvent({
    type: "created",
    registryType: "vehicle",
    recordId: vin,
    actor: staffUser,
    message: `${fields.make} ${fields.model} (${fields.year}) registered with plate ${fields.plateNumber}.`,
  });

  await notifyRegistryOwner(owner.email, staffUser, {
    type: "Vehicle Registered",
    message: `${fields.make} ${fields.model} (plate ${fields.plateNumber}) has been registered to you.`,
    relatedRoute: "/registry/mine",
  });

  return vin;
}

export async function setVehicleStatus(staffUser, vehicle, status, reason) {
  await updateDoc(doc(db, COLLECTION, vehicle.vin), {
    status,
    statusReason: reason || "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });
  await updateDoc(doc(db, PUBLIC_COLLECTION, vehicle.plateNumber), { status });

  await logRegistryAuditEvent({
    type: status === "active" ? "updated" : "suspended",
    registryType: "vehicle",
    recordId: vehicle.vin,
    actor: staffUser,
    message: `Status changed to ${status}${reason ? `: ${reason}` : ""}.`,
  });

  if (status === "suspended") {
    const email = await getUserEmail(vehicle.ownerUserId);
    await notifyRegistryOwner(email, staffUser, {
      type: "Vehicle Registration Suspended",
      message: `Your vehicle (plate ${vehicle.plateNumber}) registration has been suspended${reason ? `: ${reason}` : "."}`,
      relatedRoute: "/registry/mine",
    });
  }
}

// Ownership transfer — updates the main record AND appends to the
// transfers subcollection in the same call, so the history is always
// reconstructable even without cross-document rule atomicity (see the
// firestore.rules comment on this collection).
export async function transferOwnership(staffUser, vehicle, newOwner, reason) {
  if (!newOwner?.userId || !newOwner?.citizenId) throw new Error("A new owner must be selected.");

  await updateDoc(doc(db, COLLECTION, vehicle.vin), {
    ownerUserId: newOwner.userId,
    ownerCitizenId: newOwner.citizenId,
    status: "active",
    statusReason: "",
    updatedAt: serverTimestamp(),
    updatedBy: staffUser.uid,
  });

  await addDoc(collection(db, COLLECTION, vehicle.vin, "transfers"), {
    fromUserId: vehicle.ownerUserId,
    toUserId: newOwner.userId,
    reason: reason || "",
    transferredBy: staffUser.uid,
    transferredAt: serverTimestamp(),
  });

  await logRegistryAuditEvent({
    type: "ownership_transferred",
    registryType: "vehicle",
    recordId: vehicle.vin,
    actor: staffUser,
    message: `Ownership transferred to ${newOwner.firstName || newOwner.email}.`,
  });

  await notifyRegistryOwner(newOwner.email, staffUser, {
    type: "Vehicle Ownership Transferred",
    message: `${vehicle.make} ${vehicle.model} (plate ${vehicle.plateNumber}) has been transferred to you.`,
    relatedRoute: "/registry/mine",
  });
  const previousOwnerEmail = await getUserEmail(vehicle.ownerUserId);
  await notifyRegistryOwner(previousOwnerEmail, staffUser, {
    type: "Vehicle Ownership Transferred",
    message: `${vehicle.make} ${vehicle.model} (plate ${vehicle.plateNumber}) has been transferred out of your name.`,
    relatedRoute: "/registry/mine",
  });
}

export async function listTransfers(vin) {
  const snapshot = await getDocs(collection(db, COLLECTION, vin, "transfers"));
  return snapshot.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (b.transferredAt?.toMillis?.() || 0) - (a.transferredAt?.toMillis?.() || 0));
}

export async function getPublicVerification(plateNumber) {
  const snap = await getDoc(doc(db, PUBLIC_COLLECTION, plateNumber));
  return snap.exists() ? snap.data() : null;
}
