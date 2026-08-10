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

export const STARTUP_STATUS_LABELS = {
  draft: "Draft",
  pending_approval: "Pending Approval",
  approved: "Approved",
  rejected: "Rejected",
  closed: "Closed",
};

export function startupStatusBadgeSuffix(status) {
  if (status === "approved") return "approved";
  if (status === "rejected") return "rejected";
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
