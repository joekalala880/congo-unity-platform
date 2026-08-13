import { useEffect, useMemo, useState } from "react";
import { DEFAULT_LANGUAGE, FALLBACK_LANGUAGE, LANGUAGES, TRANSLATIONS } from "./translations";
import { LanguageContext } from "./languageContextObject";

const STORAGE_KEY = "congoUnity.language";

function readStoredLanguage() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.some((l) => l.code === stored) ? stored : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(readStoredLanguage);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Storage unavailable (private browsing, etc.) — the language
      // choice just won't persist across reloads, nothing to recover.
    }
  }, [language]);

  const value = useMemo(() => {
    const meta = LANGUAGES.find((l) => l.code === language) || LANGUAGES[0];

    const t = (key) => {
      const table = TRANSLATIONS[language] || {};
      if (table[key]) return table[key];
      const fallbackTable = TRANSLATIONS[FALLBACK_LANGUAGE] || {};
      return fallbackTable[key] || key;
    };

    return {
      language,
      setLanguage: setLanguageState,
      languages: LANGUAGES,
      isReviewed: meta.reviewed,
      t,
    };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}
