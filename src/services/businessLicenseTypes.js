// Shared vocabulary for business licensing — keep in sync with
// firestore.rules. licenseType/issuingAuthority are free text (not a
// closed enum) since the actual DRC licensing categories aren't verified;
// these are prototype/example values only.
export const LICENSE_TYPE_SUGGESTIONS = [
  "Operating License",
  "Import/Export Permit",
  "Health & Safety Permit",
  "Food Handling Permit",
  "Environmental Permit",
  "Construction Permit",
];

export const LICENSE_STATUS_LABELS = {
  pending: "Pending Review",
  active: "Active",
  expired: "Expired",
  suspended: "Suspended",
  revoked: "Revoked",
  rejected: "Rejected",
};

// Matches the crisis-status-* badge suffixes already defined in
// CrisisForms.css (pending/review/verified/rejected/resolved/archived) —
// reused here rather than adding a near-duplicate stylesheet.
export function licenseStatusBadgeSuffix(status) {
  if (status === "active") return "verified";
  if (status === "suspended" || status === "revoked" || status === "rejected") return "rejected";
  if (status === "expired") return "archived";
  return "pending";
}

export function isLicenseExpiringSoon(license, thresholdDays = 60) {
  if (license.status !== "active" || !license.expirationDate) return false;
  const expiration = new Date(license.expirationDate);
  if (Number.isNaN(expiration.getTime())) return false;
  const daysRemaining = (expiration.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
  return daysRemaining >= 0 && daysRemaining <= thresholdDays;
}
