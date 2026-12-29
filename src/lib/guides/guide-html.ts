// Turns a guide (data) into one HTML document for printing: page size, fonts, header, tables with
// coloured pill headings, the cards and the Arabic note. Pure and string-based, so it runs on the
// server and in node tests. Every piece of text is escaped here; a guide cannot carry HTML.
// The look follows docs in DESIGN.md ("Guides"): ink titles, the site blue for headings and the
// taught term, soft tinted cards, and the Uzywa mark with the name at the top right.
import { armenianText, soundLine } from "../armenian.ts";
import { japaneseSoundLine, japaneseText, readPieces } from "../japanese.ts";
import { JAPANESE_FONTS } from "../japanese-fonts.ts";
import { koreanSoundLine, koreanText } from "../korean.ts";
import { KOREAN_FONTS } from "../korean-fonts.ts";
import { BRAND_NAME, UZYRA_MARK_PATHS, UZYRA_MARK_VIEWBOX } from "../brand.ts";
import {
  sharesJapaneseLetters,
  writesKorean,
  spokenLanguage,
  type SpokenLanguage,
} from "../translate/languages.ts";
import { sectionId } from "./guide-blocks.ts";
import {
  guideSlides,
  parseMarkup,
  plainText,
  type GuideContent,
  type Run,
  type Section,
  type Tone,
} from "./guide-content.ts";

/** Page size in points: the same shape as the reference booklet (close to A5). */
export const PAGE_WIDTH_PT = 439;
export const PAGE_HEIGHT_PT = 621;

export type GuideHtmlOptions = {
  /** Shown in the footer until the owner approves the guide. */
  draft?: boolean;
  /** Where the font files are, ending with a slash. Relative to the HTML file by default. */
  fontBase?: string;
  /**
   * Names every piece of text (data-block / data-seg, see guide-blocks.ts) so a learner's selection
   * maps to the guide. Off for printing: the PDF is the same with or without it.
   */
  anchors?: boolean;
  /**
   * For the study page: the guide as a white sheet on a grey page, a strict content policy and no
   * script. Printing ignores it.
   */
  screen?: boolean;
  /**
   * On screen, the sheet and its parts come in one after another (the free conversation's board,
   * just written). Off for the lessons and for printing; nothing moves with reduced motion.
   */
  reveal?: boolean;
  /**
   * For a learner whose language is neither Arabic nor English (study/seen-guide.ts): which pieces
   * are written in it, so each reads in its own direction, and which are still on their way
   * (`late`, while `waiting`: drawn as a quiet bar until they come). Needs `anchors`.
   */
  reader?: {
    code: string;
    own: ReadonlyMap<string, "whole" | "meaning">;
    late: ReadonlySet<string>;
    waiting?: boolean;
  } | null;
  /**
   * Japanese: Latin letters under the texts too, for the first units (see `sound`). Whether they and the
   * readings above the kanji show is the reader's choice: `data-sounds` on the page.
   */
  latin?: boolean;
  /** The page opens with the sound showing: for printing, where nobody can turn it on. */
  sounds?: boolean;
};

/** Attributes naming a piece of the guide; nothing unless anchors are on and the piece has text. */
type Namer = (block: string | null, seg: string | null, markup?: string) => string;

function namer(on: boolean, reader: GuideHtmlOptions["reader"]): Namer {
  if (!on) return () => "";
  return (block, seg, markup) => {
    const parts: string[] = [];
    if (block) parts.push(` data-block="${block}"`);
    if (seg && (markup === undefined || plainText(markup).trim()))
      parts.push(` data-seg="${seg}"${readerAttributes(reader, seg)}`);
    return parts.join("");
  };
}

const languageOf = (language: SpokenLanguage) =>
  ` lang="${language.code}" dir="${language.rtl ? "rtl" : "ltr"}"`;

/** A piece in the learner's language says so; one still waiting for it is marked. */
function readerAttributes(reader: GuideHtmlOptions["reader"], piece: string): string {
  const language = reader ? spokenLanguage(reader.code) : null;
  if (!reader || !language) return "";
  if (reader.own.get(piece) === "whole") return languageOf(language);
  return reader.waiting && reader.late.has(piece) ? " data-wait" : "";
}

/** The words of a piece as HTML: `piece` is its name, for the language it is written in. */
type Words = (piece: string, markup: string) => string;

function wordsFor(reader: GuideHtmlOptions["reader"]): Words {
  const language = reader ? spokenLanguage(reader.code) : null;
  if (!reader || !language) return (_, markup) => inline(markup);
  // In a right-to-left line, the taught words and the numbers keep their own order. A Japanese or
  // Chinese reader's own text is not drawn as Japanese to learn (its font, its readings), nor a
  // Korean reader's as Korean.
  const say = (markup: string) =>
    runsHtml(
      parseMarkup(markup),
      language.rtl
        ? isolateTaught
        : sharesJapaneseLetters(language.code) || writesKorean(language.code)
          ? written
          : undefined,
    );
  return (piece, markup) => {
    const own = reader.own.get(piece);
    if (own === "whole") return say(markup);
    const dash = own === "meaning" ? markup.indexOf(" — ") : -1;
    if (dash < 0) return inline(markup);
    return `${inline(markup.slice(0, dash))} — <span${languageOf(language)}>${say(markup.slice(dash + 3))}</span>`;
  };
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** "-ing" and "+s" must never break across two lines. */
function keepTogether(escaped: string): string {
  return escaped
    .replace(
      /(^|[\s(])([-+][A-Za-zԱ-և\uac00-\ud7a3]{1,6})(?=$|[\s.,;:!?)։՝])/g,
      '$1<span class="nb">$2</span>',
    )
    .replace(/([+→]) (?=<span class="nb">)/g, "$1&nbsp;");
}

const LATIN_RUN =
  /[-+]?[A-Za-z0-9Ա-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e][A-Za-z0-9Ա-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e'’+/-]*(?:\s+(?:[/+-]\s+)?[A-Za-z0-9Ա-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e][A-Za-z0-9Ա-և\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3\u3131-\u318e'’+/-]*)*/g;

/**
 * The same in a learner's right-to-left page: from the first taught letter to the last one before
 * the learner's own words, with what is between them ("Ça va, merci", "¿Cómo te llamas?").
 */
const TAUGHT_RUN =
  /[-+¿¡]?(?![\u0590-\u08ff\ufb1d-\ufefc])[\p{L}\p{N}](?:[^\u0590-\u08ff\ufb1d-\ufefc]*(?![\u0590-\u08ff\ufb1d-\ufefc])[\p{L}\p{M}\p{N}])?(?:\s?[?!…]+)?/gu;
const isolateTaught = (text: string) => isolateLatin(text, TAUGHT_RUN);

/** Latin words inside an Arabic note keep their own direction, so "he / she / it" stays in order. */
function isolateLatin(text: string, runs: RegExp = LATIN_RUN): string {
  let html = "";
  let end = 0;
  for (const match of text.matchAll(runs)) {
    html +=
      escapeHtml(text.slice(end, match.index)) +
      '<bdi dir="ltr">' +
      escapeHtml(match[0]) +
      "</bdi>";
    end = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(end));
}

/** A stretch of Japanese with the signs written in and around it. */
const JAPANESE_RUN =
  /[「『（〜…]*[0-9]*[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff][0-9 \u200b\u3001-\u3011\u301c\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff…！（）？：]*/g;

/**
 * Japanese in its own font and with the reading of its kanji. The letters of a reading are the
 * stylesheet's (`data-rt`), so what a learner selects, and what the names of the pieces stand for, is the
 * text alone. The table of readings has to be there already (loadReadings); without it the text is plain.
 */
function japaneseHtml(text: string): string {
  const pieces = readPieces(text);
  let place = 0;
  const marks = pieces.map((piece) => {
    const from = place;
    place += piece.text.length;
    return { ...piece, from, to: place };
  });
  const part = (from: number, to: number) =>
    marks
      .filter((mark) => mark.from < to && mark.to > from)
      .map((mark) => {
        const value = escapeHtml(text.slice(Math.max(from, mark.from), Math.min(to, mark.to)));
        return mark.reading && mark.from >= from && mark.to <= to
          ? `<ruby>${value}<rt data-rt="${mark.reading}"></rt></ruby>`
          : value;
      })
      .join("");
  let html = "";
  let end = 0;
  for (const match of text.matchAll(JAPANESE_RUN)) {
    html += keepTogether(escapeHtml(text.slice(end, match.index)));
    end = match.index + match[0].length;
    html += `<span class="ja" lang="ja">${part(match.index, end)}</span>`;
  }
  return html + keepTogether(escapeHtml(text.slice(end)));
}

/** A stretch of Korean with the signs written in and around it: -(으)면, 은/는, “네.” */
const KOREAN_RUN =
  /[-~(“‘]*[0-9]*[\uac00-\ud7a3\u3131-\u318e](?:[\uac00-\ud7a3\u3131-\u318e0-9 /()·~.,!?…“”‘’-]*[\uac00-\ud7a3\u3131-\u318e0-9~.!?…”’)])?/g;
/** An ending (-고, -(으)면, -아요/어요) never breaks after its hyphen. */
const KOREAN_ENDING =
  /(^|[\s(/])(-(?:\([\uac00-\ud7a3]\))?[\uac00-\ud7a3\u3131-\u318e]{1,6}(?:\/[\uac00-\ud7a3]{1,6})?)(?![\uac00-\ud7a3/])/g;

/** Korean in its own font, its lines broken between words only. */
function koreanHtml(text: string): string {
  let html = "";
  let end = 0;
  for (const match of text.matchAll(KOREAN_RUN)) {
    html += keepTogether(escapeHtml(text.slice(end, match.index)));
    end = match.index + match[0].length;
    const run = escapeHtml(match[0]).replace(KOREAN_ENDING, '$1<span class="nb">$2</span>');
    html += `<span class="ko" lang="ko">${run}</span>`;
  }
  return html + keepTogether(escapeHtml(text.slice(end)));
}

const written = (text: string) => keepTogether(escapeHtml(text));
const plain = (text: string) =>
  japaneseText(text) ? japaneseHtml(text) : koreanText(text) ? koreanHtml(text) : written(text);

function runsHtml(runs: Run[], write: (text: string) => string = plain): string {
  return runs
    .map((run) => {
      let html = write(run.text);
      if (run.term) html = `<span class="term">${html}</span>`;
      if (run.strong) html = `<b>${html}</b>`;
      if (run.italic) html = `<i>${html}</i>`;
      return html;
    })
    .join("");
}

const inline = (input: string) => runsHtml(parseMarkup(input));

/** Set for one guide while it is drawn (renderGuideHtml): Latin letters under its Japanese. */
let latinLines = false;

/**
 * How an Armenian or Korean text (or a beginner's Japanese one) is said, kept beside it as an attribute: the
 * stylesheet writes it under the text when the reader asks for it (`data-sounds` on the page), so it is
 * never part of what is selected. An example may go on in another language after a dash; only the
 * language learned is said.
 */
function sound(value: string): string {
  const text = plainText(value).split(" — ")[0];
  const said = japaneseText(text)
    ? latinLines
      ? japaneseSoundLine(text)
      : ""
    : koreanText(text)
      ? koreanSoundLine(text)
      : soundLine(text);
  return said ? ` data-sound="${escapeHtml(said)}"` : "";
}

function tone(value: Tone): string {
  return `tone-${value}`;
}

/** Column shares from how much each column has to hold, never narrower than 16%. */
function widths(columns: string[][]): string[] {
  const weights = columns.map((cells) => {
    const longest = Math.max(...cells.map((cell) => plainText(cell).length), 6);
    return Math.min(Math.max(longest, 9), 34);
  });
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = weights.map((weight) => Math.max(16, (weight / total) * 100));
  const scale = 100 / shares.reduce((sum, share) => sum + share, 0);
  return shares.map((share) => `${(share * scale).toFixed(1)}%`);
}

function tableHtml(
  section: Extract<Section, { kind: "table" }>,
  s: string,
  name: Namer,
  words: Words,
): string {
  const columns = section.columns.map((column, index) => [
    column.label,
    ...section.rows.map((row) => row[index] ?? ""),
  ]);
  const cols = widths(columns)
    .map((width) => `<col style="width:${width}">`)
    .join("");
  const head = section.columns
    .map(
      (column, c) =>
        `<th><span class="pill ${tone(column.tone)}"${name(null, `${s}.hd.c${c + 1}`, column.label)}>${words(`${s}.hd.c${c + 1}`, column.label)}</span></th>`,
    )
    .join("");
  const body = section.rows
    .map(
      (row, r) =>
        `<tr${name(`${s}.r${r + 1}`, null)}>${row
          .map((value, index) =>
            section.row_headers && index === 0
              ? `<td class="rowlab"${name(null, `${s}.r${r + 1}.c${index + 1}`, value)}>${words(`${s}.r${r + 1}.c${index + 1}`, value)}</td>`
              : `<td${name(null, `${s}.r${r + 1}.c${index + 1}`, value)}${index === 0 ? sound(value) : ""}>${words(`${s}.r${r + 1}.c${index + 1}`, value)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  return `<section class="block"${sectionAttr(s, name)}><h2 class="sec"${name(`${s}.h`, `${s}.h`, section.heading)}>${words(`${s}.h`, section.heading)}</h2><table class="grid"><colgroup>${cols}</colgroup><thead><tr${name(`${s}.hd`, null)}>${head}</tr></thead><tbody>${body}</tbody></table></section>`;
}

function matrixHtml(
  section: Extract<Section, { kind: "matrix" }>,
  s: string,
  name: Namer,
  words: Words,
): string {
  const head = `<th></th>${section.columns
    .map(
      (column, c) =>
        `<th><span class="pill tone-blue solid"${name(null, `${s}.hd.c${c + 1}`, column)}>${words(`${s}.hd.c${c + 1}`, column)}</span></th>`,
    )
    .join("")}`;
  const body = section.rows
    .map(
      (row, r) =>
        `<tr${name(`${s}.r${r + 1}`, null)}><th class="rowhead"><span class="pill tone-green solid tall"${name(null, `${s}.r${r + 1}.l`, row.label)}>${words(`${s}.r${r + 1}.l`, row.label)}</span></th>${row.cells
          .map(
            (value, c) =>
              `<td${name(null, `${s}.r${r + 1}.c${c + 1}`, value)}>${words(`${s}.r${r + 1}.c${c + 1}`, value)}</td>`,
          )
          .join("")}</tr>`,
    )
    .join("");
  return `<section class="block"${sectionAttr(s, name)}><h2 class="sec"${name(`${s}.h`, `${s}.h`, section.heading)}>${words(`${s}.h`, section.heading)}</h2><table class="grid matrix"><thead><tr${name(`${s}.hd`, null)}>${head}</tr></thead><tbody>${body}</tbody></table></section>`;
}

function usageHtml(
  section: Extract<Section, { kind: "usage" }>,
  s: string,
  name: Namer,
  words: Words,
): string {
  const items = section.items
    .map((item, n) => {
      const id = `${s}.i${n + 1}`;
      const labelSeg = name(null, `${id}.l`, item.label);
      const label = !item.label
        ? ""
        : labelSeg
          ? `<span${labelSeg}>${words(`${id}.l`, item.label)}</span>: `
          : `${words(`${id}.l`, item.label)}: `;
      return `<p${name(id, null)}>${label}<span class="ex"${name(null, `${id}.x`, item.example)}${sound(item.example)}>${words(`${id}.x`, item.example)}</span></p>`;
    })
    .join("");
  return `<section class="card usage block"${sectionAttr(s, name)}><h3${name(`${s}.h`, `${s}.h`, section.heading)}>${words(`${s}.h`, section.heading)}</h3>${items}</section>`;
}

function rulesHtml(
  section: Extract<Section, { kind: "rules" }>,
  s: string,
  name: Namer,
  words: Words,
): string {
  const items = section.items
    .map((item, n) => {
      const id = `${s}.i${n + 1}`;
      return `<li${name(id, null)}><div class="rule"${name(null, `${id}.r`, item.rule)}>${words(`${id}.r`, item.rule)}</div>${item.examples
        .map(
          (example, m) =>
            `<div class="ex"${name(null, `${id}.e${m + 1}`, example)}${sound(example)}>${words(`${id}.e${m + 1}`, example)}</div>`,
        )
        .join("")}</li>`;
    })
    .join("");
  return `<section class="block"${sectionAttr(s, name)}><h2 class="sec"${name(`${s}.h`, `${s}.h`, section.heading)}>${words(`${s}.h`, section.heading)}</h2><ul class="rules">${items}</ul></section>`;
}

function sectionAttr(s: string, name: Namer): string {
  return name(s, null) ? ` data-section="${s}" id="${s}"` : "";
}

function sectionHtml(section: Section, index: number, name: Namer, words: Words): string {
  const s = sectionId(index);
  switch (section.kind) {
    case "table":
      return tableHtml(section, s, name, words);
    case "matrix":
      return matrixHtml(section, s, name, words);
    case "usage":
      return usageHtml(section, s, name, words);
    case "rules":
      return rulesHtml(section, s, name, words);
  }
}

const markSvg = `<svg class="mark" viewBox="${UZYRA_MARK_VIEWBOX}" fill="currentColor" aria-hidden="true">${UZYRA_MARK_PATHS.map((d) => `<path d="${d}"/>`).join("")}</svg>`;

/** The name's last letter: an A drawn without its crossbar, the same as the site's wordmark. */
const wordmarkA = `<svg class="a" viewBox="0 0 10 9" focusable="false"><path d="M1.1 9 L5 1 L8.9 9" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="miter" stroke-miterlimit="6"/></svg>`;

const fontFace = (family: string, weight: number, file: string, base: string, style = "normal") =>
  `@font-face{font-family:"${family}";font-weight:${weight};font-style:${style};src:url("${base}${file}") format("woff2")}`;

function css(base: string, footer: string): string {
  const fonts = [
    fontFace("Figtree", 400, "figtree-latin-400-normal.woff2", base),
    fontFace("Figtree", 600, "figtree-latin-600-normal.woff2", base),
    fontFace("Figtree", 700, "figtree-latin-700-normal.woff2", base),
    fontFace("Figtree", 400, "figtree-latin-400-italic.woff2", base, "italic"),
    fontFace("Figtree", 600, "figtree-latin-600-italic.woff2", base, "italic"),
    fontFace("Inter Tight", 600, "inter-tight-latin-600-normal.woff2", base),
    fontFace("Inter Tight", 700, "inter-tight-latin-700-normal.woff2", base),
    fontFace("Outfit", 600, "outfit-latin-600-normal.woff2", base),
    fontFace("Noto Sans Arabic", 400, "noto-sans-arabic-arabic-400-normal.woff2", base),
    fontFace("Noto Sans Arabic", 700, "noto-sans-arabic-arabic-700-normal.woff2", base),
  ].join("");
  return `${fonts}
@page{size:${PAGE_WIDTH_PT}pt ${PAGE_HEIGHT_PT}pt;margin:34pt 34pt 46pt;
@bottom-left{content:"${footer}";font:400 7pt Figtree,sans-serif;letter-spacing:.04em;color:#8a8999}
@bottom-right{content:counter(page);font:400 7pt Figtree,sans-serif;color:#8a8999}}
:root{--ink:#121117;--body:#34333f;--muted:#5c5b6b;--line:#dcdce5;--blue:#2b6df0;--blue-soft:#eaf1ff;--grey:#f4f4f8}
*{box-sizing:border-box}
html{font-size:11pt}
body{margin:0;font-family:Figtree,Arial,sans-serif;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
.head{display:flex;align-items:center;justify-content:space-between;gap:12pt;padding-bottom:10.5pt;border-bottom:1.1pt solid var(--line)}
.head h1{margin:0;max-width:250pt;font:700 22.5pt/1.05 "Inter Tight",Arial,sans-serif;letter-spacing:-.01em;text-transform:uppercase}
.brand{display:inline-flex;align-items:center;gap:7pt;flex:none;font:600 12pt/1 Outfit,Arial,sans-serif;letter-spacing:.2em;text-transform:uppercase;color:var(--ink)}
.mark{height:19.5pt;width:auto}
.brand .a{display:inline-block;width:.74em;height:.67em;margin-inline-start:-.03em;overflow:visible}
.intro{margin:16.5pt 3pt 0;font-size:10.9pt;line-height:1.55;color:var(--body)}
.term{color:var(--blue);font-weight:700;font-style:italic}
.nb{white-space:nowrap}
.block{break-inside:auto}
h2.sec{margin:16.5pt 0 7.5pt;text-align:center;font:700 14.25pt/1 "Inter Tight",Arial,sans-serif;color:var(--blue);break-after:avoid}
table.grid{width:100%;border-collapse:separate;border-spacing:0;table-layout:fixed}
table.grid thead{display:table-header-group}
table.grid tr{break-inside:avoid}
table.grid th{padding:0 2.25pt 4.5pt;font-weight:400}
.pill{display:flex;align-items:center;justify-content:center;min-height:25.5pt;padding:3pt 4.5pt;border-radius:9pt;text-align:center;font:700 9.4pt/1.1 "Inter Tight",Arial,sans-serif;letter-spacing:.02em;text-transform:uppercase}
.pill.tall{min-height:34pt}
.tone-neutral{background:#eeeef2;color:#5c5b6b}
.tone-positive{background:#e2f5e0;color:#2a7d37}
.tone-negative{background:#fbe1e1;color:#b73a30}
.tone-question{background:#dcebff;color:#1b62c9}
.tone-blue{background:#dcebff;color:#1b62c9}
.tone-green{background:#e2f5e0;color:#2a7d37}
.solid.tone-blue{background:var(--blue);color:#fff}
.solid.tone-green{background:#2a7d37;color:#fff}
table.grid td{border:.75pt solid var(--line);padding:6.75pt 6pt;text-align:center;font-size:9.75pt;line-height:1.35;vertical-align:middle;overflow-wrap:anywhere}
table.grid td.rowlab{text-align:left;font-weight:700;background:#fafafd}
table.matrix th.rowhead{width:15%;padding:2pt 2.25pt}
table.matrix td{font-size:9.4pt;padding:9pt 4.5pt}
.card{margin-top:12pt;border-radius:12pt;padding:10.5pt 13.5pt;break-inside:avoid}
.usage{background:var(--blue-soft)}
.card h3{margin:0 0 5pt;font:700 12.75pt/1 "Inter Tight",Arial,sans-serif;color:var(--blue)}
.card p{margin:4.5pt 0;font-size:10.1pt;line-height:1.5;color:var(--body)}
.ex{font-style:italic}
.ex b{font-weight:700;color:var(--ink)}
.callout{background:var(--grey);font-size:10.1pt;line-height:1.55;color:var(--body)}
ul.rules{margin:0;padding:0;list-style:none}
ul.rules li{padding:7pt 3pt;border-bottom:.75pt solid var(--line);break-inside:avoid}
ul.rules .rule{font-weight:700;font-size:10.1pt;line-height:1.45}
ul.rules .ex{font-size:10pt;color:var(--body);margin-top:2pt}
.ar{position:relative;margin-top:9pt;border:1.1pt solid var(--line);border-radius:12pt;padding:8.25pt 12pt;direction:rtl;text-align:right;font:400 10.1pt/1.8 "Noto Sans Arabic",Arial,sans-serif;color:var(--body);break-inside:avoid}
.ar b{font-weight:700;color:var(--ink)}
.ar .tag{position:absolute;left:9pt;top:-6pt;padding:0 4.5pt;background:#fff;font:600 7pt/1 Figtree,sans-serif;letter-spacing:.14em;color:var(--muted);direction:ltr}
.slide + .slide{break-before:page}
.slide-title{margin:14pt 0 0;padding-bottom:6pt;border-bottom:.75pt solid var(--line);font:700 15pt/1.15 "Inter Tight",Arial,sans-serif;color:var(--ink)}
.slide-no{display:inline-block;min-width:26pt;margin-right:5pt;color:var(--blue);font-size:10pt;letter-spacing:.04em}`;
}

/** The line that says how a text is said (see `sound`). */
const SOUND_CSS = `html[data-sounds] [data-sound]::after{content:attr(data-sound);display:block;margin-top:1px;font-style:normal;font-weight:400;font-size:.92em;color:var(--muted)}
`;

/**
 * Armenian guides: its letters in the site's Armenian font, in every family the sheet uses; no
 * capitals made from small letters (that would write և the old way, ԵՒ) and no slanting; and the
 * sound lines (see `sound`).
 */
const armenianCss = (base: string) =>
  `${(
    [
      ["Figtree", 400],
      ["Figtree", 600],
      ["Figtree", 700],
      ["Inter Tight", 600],
      ["Inter Tight", 700],
      ["Noto Sans Arabic", 400],
      ["Noto Sans Arabic", 700],
    ] as const
  )
    // The weights are the ones the family has already: only then are the two files used together.
    .map(
      ([family, weight]) =>
        `@font-face{font-family:"${family}";font-weight:${weight};font-style:normal;src:url("${base}noto-sans-armenian-armenian-wght-normal.woff2") format("woff2");unicode-range:U+0530-058F,U+FB13-FB17}`,
    )
    .join("")}
.head h1,.pill{text-transform:none}
.ex{font-style:normal}
${SOUND_CSS}`;

/**
 * Japanese guides: its letters in the site's Japanese font, lines that break between phrases, no
 * slanting, and the readings above the kanji (see `japaneseHtml`), with room for them.
 */
const japaneseCss = (base: string) =>
  `${JAPANESE_FONTS.map(
    ({ file, range }) =>
      `@font-face{font-family:"Noto Sans JP";font-weight:400 700;font-style:normal;src:url("${base}${file}") format("woff2");unicode-range:${range}}`,
  ).join("")}
.ja{font-family:"Noto Sans JP","Hiragino Sans","Yu Gothic","Noto Sans CJK JP",sans-serif;font-style:normal;letter-spacing:0;line-break:strict;overflow-wrap:anywhere;word-break:keep-all}
.head h1,.pill{text-transform:none}
.ex{font-style:normal}
ruby{ruby-align:center;ruby-position:over}
rt{font-size:.52em;font-weight:500;line-height:1.2;color:var(--muted)}
rt::after{content:attr(data-rt)}
html:not([data-sounds]) rt{display:none}
html[data-sounds] :is(td,.ex,.rule,.intro,.callout,h1,h2,h3):has(ruby){line-height:1.95}
${SOUND_CSS}`;

/** Korean guides: its letters in the site's Korean font, no slanting, and the sound lines. */
const koreanCss = (base: string) =>
  `${KOREAN_FONTS.map(
    ({ file, range }) =>
      `@font-face{font-family:"Noto Sans KR";font-weight:400 700;font-style:normal;src:url("${base}${file}") format("woff2");unicode-range:${range}}`,
  ).join("")}
.ko{font-family:"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic","Noto Sans CJK KR",sans-serif;font-style:normal;letter-spacing:0;overflow-wrap:anywhere;word-break:keep-all}
.head h1,.pill{text-transform:none}
.ex{font-style:normal}
${SOUND_CSS}`;

export function renderGuideHtml(content: GuideContent, options: GuideHtmlOptions = {}): string {
  const base = options.fontBase ?? "fonts/";
  latinLines = options.latin ?? false;
  const everything = JSON.stringify(content);
  const name = namer(Boolean(options.anchors), options.reader);
  const words = wordsFor(options.reader);
  const footer = `${BRAND_NAME} · Grammar guide${options.draft === false ? "" : " · draft for review"}`;
  const callout = content.callout
    ? `<aside class="card callout"${name("c", "c", content.callout)}>${words("c", content.callout)}</aside>`
    : "";
  const arabicRuns = runsHtml(parseMarkup(content.arabic_note), (text) => isolateLatin(text));
  const arabicSeg = name(null, "a", content.arabic_note);
  const arabic = content.arabic_note
    ? `<aside class="ar" dir="rtl" lang="ar"${name("a", null)}><span class="tag">AR</span>${arabicSeg ? `<span${arabicSeg}>${arabicRuns}</span>` : arabicRuns}</aside>`
    : "";
  const policy = options.screen
    ? `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src ${escapeHtml(fontOrigin(base))}; img-src data:">`
    : "";
  const styles =
    css(base, escapeCssString(footer)) +
    (armenianText(everything) ? armenianCss(base) : "") +
    (options.screen ? SCREEN_CSS : "") +
    // After the screen's own line heights, which leave no room for readings.
    (japaneseText(everything) ? japaneseCss(base) : "") +
    // A Japanese or Chinese reader's own words stand beside the Korean ones.
    (koreanText(everything) &&
    (!japaneseText(everything) || sharesJapaneseLetters(options.reader?.code))
      ? koreanCss(base)
      : "") +
    readerCss(options.reader) +
    (options.screen && options.reveal ? REVEAL_CSS : "");
  // Slides, like the pages of a book: printed, each starts a new page; on screen the study page
  // shows one at a time (SLIDE_CSS). The intro opens the first slide, the reminders close the last.
  const slides = guideSlides(content);
  const titled = (content.slides ?? []).length > 0;
  const slideHtml = slides
    .map((slide, index) => {
      const last = index === slides.length - 1;
      return `<div class="slide" data-slide="${index}">
${index === 0 ? `<p class="intro"${name("i", "i", content.intro)}>${words("i", content.intro)}</p>` : ""}
${titled ? `<h2 class="slide-title"${readerAttributes(options.reader, `slide${index + 1}`)}><span class="slide-no">${index + 1}/${slides.length}</span> ${words(`slide${index + 1}`, slide.title)}</h2>` : ""}
${slide.sections.map((sectionIndex) => sectionHtml(content.sections[sectionIndex], sectionIndex, name, words)).join("\n")}
${last ? `${callout}\n${arabic}` : ""}
</div>`;
    })
    .join("\n");
  const body = `<header class="head"><h1${name("t", "t", content.title)}>${words("t", content.title)}</h1><div class="brand" role="img" aria-label="${BRAND_NAME}">${markSvg}<span aria-hidden="true">UZYW${wordmarkA}</span></div></header>
${slideHtml}`;
  return `<!doctype html>
<html lang="en" dir="ltr"${options.sounds ? " data-sounds" : ""}><head><meta charset="utf-8">${policy}<title>${escapeHtml(content.title)}</title><style>${styles}</style></head><body>
${options.screen ? `<main class="sheet">${body}</main>` : body}
</body></html>`;
}

/** Fonts load from the site itself on screen ('self' does not work inside an srcdoc frame). */
function fontOrigin(base: string): string {
  const match = /^(https?:\/\/[^/]+)/i.exec(base);
  return match ? match[1] : "'self'";
}

/**
 * The study page shows the guide as one white sheet on a grey page. @page only splits pages when
 * printing; on screen the study page fills its pane with as many parts as fit and turns pages
 * (GuideFrame.tsx, guide-pages.ts), hiding the other parts with data-off.
 *
 * On screen the sheet follows the width of its pane (up to 640px) instead of being a fixed page
 * scaled down to fit: shrinking the whole page made the text unreadable on a phone (8px). The
 * type is set in px for reading on a screen: calm headings, 14px text, 13px tables. Printing and
 * the PDF keep the pt sizes above.
 */
const SCREEN_CSS = `
@media screen{
html{background:#f4f4f8}
body{padding:16px 12px 40px}
.sheet{width:auto;max-width:640px;margin:0 auto;padding:28px;background:#fff;border-radius:8px;box-shadow:0 1px 2px rgba(18,17,23,.06),0 8px 24px rgba(18,17,23,.08)}
.head{gap:12px;padding-bottom:12px;border-bottom-width:1px}
.head h1{max-width:none;font:650 19px/1.15 "Inter Tight",Arial,sans-serif;letter-spacing:-.005em}
.brand{gap:6px;font-size:11px}
.mark{height:18px}
.intro{margin:16px 2px 0;font-size:14px;line-height:1.6}
h2.sec{margin:22px 0 10px;font:600 15px/1.2 "Inter Tight",Arial,sans-serif}
table.grid th{padding:0 2px 5px}
.pill{min-height:30px;padding:4px 6px;border-radius:8px;font:600 10.5px/1.15 "Inter Tight",Arial,sans-serif;letter-spacing:.03em}
.pill.tall{min-height:40px}
table.grid td{border:1px solid #e4e4ea;padding:7px 9px;font-size:13px;line-height:1.4}
table.grid td.rowlab{font-weight:600}
table.matrix td{font-size:13px;padding:8px 6px}
.card{margin-top:14px;border-radius:12px;padding:12px 14px}
.card h3{margin:0 0 6px;font:650 14px/1.2 "Inter Tight",Arial,sans-serif}
.card p{margin:5px 0;font-size:13.5px;line-height:1.55}
.callout{font-size:13.5px;line-height:1.6}
ul.rules li{padding:8px 3px;border-bottom:1px solid #e4e4ea}
ul.rules .rule{font-size:13.5px;font-weight:600}
ul.rules .ex{font-size:13.5px}
.ar{margin-top:14px;border:1px solid var(--line);border-radius:12px;padding:10px 14px;font:400 14px/1.8 "Noto Sans Arabic",Arial,sans-serif}
.ar .tag{left:12px;top:-7px;font-size:9px}
section.block{scroll-margin-top:16px}
.slide-title{margin:18px 0 0;padding-bottom:8px;border-bottom:1px solid #e4e4ea;font:650 17px/1.2 "Inter Tight",Arial,sans-serif}
.slide-no{min-width:0;margin-right:8px;font-size:12px}
${[0, 1, 2, 3, 4, 5].map((n) => `html[data-slide="${n}"] .slide:not([data-slide="${n}"]){display:none}`).join("\n")}
html[data-paged] [data-off]{display:none}
::selection{background:#cfe0ff}
::highlight(st-sel){background-color:#cfe0ff}
.st-flash{animation:st-flash 1.2s ease-out}
@keyframes st-flash{0%{background:#fff3b0}100%{background:transparent}}
}
@media screen and (max-width:560px){
body{padding:10px 8px 32px}
.sheet{padding:18px 16px}
.head{flex-wrap:wrap}
section.block:has(table.matrix){overflow-x:auto}
table.matrix{min-width:500px}
}
@media screen and (prefers-reduced-motion:reduce){.st-flash{animation:none;outline:2px solid #2b6df0}}`;

/**
 * A page in the learner's own language: no slanted, spaced or capital letters where its script has
 * none, room for the marks above and under its letters, right-to-left lines set from the right,
 * and a quiet bar where a translation is still on its way (it keeps the place).
 */
function readerCss(reader: GuideHtmlOptions["reader"]): string {
  const language = reader ? spokenLanguage(reader.code) : null;
  if (!language) return "";
  const own = `[lang="${language.code}"]`;
  const letters = /^(latin|greek|cyrillic)$/.test(language.script)
    ? ""
    : `
html ${own}{font-style:normal;letter-spacing:0;text-transform:none}
html h1${own},html h2${own},html h3${own},html .pill${own}{line-height:1.4}
html ${own} .term,html ${own} i{font-style:normal}`;
  const rtl = language.rtl
    ? `
html ${own}{font-family:Figtree,"Noto Sans Arabic",sans-serif}
html table.grid td.rowlab[dir="rtl"]{text-align:right}
.slide-title[dir="rtl"] .slide-no{margin:0 0 0 8px}
.usage p:has(>[dir="rtl"]:first-child){direction:rtl}
.usage p>.ex:not([dir]){direction:ltr;unicode-bidi:isolate}`
    : "";
  // The reader's own words need no line saying how they sound.
  return `${letters}${rtl}
html[data-sounds] ${own}[data-sound]::after{content:none}
[data-wait]{color:transparent!important;background:#eeeef3!important;border-radius:6px;-webkit-user-select:none;user-select:none}
[data-wait] *{color:transparent!important}`;
}

/** The board's arrival: the sheet rises, then its parts settle in order (transform and opacity). */
const REVEAL_CSS = `
@media screen and (prefers-reduced-motion:no-preference){
.sheet{animation:rv-sheet 420ms cubic-bezier(.22,1,.36,1) both}
.head,.intro,section.block,.callout,.ar{animation:rv-in 460ms cubic-bezier(.22,1,.36,1) both}
.intro{animation-delay:70ms}
${[1, 2, 3, 4].map((n) => `section.block:nth-of-type(${n}){animation-delay:${70 + n * 70}ms}`).join("\n")}
.callout{animation-delay:400ms}
.ar{animation-delay:460ms}
@keyframes rv-in{from{opacity:0;transform:translateY(8px)}}
@keyframes rv-sheet{from{opacity:0;transform:translateY(12px) scale(.985)}}
}`;

function escapeCssString(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/[\r\n]/g, " ");
}
