// Shared between the citizen application form/portal and the admin review
// queue — keep in sync with the allowlists in firestore.rules.
export const SERVICE_TYPES = {
  birth_certificate: {
    label: "Birth Certificate Request",
    route: "birth-certificate",
  },
  passport: {
    label: "Passport Application / Renewal",
    route: "passport",
  },
  driver_license: {
    label: "Driver's License Services",
    route: "driver-license",
  },
};

export const STATUS_LABELS = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under Review",
  more_information_required: "More Information Required",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

// Returns just the color-key suffix (e.g. "approved") — each page prefixes
// its own scoped badge class (govapp-badge-, govdet-badge-, admapp-badge-)
// so this one mapping stays the single source of truth for which status
// gets which color without forcing every page to share one CSS namespace.
export function statusBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "under_review") return "review";
  if (status === "rejected") return "rejected";
  if (status === "more_information_required") return "info";
  if (status === "withdrawn") return "withdrawn";
  if (status === "submitted") return "submitted";
  return "draft";
}

// Birth-certificate-specific supporting document types. Only
// APPLICANT_ID is strictly required before submission — the rest are
// optional per the spec ("if available" / "optional").
export const BIRTH_CERT_DOCUMENT_TYPES = [
  { value: "applicant_id", label: "Applicant Identification", required: true },
  { value: "proof_of_birth", label: "Proof of Birth", required: false },
  { value: "parent_id", label: "Parent Identification", required: false },
  { value: "affidavit", label: "Supporting Affidavit", required: false },
];

export const DELIVERY_PREFERENCES = [
  { value: "digital", label: "Digital copy only" },
  { value: "pickup", label: "In-person pickup" },
];

// Passport-specific supporting document types. A verified Digital Identity
// and a profile photo are preconditions checked against the citizen's
// profile, not uploads collected here. EXISTING_PASSPORT is only required
// when applicationMode is 'renewal' — enforced in the form, not statically
// here, same pattern as APPLICANT_ID's conditional requirement elsewhere.
export const PASSPORT_DOCUMENT_TYPES = [
  { value: "national_id_or_birth_cert", label: "National ID or Birth Certificate", required: true },
  { value: "existing_passport", label: "Existing Passport (for renewal)", required: false },
  { value: "supporting_document", label: "Supporting Document", required: false },
];

export const PASSPORT_TYPES = [
  { value: "ordinary", label: "Ordinary Passport" },
  { value: "diplomatic", label: "Diplomatic Passport" },
  { value: "service", label: "Service Passport" },
];

export const APPLICATION_MODES = [
  { value: "new", label: "New Application" },
  { value: "renewal", label: "Renewal" },
];

// Driver's-license-specific supporting document types. Digital Identity and
// profile photo are preconditions checked against the citizen's profile
// (same as passport), not uploads collected here. NATIONAL_ID_OR_PASSPORT is
// always required; EXISTING_LICENSE is only required for renewal/replacement/
// upgrade (enforced in the form); MEDICAL_VISION_DOCUMENT is optional unless
// a particular license class requires it (also form-enforced, not statically
// here — same conditional-requirement pattern as the other two services).
export const DRIVER_LICENSE_DOCUMENT_TYPES = [
  { value: "national_id_or_passport", label: "National ID or Passport", required: true },
  { value: "profile_photo", label: "Profile Photo", required: false },
  { value: "existing_license", label: "Existing License (for renewal/replacement/upgrade)", required: false },
  { value: "medical_vision_document", label: "Medical/Vision Document (if required)", required: false },
];

// What kind of driver's-license request this is — drives which extra fields
// the form shows and which document is conditionally required.
export const LICENSE_REQUEST_TYPES = [
  { value: "new", label: "New Driver's License" },
  { value: "renewal", label: "Renewal" },
  { value: "replacement", label: "Replacement (Lost / Stolen / Damaged)" },
  { value: "upgrade", label: "Upgrade License Class" },
];

// Only 'new' requests are exempt from needing an existing license number on
// file — everything else references one.
export const REQUEST_TYPES_REQUIRING_EXISTING_LICENSE = ["renewal", "replacement", "upgrade"];

export const LICENSE_CLASSES = [
  { value: "A", label: "Class A — Motorcycle" },
  { value: "B", label: "Class B — Light Vehicle" },
  { value: "C", label: "Class C — Heavy Goods Vehicle" },
  { value: "D", label: "Class D — Passenger Transport / Bus" },
];

export const REPLACEMENT_REASONS = [
  { value: "lost", label: "Lost" },
  { value: "stolen", label: "Stolen" },
  { value: "damaged", label: "Damaged" },
];

// Which document-type list applies to a given serviceType — lets the
// generic list/detail pages (citizen and admin) render document labels
// without hardcoding a single service's document set.
export const DOCUMENT_TYPES_BY_SERVICE = {
  birth_certificate: BIRTH_CERT_DOCUMENT_TYPES,
  passport: PASSPORT_DOCUMENT_TYPES,
  driver_license: DRIVER_LICENSE_DOCUMENT_TYPES,
};
