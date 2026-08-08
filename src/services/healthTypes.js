// Shared vocabulary for the Health Platform — keep in sync with the
// allowlists in firestore.rules.

export const FACILITY_TYPES = [
  { value: "public_hospital", label: "Public Hospital" },
  { value: "private_hospital", label: "Private Hospital" },
  { value: "clinic", label: "Clinic" },
  { value: "health_center", label: "Health Center" },
  { value: "specialized_center", label: "Specialized Treatment Center" },
];

export function facilityTypeLabel(value) {
  return FACILITY_TYPES.find((t) => t.value === value)?.label || value;
}

export const PROFESSION_TYPES = [
  { value: "doctor", label: "Doctor" },
  { value: "nurse", label: "Nurse" },
  { value: "pharmacist", label: "Pharmacist" },
  { value: "dentist", label: "Dentist" },
  { value: "lab_staff", label: "Laboratory Staff" },
];

export function professionTypeLabel(value) {
  return PROFESSION_TYPES.find((t) => t.value === value)?.label || value;
}

export const VERIFICATION_STATUS_LABELS = {
  pending: "Pending Verification",
  verified: "Verified",
  rejected: "Rejected",
};

export function verificationBadgeSuffix(status) {
  if (status === "verified") return "verified";
  if (status === "rejected") return "rejected";
  return "pending";
}

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "Unknown"];

// ---------- Medical Appointments (V2) ----------

export const APPOINTMENT_STATUS_LABELS = {
  requested: "Requested",
  confirmed: "Confirmed",
  rescheduled: "Rescheduled",
  cancelled: "Cancelled",
  completed: "Completed",
  no_show: "No-Show",
};

export function appointmentStatusBadgeSuffix(status) {
  if (status === "confirmed" || status === "completed") return "verified";
  if (status === "rescheduled") return "pending";
  if (status === "cancelled" || status === "no_show") return "rejected";
  return "pending";
}
