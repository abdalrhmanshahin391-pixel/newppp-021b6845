/**
 * The languages a learner can have Uzywa's lessons and book pages in («لغتك»). Arabic is what the
 * lessons are written in, and English has its own reviewed copy on part of them; every other
 * language here is written by the model the first time a learner opens something, then kept for
 * everyone (translate.server.ts). Pure: no React, no database.
 *
 * `script` is how a text in the language must look: an answer without a single letter of it is
 * refused before it is kept.
 */

export type SpokenLanguage = {
  code: string;
  /** Its name in English (also how the model is told which language to write). */
  en: string;
  /** Its own name, as the learner sees it in the list. */
  native: string;
  rtl?: true;
  script: Script;
  /** What the model must know about this form of the language. */
  note?: string;
};

export type Script =
  | "latin"
  | "arabic"
  | "cyrillic"
  | "greek"
  | "hebrew"
  | "armenian"
  | "georgian"
  | "ethiopic"
  | "devanagari"
  | "bengali"
  | "gurmukhi"
  | "gujarati"
  | "oriya"
  | "tamil"
  | "telugu"
  | "kannada"
  | "malayalam"
  | "sinhala"
  | "thai"
  | "lao"
  | "khmer"
  | "myanmar"
  | "han"
  | "japanese"
  | "hangul";

const SCRIPT_LETTERS: Record<Script, RegExp> = {
  latin: /\p{Script=Latin}/u,
  arabic: /\p{Script=Arabic}/u,
  cyrillic: /\p{Script=Cyrillic}/u,
  greek: /\p{Script=Greek}/u,
  hebrew: /\p{Script=Hebrew}/u,
  armenian: /\p{Script=Armenian}/u,
  georgian: /\p{Script=Georgian}/u,
  ethiopic: /\p{Script=Ethiopic}/u,
  devanagari: /\p{Script=Devanagari}/u,
  bengali: /\p{Script=Bengali}/u,
  gurmukhi: /\p{Script=Gurmukhi}/u,
  gujarati: /\p{Script=Gujarati}/u,
  oriya: /\p{Script=Oriya}/u,
  tamil: /\p{Script=Tamil}/u,
  telugu: /\p{Script=Telugu}/u,
  kannada: /\p{Script=Kannada}/u,
  malayalam: /\p{Script=Malayalam}/u,
  sinhala: /\p{Script=Sinhala}/u,
  thai: /\p{Script=Thai}/u,
  lao: /\p{Script=Lao}/u,
  khmer: /\p{Script=Khmer}/u,
  myanmar: /\p{Script=Myanmar}/u,
  han: /\p{Script=Han}/u,
  japanese: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u,
  hangul: /\p{Script=Hangul}/u,
};

export function writtenIn(script: Script, text: string): boolean {
  return SCRIPT_LETTERS[script].test(text);
}

const L = (code: string, en: string, native: string, script: Script = "latin", rtl?: true) =>
  ({ code, en, native, script, ...(rtl ? { rtl } : {}) }) as SpokenLanguage;

/**
 * Arabic and English first (the lessons' own languages), then by how many people speak them, then
 * the others by region. A form of a language that is written its own way (Mexico, Quebec, another
 * alphabet) is a row of its own. Left out: languages without one agreed way to write them, and
 * Dhivehi, Tibetan and Dzongkha, which the checks or the model cannot serve yet.
 */
export const SPOKEN_LANGUAGES: readonly SpokenLanguage[] = [
  L("ar", "Arabic", "العربية", "arabic", true),
  L("en", "English", "English"),
  L("es", "Spanish of Spain", "Español (España)"),
  L("es-mx", "Mexican Spanish", "Español (México)"),
  L("es-419", "Latin American Spanish", "Español (Latinoamérica)"),
  L("fr", "French", "Français"),
  L("pt-br", "Brazilian Portuguese", "Português (Brasil)"),
  L("pt", "European Portuguese", "Português (Portugal)"),
  L("de", "German", "Deutsch"),
  L("it", "Italian", "Italiano"),
  L("tr", "Turkish", "Türkçe"),
  L("ru", "Russian", "Русский", "cyrillic"),
  L("uk", "Ukrainian", "Українська", "cyrillic"),
  L("fa", "Persian", "فارسی", "arabic", true),
  L("ur", "Urdu", "اردو", "arabic", true),
  L("hi", "Hindi", "हिन्दी", "devanagari"),
  L("bn", "Bengali", "বাংলা", "bengali"),
  L("id", "Indonesian", "Bahasa Indonesia"),
  L("ms", "Malay", "Bahasa Melayu"),
  L("zh", "Simplified Chinese", "简体中文", "han"),
  L("zh-hant", "Traditional Chinese", "繁體中文", "han"),
  L("ja", "Japanese", "日本語", "japanese"),
  L("ko", "Korean", "한국어", "hangul"),
  L("vi", "Vietnamese", "Tiếng Việt"),
  L("th", "Thai", "ไทย", "thai"),
  L("fil", "Filipino", "Filipino"),
  L("pl", "Polish", "Polski"),
  L("ro", "Romanian", "Română"),
  L("nl", "Dutch", "Nederlands"),
  L("el", "Greek", "Ελληνικά", "greek"),
  L("cs", "Czech", "Čeština"),
  L("sk", "Slovak", "Slovenčina"),
  L("hu", "Hungarian", "Magyar"),
  L("sv", "Swedish", "Svenska"),
  L("da", "Danish", "Dansk"),
  L("no", "Norwegian", "Norsk"),
  L("fi", "Finnish", "Suomi"),
  L("bg", "Bulgarian", "Български", "cyrillic"),
  L("sr", "Serbian (Cyrillic)", "Српски", "cyrillic"),
  L("hr", "Croatian", "Hrvatski"),
  L("bs", "Bosnian", "Bosanski"),
  L("sl", "Slovenian", "Slovenščina"),
  L("mk", "Macedonian", "Македонски", "cyrillic"),
  L("sq", "Albanian", "Shqip"),
  L("lt", "Lithuanian", "Lietuvių"),
  L("lv", "Latvian", "Latviešu"),
  L("et", "Estonian", "Eesti"),
  L("hy", "Eastern Armenian", "Հայերեն", "armenian"),
  L("ka", "Georgian", "ქართული", "georgian"),
  L("az", "Azerbaijani", "Azərbaycanca"),
  L("kk", "Kazakh", "Қазақша", "cyrillic"),
  L("uz", "Uzbek (Latin)", "Oʻzbekcha"),
  L("ky", "Kyrgyz", "Кыргызча", "cyrillic"),
  L("tg", "Tajik", "Тоҷикӣ", "cyrillic"),
  L("mn", "Mongolian", "Монгол", "cyrillic"),
  L("he", "Hebrew", "עברית", "hebrew", true),
  L("ku", "Kurdish (Kurmanji)", "Kurdî"),
  L("ckb", "Central Kurdish (Sorani)", "کوردیی ناوەندی", "arabic", true),
  L("ps", "Pashto", "پښتو", "arabic", true),
  L("pa", "Punjabi (Gurmukhi)", "ਪੰਜਾਬੀ", "gurmukhi"),
  L("gu", "Gujarati", "ગુજરાતી", "gujarati"),
  L("mr", "Marathi", "मराठी", "devanagari"),
  L("ne", "Nepali", "नेपाली", "devanagari"),
  L("ta", "Tamil", "தமிழ்", "tamil"),
  L("te", "Telugu", "తెలుగు", "telugu"),
  L("kn", "Kannada", "ಕನ್ನಡ", "kannada"),
  L("ml", "Malayalam", "മലയാളം", "malayalam"),
  L("si", "Sinhala", "සිංහල", "sinhala"),
  L("km", "Khmer", "ខ្មែរ", "khmer"),
  L("lo", "Lao", "ລາວ", "lao"),
  L("my", "Burmese", "မြန်မာ", "myanmar"),
  L("sw", "Swahili", "Kiswahili"),
  L("am", "Amharic", "አማርኛ", "ethiopic"),
  L("so", "Somali", "Soomaali"),
  L("ha", "Hausa", "Hausa"),
  L("yo", "Yoruba", "Yorùbá"),
  L("ig", "Igbo", "Igbo"),
  L("zu", "Zulu", "isiZulu"),
  L("af", "Afrikaans", "Afrikaans"),
  L("ca", "Catalan", "Català"),
  // Other forms of languages above.
  L("fr-ca", "Canadian French", "Français (Canada)"),
  L("sr-latn", "Serbian (Latin)", "Srpski (latinica)"),
  L("nn", "Norwegian Nynorsk", "Norsk nynorsk"),
  L("fa-af", "Dari", "دری", "arabic", true),
  L("uz-cyrl", "Uzbek (Cyrillic)", "Ўзбекча (кирилл)", "cyrillic"),
  L("hyw", "Western Armenian", "Արեւմտահայերէն", "armenian"),
  // South and South East Asia.
  L("jv", "Javanese", "Basa Jawa"),
  L("su", "Sundanese", "Basa Sunda"),
  L("ceb", "Cebuano", "Cebuano"),
  L("ilo", "Ilocano", "Ilokano"),
  L("or", "Odia", "ଓଡ଼ିଆ", "oriya"),
  L("as", "Assamese", "অসমীয়া", "bengali"),
  L("mai", "Maithili", "मैथिली", "devanagari"),
  L("sd", "Sindhi", "سنڌي", "arabic", true),
  // Africa.
  L("om", "Oromo", "Afaan Oromoo"),
  L("ti", "Tigrinya", "ትግርኛ", "ethiopic"),
  L("rw", "Kinyarwanda", "Ikinyarwanda"),
  L("rn", "Kirundi", "Ikirundi"),
  L("lg", "Luganda", "Luganda"),
  L("ny", "Chichewa", "Chichewa"),
  L("sn", "Shona", "chiShona"),
  L("xh", "Xhosa", "isiXhosa"),
  L("st", "Southern Sotho", "Sesotho"),
  L("nso", "Northern Sotho", "Sesotho sa Leboa"),
  L("tn", "Tswana", "Setswana"),
  L("ts", "Tsonga", "Xitsonga"),
  L("ss", "Swati", "siSwati"),
  L("mg", "Malagasy", "Malagasy"),
  L("ln", "Lingala", "Lingála"),
  L("wo", "Wolof", "Wolof"),
  L("bm", "Bambara", "Bamanankan"),
  L("tw", "Twi", "Twi"),
  L("ee", "Ewe", "Eʋegbe"),
  L("kab", "Kabyle", "Taqbaylit"),
  // Europe.
  L("be", "Belarusian", "Беларуская", "cyrillic"),
  L("eu", "Basque", "Euskara"),
  L("gl", "Galician", "Galego"),
  L("cy", "Welsh", "Cymraeg"),
  L("ga", "Irish", "Gaeilge"),
  L("gd", "Scottish Gaelic", "Gàidhlig"),
  L("is", "Icelandic", "Íslenska"),
  L("fo", "Faroese", "Føroyskt"),
  L("lb", "Luxembourgish", "Lëtzebuergesch"),
  L("mt", "Maltese", "Malti"),
  L("yi", "Yiddish", "ייִדיש", "hebrew", true),
  // Central Asia and the Caucasus.
  L("tk", "Turkmen", "Türkmençe"),
  L("ug", "Uyghur", "ئۇيغۇرچە", "arabic", true),
  L("tt", "Tatar", "Татарча", "cyrillic"),
  L("ba", "Bashkir", "Башҡортса", "cyrillic"),
  L("ce", "Chechen", "Нохчийн", "cyrillic"),
  // The Americas and the Pacific.
  L("ht", "Haitian Creole", "Kreyòl ayisyen"),
  L("qu", "Quechua", "Runasimi"),
  L("gn", "Guarani", "Avañe’ẽ"),
  L("mi", "Māori", "Te reo Māori"),
  L("sm", "Samoan", "Gagana Sāmoa"),
];

/** Told to the model with the language: which form of it, and how it should sound. */
const NOTES: Record<string, string> = {
  es: "The Spanish of Spain: tú and vosotros, usted for a formal you.",
  "es-mx":
    "The Spanish of Mexico: tú for a familiar you, usted for a formal one, ustedes for several and never vosotros; the simple past for finished actions (entendí, not he entendido); the words Mexicans use (banca, celular, departamento, lentes, hermano menor, un espacio en la agenda, ¿tienes ganas de …?, la guía for a guidebook), never the ones of Spain (gafas, hueco, ¿te apetece …?).",
  "es-419": "Neutral Latin American Spanish: tú and ustedes, never vosotros.",
  "pt-br": "The Portuguese of Brazil: você and Brazilian spelling.",
  pt: "The Portuguese of Portugal: European spelling and words.",
  hi: "Everyday spoken Hindi in Devanagari, with the common word rather than a rare Sanskrit one, and the English loanword where people say it (वार्ड, पार्सल, टिकट, हाफ बोर्ड). तुम for a familiar you, आप for a formal one. Nouns take their oblique form before का, में, से. Verbs agree with who speaks and who is spoken to; when that is not known, a wording without gender (मुझे देर हो गई). Elders and parents take the plural of respect (मेरे पिता). रिवाज़ and आवास are masculine. Although is हालाँकि, never जबकि. Feeling like something is … का मन है. A grammar term is the usual school one (subject कर्ता, object कर्म, passive कर्मवाच्य, infinitive क्रिया का मूल रूप). Revising is दोहराना.",
  ur: "Everyday Urdu in the Urdu script.",
  "fr-ca": "The French of Quebec: its everyday words and standard spelling, with tu.",
  "sr-latn": "Standard Serbian (ekavian) in the Latin alphabet, never in Cyrillic.",
  sr: "Standard Serbian (ekavian) in Cyrillic, never in the Latin alphabet.",
  nn: "Nynorsk, never Bokmål.",
  "fa-af": "The Persian of Afghanistan (Dari), with the words Afghans use.",
  "uz-cyrl": "Uzbek in the Cyrillic alphabet.",
  hyw: "Western Armenian in its traditional spelling, never Eastern Armenian.",
  qu: "Southern Quechua, in the standard spelling of Peru and Bolivia.",
};

/** Other names people look for a language by, beside its own and its English one. */
const ALSO: Record<string, string> = {
  es: "Castilian Castellano",
  "es-mx": "Mexico",
  "es-419": "South America",
  pt: "Portugal",
  "pt-br": "Brazil",
  "fr-ca": "Quebec Québécois",
  nl: "Flemish Vlaams Belgium",
  fa: "Farsi Iran",
  "fa-af": "Persian Farsi Afghanistan",
  zh: "Mandarin 中文 普通话 China",
  "zh-hant": "Mandarin Cantonese 中文 粵語 Taiwan Hong Kong",
  fil: "Tagalog Philippines",
  ceb: "Bisaya Visayan",
  my: "Myanmar",
  bn: "Bangla",
  or: "Oriya",
  no: "Bokmål",
  hr: "Serbo-Croatian",
  "sr-latn": "Montenegrin Crnogorski Serbo-Croatian",
  ku: "Kurmancî Turkey Syria",
  ckb: "Soranî Iraq Iran",
  ps: "Pakhto Pushto Afghanistan",
  om: "Oromiffa",
  ny: "Nyanja Chewa Malawi",
  nso: "Pedi Sepedi",
  tw: "Akan Fante Ghana",
  kab: "Berber Amazigh",
  he: "Ivrit",
};

/** "es" for "es-mx": two forms of one language, so its speakers are not taught it. */
export const baseCode = (code: string) => code.split("-")[0];

const BY_CODE = new Map(
  SPOKEN_LANGUAGES.map((language) => [
    language.code,
    NOTES[language.code] ? { ...language, note: NOTES[language.code] } : language,
  ]),
);

export function spokenLanguage(code: unknown): SpokenLanguage | null {
  return typeof code === "string" ? (BY_CODE.get(code) ?? null) : null;
}

/**
 * The languages whose explanations were written or have passed docs/translation-quality.md. Every
 * other one is marked «Trial» in the list; add its code here once its sample passes.
 */
const PASSED = new Set(["ar", "en"]);
export const isTrial = (code: string): boolean => !PASSED.has(code);

/** A language the model may write in: any of the list but Arabic, which every lesson has. */
export function translatedLanguage(code: unknown): SpokenLanguage | null {
  return code === "ar" ? null : spokenLanguage(code);
}

/** The languages whose name (any of them, or the code) holds what was typed; all for nothing. */
export function searchLanguages(typed: string): SpokenLanguage[] {
  const plain = (value: string) =>
    value
      .normalize("NFD")
      .replace(/[\p{M}ʻʼ'’]/gu, "")
      .toLocaleLowerCase("en")
      .trim();
  const wanted = plain(typed);
  if (!wanted) return [...SPOKEN_LANGUAGES];
  return SPOKEN_LANGUAGES.filter(
    (language) =>
      plain(language.en).includes(wanted) ||
      plain(language.native).includes(wanted) ||
      plain(ALSO[language.code] ?? "").includes(wanted) ||
      language.code === wanted,
  );
}
