import {
  baseCode,
  SPOKEN_LANGUAGES,
  spokenLanguage,
  type SpokenLanguage,
} from "../../lib/translate/languages.ts";
import { ALSO, MOST_SPOKEN, REGIONS, placesOf } from "./language-facts.ts";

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
 * The language to offer in one tap: the learner's own choice, else the device's first language that
 * is not English, else (a phone kept in English, as in India or Armenia) the main language of the
 * country its clock is set to, else English or Arabic as the device has it.
 */
export function likelyLanguage(
  device: readonly SpokenLanguage[],
  country: string | null,
  chosen: string | null,
): SpokenLanguage {
  const local = country ? languagesOf(country) : [];
  const arabicPhone = device[0]?.code === "ar";
  const code =
    chosen ??
    (arabicPhone ? "ar" : undefined) ??
    device.find((language) => language.code !== "en")?.code ??
    local[0]?.code ??
    device[0]?.code ??
    "ar";
  return spokenLanguage(code) ?? SPOKEN_LANGUAGES[0];
}

/** The languages of a country, the most spoken or the ones it is the home of first. */
export function languagesOf(country: string): SpokenLanguage[] {
  const known = MOST_SPOKEN[country];
  if (known) return known.split(" ").flatMap((code) => spokenLanguage(code) ?? []);
  const at = ({ code }: SpokenLanguage) => placesOf(code).indexOf(country);
  return SPOKEN_LANGUAGES.filter((language) => at(language) >= 0).sort(
    (a, b) => Math.min(at(a), 1) - Math.min(at(b), 1),
  );
}

/** Shown when the device says little, so the first cards are never only two. */
const COMMON = ["es-419", "fr", "hi", "tr", "ru", "pt-br", "id", "zh"];
const SHOWN = 8;

/**
 * The few shown first: the likely one, the device's own, Arabic and English (what the lessons are
 * written in), the languages of the learner's country, then the most common ones up to eight.
 */
export function suggestedLanguages(
  device: readonly SpokenLanguage[],
  country: string | null,
  chosen: string | null,
): SpokenLanguage[] {
  const codes = [
    likelyLanguage(device, country, chosen).code,
    ...device.slice(0, 3).map(({ code }) => code),
    "ar",
    "en",
    ...(country ? languagesOf(country).slice(0, 3) : []).map(({ code }) => code),
  ];
  // One Spanish is enough here: the learner's own when it is already among them.
  const bases = new Set(codes.map(baseCode));
  codes.push(...COMMON.filter((code) => !bases.has(baseCode(code))));
  return [...new Set(codes)].slice(0, SHOWN).flatMap((code) => spokenLanguage(code) ?? []);
}

/** The languages of a part of the world, by English name. */
export function regionLanguages(id: string): SpokenLanguage[] {
  const places = new Set<string>(REGIONS.find((region) => region.id === id)?.places.split(" "));
  return SPOKEN_LANGUAGES.filter(({ code }) =>
    placesOf(code).some((place) => places.has(place)),
  ).sort((a, b) => a.en.localeCompare(b.en, "en"));
}

// ---- search ---------------------------------------------------------------------------------------

/** One way to write a name: no marks, small letters, the Arabic forms of a letter as one. */
export function plainName(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\p{M}ʻʼ'’ـ]/gu, "")
    .toLocaleLowerCase("en")
    .replace(/ı/g, "i")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();
}

const wordsOf = (text: string) =>
  plainName(text)
    .split(/[\s()،,-]+/)
    .filter(Boolean)
    // «الهند» is found by «هند» too.
    .flatMap((word) => (/^ال.{3}/.test(word) ? [word, word.slice(2)] : [word]));

type Entry = {
  language: SpokenLanguage;
  whole: string[];
  names: string[];
  also: string[];
  home: string[];
  places: string[];
};
let index: Entry[] | null = null;

/** Built once, on the first letter: names in the language, English and Arabic, and the countries. */
function entries(): Entry[] {
  if (index) return index;
  const naming = (locale: string, type: "language" | "region") => {
    try {
      const names = new Intl.DisplayNames([locale], { type, fallback: "none" });
      return (code: string) => names.of(code) ?? "";
    } catch {
      return () => "";
    }
  };
  const arabic = naming("ar", "language");
  const countries = [naming("en", "region"), naming("ar", "region")];
  const country = (code: string) => countries.flatMap((name) => wordsOf(name(code)));
  index = SPOKEN_LANGUAGES.map((language) => {
    const names = [language.en, language.native, arabic(language.code)];
    const [home, ...others] = placesOf(language.code);
    return {
      language,
      whole: [language.code, ...names.map(plainName)],
      names: names.flatMap(wordsOf),
      also: wordsOf(ALSO[language.code] ?? ""),
      home: home ? country(home) : [],
      places: others.flatMap(country),
    };
  });
  return index;
}

/** Letters to change, add, drop or swap to make one word of the other; `most` + 1 when more. */
export function lettersApart(a: string, b: string, most: number): number {
  if (Math.abs(a.length - b.length) > most) return most + 1;
  let before: number[] = [];
  let last = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j - 1] + 1, last[j] + 1, last[j - 1] + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = last;
    last = row;
  }
  return last[b.length];
}

/**
 * What was typed, best first: a language's own name in any writing, its English or Arabic one, or a
 * country where it is spoken («المكسيك», "Nepal"). A small slip still finds it ("spansh", "hindhi"),
 * but only when nothing is spelt that way.
 */
export function foundLanguages(typed: string): SpokenLanguage[] {
  const wanted = plainName(typed);
  if (!wanted) return [];
  const starts = (words: string[]) => words.some((word) => word.startsWith(wanted));
  const rank = ({ whole, names, also, home, places }: Entry): number => {
    if (whole.includes(wanted)) return 0;
    if (starts(names) || whole.some((name) => name.startsWith(wanted))) return 1;
    if (starts(home)) return 2;
    if (starts(also)) return 3;
    if (starts(places)) return 4;
    // Two words ("mexican spanish", "south korea") that all belong to it.
    const parts = wanted.split(/\s+/);
    const all = [...names, ...also, ...home, ...places];
    if (parts.length > 1 && parts.every((part) => all.some((word) => word.startsWith(part))))
      return 5;
    return wanted.length > 2 && whole.some((name) => name.includes(wanted)) ? 6 : 9;
  };
  const sorted = (list: { language: SpokenLanguage; at: number }[], limit: number) =>
    list
      .filter(({ at }) => at < limit)
      .sort((a, b) => a.at - b.at)
      .map(({ language }) => language);
  const exact = sorted(
    entries().map((entry) => ({ language: entry.language, at: rank(entry) })),
    9,
  );
  if (exact.length || wanted.length < 4) return exact;
  const most = wanted.length > 6 ? 2 : 1;
  const slip = (words: string[]) =>
    Math.min(
      most + 1,
      // The start of a longer word counts, as it does without a slip.
      ...words.flatMap((word) => [
        lettersApart(wanted, word, most),
        lettersApart(wanted, word.slice(0, wanted.length), most),
      ]),
    );
  return sorted(
    entries().map(({ language, names, also, home, places }) => ({
      language,
      at: Math.min(slip([...names, ...also]), slip([...home, ...places]) + 0.5),
    })),
    most + 0.6,
  );
}

/**
 * Where an arrow key goes among cards `columns` to a row; any other key is not ours. In a list read
 * from the right the left arrow goes forward.
 */
export function nextOption(
  at: number,
  key: string,
  count: number,
  columns = 1,
  rtl = false,
): number | null {
  if (!count) return null;
  if (key === "ArrowDown" || key === "ArrowUp") {
    const to = at + (key === "ArrowDown" ? columns : -columns);
    if (columns === 1) return (to + count) % count;
    return to >= 0 && to < count ? to : key === "ArrowDown" ? count - 1 : 0;
  }
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  return step ? (at + (rtl ? -step : step) + count) % count : null;
}
