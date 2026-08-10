// Shared vocabulary for the Investment Portal — keep in sync with the
// allowlists in firestore.rules.

export const FUNDING_TYPES = [
  { value: "equity", label: "Equity" },
  { value: "loan", label: "Loan" },
  { value: "partnership", label: "Partnership" },
  { value: "grant", label: "Grant" },
  { value: "other", label: "Other" },
];

export function fundingTypeLabel(value) {
  return FUNDING_TYPES.find((f) => f.value === value)?.label || value;
}

export const OPPORTUNITY_STATUS_LABELS = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  closed: "Closed",
};

export function opportunityStatusBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
  if (status === "closed") return "closed";
  return "pending";
}

export const INTEREST_STATUS_LABELS = {
  new: "New",
  contacted: "Contacted",
  declined: "Declined",
};
