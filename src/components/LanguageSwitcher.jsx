import { useLanguage } from "../i18n/useLanguage";

// V10.0 Phase 13 — the visible half of the "flag sensitive translations
// for human review" requirement: switching to an unreviewed language
// shows a small persistent notice rather than silently presenting
// machine-assisted text as finished, reviewed copy.
function LanguageSwitcher() {
  const { language, setLanguage, languages, isReviewed } = useLanguage();

  return (
    <div className="language-switcher">
      <select
        value={language}
        onChange={(e) => setLanguage(e.target.value)}
        aria-label="Choose language"
        className="language-switcher-select"
      >
        {languages.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}{!l.reviewed ? " (beta)" : ""}
          </option>
        ))}
      </select>
      {!isReviewed && (
        <span className="language-switcher-notice">
          Translations for this language are machine-assisted and pending human review.
        </span>
      )}
    </div>
  );
}

export default LanguageSwitcher;
