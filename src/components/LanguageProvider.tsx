import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { I18nextProvider } from "react-i18next";
import { createUiI18n } from "@/i18n";
import {
  LEARNER_CHANGED_EVENT,
  LEARNER_STORAGE_KEY,
  hasLearnerChoice,
  parseLearnerLanguage,
} from "@/lib/learner-language";
import {
  LANG_STORAGE_KEY,
  languageCookie,
  languageFromCookie,
  type UiLanguage,
} from "@/lib/ui-language";

export type Lang = UiLanguage;
type Ctx = { lang: Lang; setLang: (lang: Lang) => void; toggle: () => void };
const LanguageContext = createContext<Ctx | null>(null);

export function LanguageProvider({
  children,
  initialLang = "en",
}: {
  children: ReactNode;
  initialLang?: Lang;
}) {
  const [lang, setLangState] = useState(initialLang);
  const [i18n] = useState(() => createUiI18n(initialLang));
  const setLang = useCallback(
    (next: Lang) => {
      document.documentElement.lang = next;
      document.documentElement.dir = next === "ar" ? "rtl" : "ltr";
      void i18n.changeLanguage(next);
      try {
        document.cookie = languageCookie(next, location.protocol === "https:");
      } catch {
        /* A document without an origin (about:blank, a sandboxed frame) refuses cookies. */
      }
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        /* Storage may be blocked. */
      }
      setLangState(next);
    },
    [i18n],
  );

  useLayoutEffect(() => {
    let next = initialLang;
    // Migrate existing local-only preferences once; reloads then use the SSR cookie.
    if (!languageFromCookie(document.cookie)) {
      try {
        if (localStorage.getItem(LANG_STORAGE_KEY) === "ar") next = "ar";
      } catch {
        /* optional */
      }
    }
    // The site is shown in «لغتك» (the learner's own language) once the learner has chosen one;
    // there is no separate site-language setting. This also moves learners who had picked a
    // different site language before onto «لغتك», and the cookie keeps the next load in step.
    setLang(learnerChoice() ?? next);
  }, [initialLang, setLang]);

  // «لغتك» can change on this page, in another tab or when the account's saved value arrives on a
  // new device: the site follows each time.
  useEffect(() => {
    const follow = () => {
      const choice = learnerChoice();
      if (choice && choice !== document.documentElement.lang) setLang(choice);
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === LEARNER_STORAGE_KEY) follow();
    };
    window.addEventListener(LEARNER_CHANGED_EVENT, follow);
    window.addEventListener("rita-cloud-sync", follow);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(LEARNER_CHANGED_EVENT, follow);
      window.removeEventListener("rita-cloud-sync", follow);
      window.removeEventListener("storage", onStorage);
    };
  }, [setLang]);

  const value = useMemo(
    () => ({ lang, setLang, toggle: () => setLang(lang === "ar" ? "en" : "ar") }),
    [lang, setLang],
  );
  return (
    <I18nextProvider i18n={i18n}>
      <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
    </I18nextProvider>
  );
}

/** «لغتك» when this device (or the account, through the sync) has a choice; otherwise null. */
function learnerChoice(): Lang | null {
  try {
    const raw = localStorage.getItem(LEARNER_STORAGE_KEY);
    return hasLearnerChoice(raw) ? parseLearnerLanguage(raw) : null;
  } catch {
    return null;
  }
}

export function useLang(): Ctx {
  return useContext(LanguageContext) ?? { lang: "en", setLang: () => {}, toggle: () => {} };
}
