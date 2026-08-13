// Shared enums/labels for Congo Unity Platform V9.0 (National
// Infrastructure, Transportation & Smart Cities).

export const INFRASTRUCTURE_TYPES = [
  { value: "road", label: "Road" },
  { value: "bridge", label: "Bridge" },
  { value: "airport", label: "Airport" },
  { value: "port", label: "Port" },
  { value: "railway", label: "Railway" },
  { value: "bus_terminal", label: "Bus Terminal" },
  { value: "hospital", label: "Hospital" },
  { value: "school", label: "School" },
  { value: "government_building", label: "Government Building" },
  { value: "electricity_infrastructure", label: "Electricity Infrastructure" },
  { value: "telecommunications_infrastructure", label: "Telecommunications Infrastructure" },
  { value: "market", label: "Market" },
  { value: "public_facility", label: "Public Facility" },
];

export function infrastructureTypeLabel(value) {
  return INFRASTRUCTURE_TYPES.find((t) => t.value === value)?.label || value;
}

export const INFRASTRUCTURE_STATUS_LABELS = {
  operational: "Operational",
  limited: "Limited",
  under_construction: "Under Construction",
  under_maintenance: "Under Maintenance",
  damaged: "Damaged",
  closed: "Closed",
  planned: "Planned",
};

export const VERIFICATION_STATUS_LABELS = {
  pending: "Pending Review",
  verified: "Verified",
  rejected: "Rejected",
};

export const PROJECT_STAGE_LABELS = {
  proposed: "Proposed",
  approved: "Approved",
  procurement: "Procurement",
  construction: "Construction",
  paused: "Paused",
  completed: "Completed",
  cancelled: "Cancelled",
};

export function projectStageBadgeSuffix(stage) {
  if (stage === "completed") return "verified";
  if (stage === "cancelled" || stage === "paused") return "rejected";
  return "pending";
}

export const INFRASTRUCTURE_REPORT_CATEGORIES = [
  { value: "road_damage", label: "Road Damage" },
  { value: "pothole", label: "Pothole" },
  { value: "broken_bridge", label: "Broken Bridge" },
  { value: "flooded_road", label: "Flooded Road" },
  { value: "water_outage", label: "Water Outage" },
  { value: "electricity_outage", label: "Electricity Outage" },
  { value: "broken_streetlight", label: "Broken Streetlight" },
  { value: "public_building_damage", label: "Public Building Damage" },
  { value: "drainage_problem", label: "Drainage Problem" },
  { value: "waste_problem", label: "Waste Problem" },
  { value: "transportation_problem", label: "Transportation Problem" },
  { value: "other", label: "Other Infrastructure Issue" },
];

export function infrastructureReportCategoryLabel(value) {
  return INFRASTRUCTURE_REPORT_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export const INFRASTRUCTURE_REPORT_STATUS_LABELS = {
  submitted: "Submitted",
  under_review: "Under Review",
  assigned: "Assigned",
  in_progress: "In Progress",
  resolved: "Resolved",
  closed: "Closed",
};

export const SEVERITY_LABELS = { low: "Low", medium: "Medium", high: "High" };

export const TRANSPORT_OPERATOR_TYPES = [
  { value: "bus_company", label: "Bus Company" },
  { value: "taxi_organization", label: "Taxi Organization" },
  { value: "logistics_company", label: "Logistics Company" },
  { value: "freight_company", label: "Freight Company" },
  { value: "ferry_operator", label: "Ferry Operator" },
  { value: "rail_operator", label: "Rail Operator" },
];

export function transportOperatorTypeLabel(value) {
  return TRANSPORT_OPERATOR_TYPES.find((t) => t.value === value)?.label || value;
}

export const TRANSPORT_MODE_LABELS = {
  bus: "Bus", minibus: "Minibus", rail: "Rail", ferry: "Ferry", taxi: "Taxi",
};

export const VEHICLE_INSPECTION_STATUS_LABELS = {
  pending: "Pending", passed: "Passed", failed: "Failed", expired: "Expired",
};

export const UTILITY_PROVIDER_TYPES = [
  { value: "electricity_provider", label: "Electricity Provider" },
  { value: "telecom_provider", label: "Telecom Provider" },
  { value: "public_utility_office", label: "Public Utility Office" },
];

export function utilityProviderTypeLabel(value) {
  return UTILITY_PROVIDER_TYPES.find((t) => t.value === value)?.label || value;
}
