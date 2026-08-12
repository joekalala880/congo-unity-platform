// Shared enums/labels for Congo Unity Platform V8.0 (Agriculture, Land &
// Environment). Kept separate from the V6.0 agricultureTypes.js (which
// backs the pre-existing, untouched agricultureProfiles/
// agriculturalOpportunities collections) since V8.0's Farmer/Cooperative
// Registry is a materially richer, ministry-verified shape — not an
// extension of that thinner self-declared directory.

export const FARM_TYPES = [
  { value: "crop_farming", label: "Crop Farming" },
  { value: "livestock", label: "Livestock" },
  { value: "mixed_farming", label: "Mixed Farming" },
  { value: "aquaculture", label: "Aquaculture" },
  { value: "poultry", label: "Poultry" },
  { value: "horticulture", label: "Horticulture" },
  { value: "other", label: "Other" },
];

export function farmTypeLabel(value) {
  return FARM_TYPES.find((t) => t.value === value)?.label || value;
}

// Suggestions only — crops/livestock are free-text lists, not rules-enforced
// enums (too open-ended to whitelist without being wrong somewhere).
export const COMMON_CROPS = [
  "Cassava", "Maize", "Rice", "Plantain", "Banana", "Beans", "Groundnuts",
  "Palm Oil", "Coffee", "Cocoa", "Cotton", "Sugarcane", "Sweet Potato",
  "Yam", "Vegetables", "Fruit Trees",
];

export const COMMON_LIVESTOCK = [
  "Cattle", "Goats", "Sheep", "Pigs", "Chickens", "Ducks", "Rabbits", "Fish",
];

export const VERIFICATION_STATUS_LABELS = {
  pending: "Pending Review",
  verified: "Verified",
  rejected: "Rejected",
};

export const FARM_STATUS_LABELS = {
  active: "Active",
  suspended: "Suspended",
};

// Agriculture Marketplace / Crop-Produce Listings (V8.0 Phases 4 & 6) —
// these back marketplaceListings.agricultureCategory, reused as-is from
// V6.0 Phase 8, not a new listing collection.
export const AGRICULTURE_MARKETPLACE_CATEGORIES = [
  { value: "crops", label: "Crops" },
  { value: "produce", label: "Produce" },
  { value: "livestock", label: "Livestock" },
  { value: "seeds", label: "Seeds" },
  { value: "fertilizer", label: "Fertilizer" },
  { value: "farm_equipment", label: "Farm Equipment" },
  { value: "tools", label: "Tools" },
  { value: "agricultural_services", label: "Agricultural Services" },
  { value: "transport_logistics", label: "Transport / Logistics" },
  { value: "storage", label: "Storage" },
  { value: "processing_services", label: "Processing Services" },
];

export function agricultureMarketplaceCategoryLabel(value) {
  return AGRICULTURE_MARKETPLACE_CATEGORIES.find((c) => c.value === value)?.label || value;
}

export const AVAILABILITY_STATUS_LABELS = {
  available: "Available",
  reserved: "Reserved",
  sold: "Sold",
  expired: "Expired",
  suspended: "Suspended",
};
