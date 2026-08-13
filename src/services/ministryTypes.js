// Client-side mirror of firestore.rules' serviceTypeMinistryCode() — must
// stay in sync with that function. Only the 3 service types that actually
// exist today are mapped; Health/Education/Commerce have no backing
// serviceType yet, so their dashboards show an honest "no services
// configured yet" empty state rather than fabricated data.
export const SERVICE_TYPE_MINISTRY_CODE = {
  birth_certificate: "justice",
  passport: "foreign_affairs",
  driver_license: "transport",
};

export const MINISTRY_ROLE_LABELS = {
  ministry_staff: "Ministry Staff",
  ministry_admin: "Ministry Administrator",
};

// Seed data for the Super Admin's "create ministries" flow — this is
// content to prefill the create form with, not data that exists until an
// admin actually creates it via /admin/ministries (there's no working
// shell this session to run a one-off seed script, so the Ministry Admin
// Dashboard's create form is the only path to get these into Firestore).
export const MINISTRY_SEED_LIST = [
  {
    code: "interior",
    name: "Ministry of Interior",
    description: "Internal affairs, provincial administration, and national identity.",
    serviceTypes: [],
  },
  {
    code: "justice",
    name: "Ministry of Justice",
    description: "Judicial administration and civil records.",
    serviceTypes: ["birth_certificate"],
  },
  {
    code: "foreign_affairs",
    name: "Ministry of Foreign Affairs",
    description: "Diplomatic relations, embassies, and passport services.",
    serviceTypes: ["passport"],
  },
  {
    code: "health",
    name: "Ministry of Health",
    description: "Public health policy and services.",
    serviceTypes: [],
  },
  {
    code: "education",
    name: "Ministry of Education",
    description: "National education policy and schools.",
    serviceTypes: [],
  },
  {
    code: "transport",
    name: "Ministry of Transport",
    description: "Roads, licensing, vehicle registration, and public transportation.",
    serviceTypes: [
      "driver_license", "commercial_transport_permit", "transport_operator_license",
      "freight_permit", "public_transportation_permit",
    ],
  },
  {
    code: "commerce",
    name: "Ministry of Commerce",
    description: "Trade, business registration, and economic policy.",
    serviceTypes: [],
  },
  {
    code: "agriculture",
    name: "Ministry of Agriculture",
    description: "Farmer/cooperative registry, agricultural trade, and rural development.",
    serviceTypes: [],
  },
  {
    code: "environment",
    name: "Ministry of Environment",
    description: "Conservation, forestry, water resources, and environmental permits.",
    serviceTypes: ["environmental_permit", "forestry_permit", "water_use_permit", "waste_management_permit"],
  },
  {
    code: "infrastructure",
    name: "Ministry of Infrastructure",
    description: "National infrastructure registry, public works projects, and utilities.",
    serviceTypes: [],
  },
];
