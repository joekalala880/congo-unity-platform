// V12.0 Phase 31/32/41 — shared with citizen (MySupportTickets.jsx),
// staff (AdminSupportTickets.jsx), and firestore.rules' isValidTicketCategory().
export const TICKET_CATEGORIES = [
  { value: "account", label: "Account Help" },
  { value: "government_services", label: "Government Services" },
  { value: "wallet", label: "Digital Wallet / Documents" },
  { value: "health", label: "Health" },
  { value: "education", label: "Education" },
  { value: "jobs_business", label: "Jobs / Business" },
  { value: "agriculture", label: "Agriculture" },
  { value: "justice", label: "Justice" },
  { value: "infrastructure", label: "Infrastructure" },
  { value: "mobile_offline", label: "Mobile App / Offline" },
  { value: "security", label: "Security Concern" },
  { value: "bug_report", label: "Bug Report" },
  { value: "feedback", label: "Feedback" },
  { value: "other", label: "Other" },
];

export function ticketCategoryLabel(value) {
  return TICKET_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export const TICKET_SEVERITIES = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
  { value: "urgent", label: "Urgent" },
];

export function ticketSeverityLabel(value) {
  return TICKET_SEVERITIES.find((s) => s.value === value)?.label || value;
}

export const TICKET_STATUSES = [
  { value: "open", label: "Open" },
  { value: "assigned", label: "Assigned" },
  { value: "in_progress", label: "In Progress" },
  { value: "escalated", label: "Escalated" },
  { value: "resolved", label: "Resolved" },
  { value: "closed", label: "Closed" },
];

export function ticketStatusLabel(value) {
  return TICKET_STATUSES.find((s) => s.value === value)?.label || value;
}
