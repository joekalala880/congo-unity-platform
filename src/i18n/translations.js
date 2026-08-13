// V10.0 Phase 13 — i18n architecture. Intentionally starts with a small,
// shared set of navigation/UI-chrome keys (see Navbar.jsx, the first
// page migrated onto this) rather than every string in the app at once —
// "move hard-coded strings gradually into translation keys" is the
// spec's own instruction, not an oversight here.
//
// English and French are the DRC's actual official/working languages and
// are fully translated with high confidence. Lingala, Swahili, Tshiluba,
// and Kikongo are included as selectable languages (per spec) but are
// marked `reviewed: false` below: only short, common, low-risk UI words
// are filled in for them, anything missing falls back to French, and
// LanguageContext surfaces a visible "pending human review" notice
// whenever one of them is active. This is the concrete mechanism behind
// the spec's "flag sensitive gov/legal/health translations for human
// review" instruction — nothing here should be read as a claim that Congo
// Unity Platform staff won't need to check every word once fluent
// reviewers are available.
export const LANGUAGES = [
  { code: "fr", label: "Français", reviewed: true },
  { code: "en", label: "English", reviewed: true },
  { code: "ln", label: "Lingala", reviewed: false },
  { code: "sw", label: "Kiswahili", reviewed: false },
  { code: "lu", label: "Tshiluba", reviewed: false },
  { code: "kg", label: "Kikongo", reviewed: false },
];

export const DEFAULT_LANGUAGE = "fr";
export const FALLBACK_LANGUAGE = "fr";

export const TRANSLATIONS = {
  fr: {
    nav_home: "Accueil",
    nav_community: "Communauté",
    nav_government_services: "Services gouvernementaux",
    nav_infrastructure: "Infrastructure et transport",
    nav_digital_identity: "Identité numérique",
    nav_notifications: "Notifications",
    nav_assistant: "Assistant",
    nav_dashboard: "Tableau de bord",
    nav_admin: "Admin",
    nav_login: "Connexion",
    nav_register: "S'inscrire",
    nav_logout: "Déconnexion",
    common_loading: "Chargement…",
    common_save: "Enregistrer",
    common_cancel: "Annuler",
    common_search: "Rechercher",
  },
  en: {
    nav_home: "Home",
    nav_community: "Community",
    nav_government_services: "Government Services",
    nav_infrastructure: "Infrastructure & Transport",
    nav_digital_identity: "Digital Identity",
    nav_notifications: "Notifications",
    nav_assistant: "Assistant",
    nav_dashboard: "Dashboard",
    nav_admin: "Admin",
    nav_login: "Login",
    nav_register: "Register",
    nav_logout: "Logout",
    common_loading: "Loading…",
    common_save: "Save",
    common_cancel: "Cancel",
    common_search: "Search",
  },
  // Unreviewed — see the file-level comment above.
  ln: {
    nav_home: "Ndako",
    nav_notifications: "Bosakoli",
    nav_login: "Kokɔta",
    nav_register: "Komikomisa",
    nav_logout: "Kobima",
    common_loading: "Ezali kotambola…",
    common_search: "Koluka",
  },
  sw: {
    nav_home: "Nyumbani",
    nav_notifications: "Arifa",
    nav_login: "Ingia",
    nav_register: "Jisajili",
    nav_logout: "Toka",
    common_loading: "Inapakia…",
    common_save: "Hifadhi",
    common_cancel: "Ghairi",
    common_search: "Tafuta",
  },
  lu: {
    nav_home: "Nzubu",
    nav_login: "Bwela",
    nav_logout: "Umuna",
  },
  kg: {
    nav_home: "Nzo",
    nav_login: "Kota",
    nav_logout: "Vaika",
  },
};
