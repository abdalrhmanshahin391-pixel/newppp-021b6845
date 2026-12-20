export type UiLanguage = "en" | "ar";
export const LANG_STORAGE_KEY = "ysmu-lang";

/** The language the site is shown in, always (there is no site-language switch). */
export const SITE_LANGUAGE: UiLanguage = "en";

export function languageFromCookie(cookie: string | undefined): UiLanguage | null {
  const value = cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${LANG_STORAGE_KEY}=`))
    ?.slice(LANG_STORAGE_KEY.length + 1);
  return value === "ar" || value === "en" ? value : null;
}

export function languageCookie(lang: UiLanguage, secure: boolean): string {
  return `${LANG_STORAGE_KEY}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? "; Secure" : ""}`;
}

/**
 * The language the site is shown in right now, outside React (helpers, toasts, thrown errors):
 * the `<html lang>` that LanguageProvider sets (English, SITE_LANGUAGE). English outside a browser.
 * Inside a component, read `useUiLanguage()` instead so the first render matches the server.
 */
export function currentUiLanguage(): UiLanguage {
  try {
    return typeof document !== "undefined" && document.documentElement.lang.startsWith("ar")
      ? "ar"
      : "en";
  } catch {
    return "en";
  }
}

/** A line in the site's language, outside React: `uiText(english, arabic)`. */
export function uiText(en: string, ar: string): string {
  return currentUiLanguage() === "ar" ? ar : en;
}

/** Pick the words for a language: `pickText(ui, english, arabic)`. */
export function pickText(ui: UiLanguage, en: string, ar: string): string {
  return ui === "ar" ? ar : en;
}
