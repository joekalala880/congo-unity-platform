// Shared vocabulary for the Agriculture Business Hub — keep in sync with
// the allowlists in firestore.rules. Produce and equipment/service
// listings are NOT modeled here — they reuse marketplaceListings
// (category 'agriculture', Phase 8) rather than duplicating it.

export const AGRICULTURE_ROLES = [
  { value: "farmer", label: "Farmer" },
  { value: "cooperative", label: "Cooperative" },
  { value: "buyer", label: "Buyer" },
  { value: "supplier", label: "Supplier" },
];

export function agricultureRoleLabel(value) {
  return AGRICULTURE_ROLES.find((r) => r.value === value)?.label || value;
}

export const AGRICULTURAL_OPPORTUNITY_TYPES = [
  { value: "contract_farming", label: "Contract Farming" },
  { value: "grant", label: "Grant" },
  { value: "training", label: "Training" },
  { value: "equipment_financing", label: "Equipment Financing" },
  { value: "cooperative_support", label: "Cooperative Support" },
  { value: "youth_agriculture", label: "Youth Agriculture Program" },
  { value: "women_in_agriculture", label: "Women in Agriculture Program" },
  { value: "financing", label: "Financing Opportunity" },
];

export function agriculturalOpportunityTypeLabel(value) {
  return AGRICULTURAL_OPPORTUNITY_TYPES.find((o) => o.value === value)?.label || value;
}
