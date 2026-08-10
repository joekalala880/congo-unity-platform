// Shared vocabulary for the National Registry Platform (Version 3.0) — kept
// in sync with the allowlists in firestore.rules. Deliberately 4 SEPARATE
// status vocabularies (one per registry) rather than one shared status
// field, per the spec's "don't overload one status field across unrelated
// workflows" requirement.
export const REGISTRY_ROLE_LABELS = {
  registry_admin: "Registry Administrator",
  citizen_registry_officer: "Citizen Registry Officer",
  business_registry_officer: "Business Registry Officer",
  vehicle_registry_officer: "Vehicle Registry Officer",
  property_registry_officer: "Property Registry Officer",
};

export const NATIONAL_REGISTRY_STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
  archived: "Archived",
};

export const BUSINESS_REGISTRY_STATUS_LABELS = {
  pending: "Pending",
  active: "Active",
  suspended: "Suspended",
  closed: "Closed",
};

export const VEHICLE_REGISTRY_STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
  transferred: "Transferred",
  archived: "Archived",
};

export const PROPERTY_REGISTRY_STATUS_LABELS = {
  active: "Active",
  transferred: "Transferred",
  disputed: "Disputed",
  archived: "Archived",
};

export function badgeSuffix(status) {
  if (status === "active") return "approved";
  if (status === "pending") return "submitted";
  if (status === "suspended" || status === "disputed") return "rejected";
  if (status === "transferred") return "info";
  return "draft"; // closed / archived
}
