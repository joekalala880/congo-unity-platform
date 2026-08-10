// Shared vocabulary for the Marketplace — keep in sync with the
// allowlists in firestore.rules. Listings/inquiries only — no payment or
// e-commerce processing.

export const MARKETPLACE_CATEGORIES = [
  { value: "agriculture", label: "Agriculture" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "technology", label: "Technology" },
  { value: "construction", label: "Construction" },
  { value: "professional_services", label: "Professional Services" },
  { value: "local_products", label: "Local Products" },
];

export function marketplaceCategoryLabel(value) {
  return MARKETPLACE_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export const LISTING_STATUS_LABELS = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  closed: "Closed",
};

export function listingStatusBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "closed") return "closed";
  return "pending";
}

export const INQUIRY_STATUS_LABELS = {
  new: "New",
  responded: "Responded",
  declined: "Declined",
};
