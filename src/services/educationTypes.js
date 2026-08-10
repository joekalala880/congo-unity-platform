// Shared vocabulary for the Education Platform — keep in sync with the
// allowlists in firestore.rules.

export const SCHOOL_TYPES = [
  { value: "public_school", label: "Public School" },
  { value: "private_school", label: "Private School" },
  { value: "university", label: "University" },
  { value: "college", label: "College" },
  { value: "technical_institute", label: "Technical Institute" },
];

export function schoolTypeLabel(value) {
  return SCHOOL_TYPES.find((t) => t.value === value)?.label || value;
}

export const GRADE_LEVELS = [
  "Pre-Primary", "Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6",
  "Secondary 1", "Secondary 2", "Secondary 3", "Secondary 4", "Secondary 5", "Secondary 6",
  "University / Higher Education", "Other",
];

// ---------- Course Registration (V2) ----------

export const COURSE_REGISTRATION_STATUS_LABELS = {
  registered: "Registered",
  dropped: "Dropped",
};
