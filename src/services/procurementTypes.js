// Shared vocabulary for the Procurement Portal — keep in sync with the
// allowlists in firestore.rules. Prototype functionality unless
// officially authorized by a ministry.

export const PROCUREMENT_CATEGORIES = [
  { value: "goods", label: "Goods" },
  { value: "services", label: "Services" },
  { value: "construction", label: "Construction" },
  { value: "consulting", label: "Consulting" },
  { value: "other", label: "Other" },
];

export function procurementCategoryLabel(value) {
  return PROCUREMENT_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export const PROCUREMENT_STATUS_LABELS = {
  draft: "Draft",
  published: "Published",
  closed: "Closed",
};

export const PROCUREMENT_INTEREST_STATUS_LABELS = {
  new: "New",
  reviewed: "Reviewed",
  shortlisted: "Shortlisted",
  declined: "Declined",
};
