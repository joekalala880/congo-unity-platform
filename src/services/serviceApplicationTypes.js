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
  police_clearance: {
    label: "Police Clearance Certificate",
    route: "police-clearance",
  },
  marriage_certificate: {
    label: "Marriage Certificate Request",
    route: "marriage-certificate",
  },
  death_certificate: {
    label: "Death Certificate Request",
    route: "death-certificate",
  },
  residence_certificate: {
    label: "Residence Certificate Request",
    route: "residence-certificate",
  },
  civil_record_correction: {
    label: "Civil Record Correction Request",
    route: "civil-record-correction",
  },
  environmental_permit: {
    label: "Environmental Permit Application",
    route: "environmental-permit",
  },
  forestry_permit: {
    label: "Forestry Permit Application",
    route: "forestry-permit",
  },
  water_use_permit: {
    label: "Water-Use Permit Application",
    route: "water-use-permit",
  },
  waste_management_permit: {
    label: "Waste-Management Permit Application",
    route: "waste-management-permit",
  },
  commercial_transport_permit: {
    label: "Commercial Transport Permit Application",
    route: "commercial-transport-permit",
  },
  transport_operator_license: {
    label: "Transport Operator License Application",
    route: "transport-operator-license",
  },
  freight_permit: {
    label: "Freight Permit Application",
    route: "freight-permit",
  },
  public_transportation_permit: {
    label: "Public Transportation Permit Application",
    route: "public-transportation-permit",
  },
};

// Mirrors serviceTypeMinistryCode() in firestore.rules exactly — client-
// side gating (which buttons to show, which dashboard a staffer lands on)
// must never disagree with what the rules actually allow.
export function serviceTypeMinistryCode(serviceType) {
  if (serviceType === "birth_certificate") return "justice";
  if (serviceType === "passport") return "foreign_affairs";
  if (serviceType === "driver_license") return "transport";
  if (["police_clearance", "marriage_certificate", "death_certificate", "residence_certificate", "civil_record_correction"].includes(serviceType)) {
    return "justice";
  }
  if (["environmental_permit", "forestry_permit", "water_use_permit", "waste_management_permit"].includes(serviceType)) {
    return "environment";
  }
  if (["commercial_transport_permit", "transport_operator_license", "freight_permit", "public_transportation_permit"].includes(serviceType)) {
    return "transport";
  }
  return null;
}

// Justice, Civil Status & Public Safety Platform (V7.0) — the 4 simple
// civil status types share ONE generic form page (CivilStatusApplication.jsx)
// rather than 4 near-identical page files, unlike birth_certificate/
// passport/driver_license which each have enough service-specific fields
// and conditional logic to warrant their own dedicated page. This list
// drives that generic page's serviceType-aware field set.
export const CIVIL_STATUS_SERVICE_TYPES = [
  "marriage_certificate",
  "death_certificate",
  "residence_certificate",
  "civil_record_correction",
];

// V8.0 — same "one generic form, no near-duplicate pages" reuse the 4
// civil status types already established, applied to the 4 Environment
// permit types (EnvironmentalPermitApplication.jsx).
export const ENVIRONMENTAL_PERMIT_SERVICE_TYPES = [
  "environmental_permit",
  "forestry_permit",
  "water_use_permit",
  "waste_management_permit",
];

// V9.0 — same "one generic form" reuse, applied to the 4 Transport permit
// types (TransportPermitApplication.jsx).
export const TRANSPORT_PERMIT_SERVICE_TYPES = [
  "commercial_transport_permit",
  "transport_operator_license",
  "freight_permit",
  "public_transportation_permit",
];

export const STATUS_LABELS = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under Review",
  more_information_required: "More Information Required",
  approved: "Approved",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
  // Permit-specific (V8.0) — the shared status field has no rules-level
  // enum (see firestore.rules' comment on serviceApplications' decider
  // update branch), so these are usable the moment a decider sets them.
  expired: "Expired",
  renewed: "Renewed",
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
  if (status === "expired") return "rejected";
  if (status === "renewed") return "approved";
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

// Police-clearance-specific supporting document types (Justice Platform,
// V7.0). Digital Identity is a precondition checked against the citizen's
// profile, same as passport/driver_license — not collected here.
export const POLICE_CLEARANCE_DOCUMENT_TYPES = [
  { value: "national_id_or_passport", label: "National ID or Passport", required: true },
  { value: "proof_of_address", label: "Proof of Address", required: false },
  { value: "supporting_document", label: "Supporting Document", required: false },
];

// Civil-status document types — one shared list, since marriage/death/
// residence/correction requests all ask for broadly the same kind of
// supporting evidence rather than each needing its own bespoke set.
export const CIVIL_STATUS_DOCUMENT_TYPES = [
  { value: "applicant_id", label: "Applicant Identification", required: true },
  { value: "supporting_record", label: "Supporting Record (e.g. prior certificate, affidavit)", required: false },
  { value: "supporting_document", label: "Additional Supporting Document", required: false },
];

export const RELATIONSHIP_TO_DECEASED_OPTIONS = [
  { value: "spouse", label: "Spouse" },
  { value: "child", label: "Child" },
  { value: "parent", label: "Parent" },
  { value: "sibling", label: "Sibling" },
  { value: "other_relative", label: "Other Relative" },
  { value: "legal_representative", label: "Legal Representative" },
];

export const CORRECTION_RECORD_TYPES = [
  { value: "birth_certificate", label: "Birth Certificate" },
  { value: "marriage_certificate", label: "Marriage Certificate" },
  { value: "death_certificate", label: "Death Certificate" },
];

// Environment permit document types — one shared list across all 4 permit
// types, same "broadly the same kind of supporting evidence" reasoning as
// CIVIL_STATUS_DOCUMENT_TYPES above.
export const ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES = [
  { value: "applicant_id", label: "Applicant Identification", required: true },
  { value: "site_or_activity_plan", label: "Site/Activity Plan (if applicable)", required: false },
  { value: "supporting_document", label: "Additional Supporting Document", required: false },
];

// Transport permit document types — same shared-list reasoning as
// ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES above.
export const TRANSPORT_PERMIT_DOCUMENT_TYPES = [
  { value: "applicant_id", label: "Applicant Identification", required: true },
  { value: "vehicle_or_fleet_document", label: "Vehicle/Fleet Document (if applicable)", required: false },
  { value: "supporting_document", label: "Additional Supporting Document", required: false },
];

// Which document-type list applies to a given serviceType — lets the
// generic list/detail pages (citizen and admin) render document labels
// without hardcoding a single service's document set.
export const DOCUMENT_TYPES_BY_SERVICE = {
  birth_certificate: BIRTH_CERT_DOCUMENT_TYPES,
  passport: PASSPORT_DOCUMENT_TYPES,
  driver_license: DRIVER_LICENSE_DOCUMENT_TYPES,
  police_clearance: POLICE_CLEARANCE_DOCUMENT_TYPES,
  marriage_certificate: CIVIL_STATUS_DOCUMENT_TYPES,
  death_certificate: CIVIL_STATUS_DOCUMENT_TYPES,
  residence_certificate: CIVIL_STATUS_DOCUMENT_TYPES,
  civil_record_correction: CIVIL_STATUS_DOCUMENT_TYPES,
  environmental_permit: ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES,
  forestry_permit: ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES,
  water_use_permit: ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES,
  waste_management_permit: ENVIRONMENTAL_PERMIT_DOCUMENT_TYPES,
  commercial_transport_permit: TRANSPORT_PERMIT_DOCUMENT_TYPES,
  transport_operator_license: TRANSPORT_PERMIT_DOCUMENT_TYPES,
  freight_permit: TRANSPORT_PERMIT_DOCUMENT_TYPES,
  public_transportation_permit: TRANSPORT_PERMIT_DOCUMENT_TYPES,
};
