import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { I18nextProvider } from "react-i18next";
import { createUiI18n } from "@/i18n";
import {
  LANG_STORAGE_KEY,
  SITE_LANGUAGE,
  languageCookie,
  type UiLanguage,
} from "@/lib/ui-language";

export type Lang = UiLanguage;
type Ctx = { lang: Lang; setLang: (lang: Lang) => void; toggle: () => void };
const LanguageContext = createContext<Ctx | null>(null);

/**
 * The site is always shown in English (owner's decision, Dec 20 2026): there is no site-language
 * switch any more. The learner's own language («Your language», lib/learner-language) still sets
 * what Uzywa explains and translates in. A visitor who had picked Arabic for the site before is
 * moved to English on their next visit: the old cookie and stored choice are overwritten.
 * `setLang` stays for the callers that still pass a language; it always applies English.
 */
export function LanguageProvider({
  children,
}: {
  children: ReactNode;
  /** Ignored: kept so older callers still compile. */
  initialLang?: Lang;
}) {
  const [i18n] = useState(() => createUiI18n(SITE_LANGUAGE));
  const apply = useCallback(() => {
    document.documentElement.lang = SITE_LANGUAGE;
    document.documentElement.dir = "ltr";
    if (i18n.language !== SITE_LANGUAGE) void i18n.changeLanguage(SITE_LANGUAGE);
    document.cookie = languageCookie(SITE_LANGUAGE, location.protocol === "https:");
    try {
      localStorage.setItem(LANG_STORAGE_KEY, SITE_LANGUAGE);
    } catch {
      /* Storage may be blocked. */
    }
  }, [i18n]);

  useLayoutEffect(() => {
    apply();
  }, [apply]);

  const value = useMemo<Ctx>(
    () => ({ lang: SITE_LANGUAGE, setLang: () => apply(), toggle: () => apply() }),
    [apply],
  );
  return (
    <I18nextProvider i18n={i18n}>
      <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
    </I18nextProvider>
  );
}

export function useLang(): Ctx {
  return useContext(LanguageContext) ?? { lang: "en", setLang: () => {}, toggle: () => {} };
}
