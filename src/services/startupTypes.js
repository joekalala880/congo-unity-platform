// Shared vocabulary for the Startup Hub — keep in sync with the
// allowlists in firestore.rules.

export const STARTUP_STAGES = [
  { value: "idea", label: "Idea Stage" },
  { value: "mvp", label: "MVP / Prototype" },
  { value: "early_revenue", label: "Early Revenue" },
  { value: "growth", label: "Growth" },
  { value: "scaling", label: "Scaling" },
];

export function stageLabel(value) {
  return STARTUP_STAGES.find((s) => s.value === value)?.label || value;
}

// "Verification status" at the product level — the field values stay
// pending_approval/approved/rejected/suspended (plus draft/closed for the
// owner-only pre-submission/closure states) to avoid rewriting the whole
// existing owner-drafts lifecycle; only the labels say "Pending"/"Verified"/
// "Rejected"/"Suspended".
export const STARTUP_STATUS_LABELS = {
  draft: "Draft",
  pending_approval: "Pending",
  approved: "Verified",
  rejected: "Rejected",
  suspended: "Suspended",
  closed: "Closed",
};

export function startupStatusBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "rejected" || status === "suspended") return "rejected";
  if (status === "closed") return "closed";
  return "pending";
}

export const PROGRAM_TYPES = [
  { value: "incubator", label: "Incubator" },
  { value: "accelerator", label: "Accelerator" },
  { value: "mentorship_program", label: "Mentorship Program" },
];

export function programTypeLabel(value) {
  return PROGRAM_TYPES.find((p) => p.value === value)?.label || value;
}

export const OPPORTUNITY_TYPES = [
  { value: "grant", label: "Grant" },
  { value: "competition", label: "Competition" },
];

export function opportunityTypeLabel(value) {
  return OPPORTUNITY_TYPES.find((o) => o.value === value)?.label || value;
}
