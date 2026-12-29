/**
 * Whether this device already asked the learner for their language (FirstLanguage, or the line above
 * the path, OwnLanguageHint): asked once, never again. Not one of the account's synced keys.
 */
const SEEN = "uz_own_language_hint";

export function languageAsked(): boolean {
  try {
    return typeof window === "undefined" || window.localStorage.getItem(SEEN) === "1";
  } catch {
    return true;
  }
}

export function rememberLanguageAsked(): void {
  try {
    window.localStorage.setItem(SEEN, "1");
  } catch {
    /* a private window: it is closed for this visit */
  }
}

const NEW_MS = 24 * 60 * 60 * 1000;

/** An account made in the last day: its first steps. Older ones are never stopped by a question. */
export function isNewAccount(createdAt: string | undefined, now = Date.now()): boolean {
  const made = Date.parse(createdAt ?? "");
  return Number.isFinite(made) && now - made < NEW_MS;
}
