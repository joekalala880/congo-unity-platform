import { createContext } from "react";

// Split from LanguageContext.jsx / useLanguage.js so each of those files
// exports only a component or only a hook — mixing both in one file trips
// react-refresh's only-export-components rule.
export const LanguageContext = createContext(null);
