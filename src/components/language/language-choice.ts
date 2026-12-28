import {
  SPOKEN_LANGUAGES,
  searchLanguages,
  spokenLanguage,
  type SpokenLanguage,
} from "../../lib/translate/languages.ts";

/*
 * What the «Your language» list offers and in which order. Pure: the browser's own languages are
 * passed in (useDeviceLanguages).
 */

/** A browser's code that is another name for one on the list. */
const SAME: Record<string, string> = {
  nb: "no",
  tl: "fil",
  iw: "he",
  in: "id",
  ji: "yi",
  jw: "jv",
  mo: "ro",
  sh: "sr-latn",
  cnr: "sr-latn",
  "sr-me": "sr-latn",
  prs: "fa-af",
  kmr: "ku",
  "ku-iq": "ckb",
  "ku-arab": "ckb",
  ak: "tw",
  cmn: "zh",
  yue: "zh-hant",
  "zh-tw": "zh-hant",
  "zh-hk": "zh-hant",
  "zh-mo": "zh-hant",
  // Punjabi in Pakistan is written in the Urdu script.
  "pa-pk": "ur",
  "pa-arab": "ur",
};

/** A device's language ("es-MX", "zh-Hant-HK") on the list, or null. */
export function deviceLanguage(tag: string): SpokenLanguage | null {
  const parts = tag.toLowerCase().replaceAll("_", "-").split("-");
  const base = parts[0];
  const script = parts.find((part, i) => i > 0 && /^[a-z]{4}$/.test(part));
  const region = parts.find((part, i) => i > 0 && /^([a-z]{2}|\d{3})$/.test(part));
  // Everywhere in America but Mexico: the neutral Spanish of the region.
  if (base === "es" && region && region !== "es" && region !== "mx")
    return spokenLanguage("es-419");
  // The script says more than the place: zh-Hans-HK is written in simplified characters.
  for (const form of [script, script ? undefined : region]) {
    if (!form) continue;
    const found = spokenLanguage(SAME[`${base}-${form}`] ?? `${base}-${form}`);
    if (found) return found;
  }
  return spokenLanguage(SAME[base] ?? base);
}

/** The device's languages in its own order, each once. */
export function deviceLanguages(tags: readonly string[]): SpokenLanguage[] {
  const found = tags.flatMap((tag) => deviceLanguage(tag) ?? []);
  return [...new Map(found.map((language) => [language.code, language])).values()];
}

/**
 * The few shown first: the device's own languages, then Arabic and English (what the lessons are
 * written in), then the learner's choice when it is none of these.
 */
export function suggestedLanguages(
  device: readonly SpokenLanguage[],
  chosen: string | null,
): SpokenLanguage[] {
  const own = device.filter(({ code }) => code !== "ar" && code !== "en").slice(0, 3);
  const codes = [...own.map(({ code }) => code), "ar", "en", ...(chosen ? [chosen] : [])];
  return [...new Set(codes)].flatMap((code) => spokenLanguage(code) ?? []);
}

/** The rest of the list, by English name, which every row shows: easy to run through. */
export function otherLanguages(suggested: readonly SpokenLanguage[]): SpokenLanguage[] {
  const shown = new Set(suggested.map(({ code }) => code));
  return SPOKEN_LANGUAGES.filter(({ code }) => !shown.has(code)).sort((a, b) =>
    a.en.localeCompare(b.en, "en"),
  );
}

/** What was typed, best first: "hi" is Hindi before Chinese and Swahili, which only hold it. */
export function foundLanguages(typed: string): SpokenLanguage[] {
  const plain = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("en").trim();
  const wanted = plain(typed);
  const rank = ({ code, en, native }: SpokenLanguage) =>
    code === wanted || plain(en) === wanted || plain(native) === wanted
      ? 0
      : [en, native].some((name) =>
            plain(name)
              .split(/[\s(]+/)
              .some((word) => word.startsWith(wanted)),
          )
        ? 1
        : 2;
  return searchLanguages(typed).sort((a, b) => rank(a) - rank(b));
}

/** The arrow keys go round the list; any other key is not ours. */
export function nextOption(at: number, key: string, count: number): number | null {
  const step = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0;
  if (!step || !count) return null;
  return (at + step + count) % count;
}
