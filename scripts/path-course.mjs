// Builds one language's course from the readable source in supabase/<name>-course/<level>/uNN.txt: its
// lessons, words stops, exercise stops, study pages and migrations. The French, Spanish and Armenian
// courses (build-<name>-course-sql.mjs) each hand over what is theirs: codes, articles, spacing and the
// few words the pages show in the language. Japanese (build-japanese-course-sql.mjs) also hands over
// how its cells are read: its source carries readings and word borders that the pages get another way.
//
// One source line is one thing, its parts split by " | ":
//   @unit 1 | <arabic> | <english>
//   @words W1 | <arabic> | <english>             a words stop, then its words and sentences:
//     le père | <ar> | <en> | <example> | <ar> | <en> | <emoji>
//     * Mon {père} est là. | <ar> | <en>         {…} is the word taken out for a gap
//   @lesson S1 | <text> | <arabic> | <english>   S speaking, G grammar, R reading, Q review
//     intro | <ar> | <en>      sum | <ar> | <en>
//     words                    (Q only) a first part made from the unit's words
//     # <text> | <arabic> | <english>            a part
//     rule | <ar> | <en>                         one short idea, up to four in a part
//     - <text> | <ar> | <en>                     a table row (a word or sentence and its meaning)
//     = <text> | <ar> | <en>                     a table row that is a rule, never asked as a meaning
//     > <text> | <ar> | <en>                     an example, or a line of a reading text
//     ? <gap ___> | right / wrong / wrong | <ar why> | <en why>
// In the code `fr` is the text in the language being learned, whichever it is: the mixed orders are
// made from these objects, so renaming the field would move the answers of a course already applied.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * `spaced` puts the language's own no-break spaces in; `articles` finds a noun's article in the
 * first group; `dialogue` finds lines that name a speaker or quote (no word order is asked of them);
 * `arabicMarks` gives every Arabic text its direction marks. `read` turns a cell of the source into what is
 * kept: { text, title, word, prose }, each called with the cell and the unit's number. `tiles` are the
 * pieces of a sentence to put in order, `orders` its other right orders (null: ask no order of it), and
 * `holds` whether a rule speaks of a word. `asked` is a meaning as a question shows it, when the source
 * says something in it that would give the word away.
 */
export function makeCourse({
  lang,
  name,
  english,
  native,
  LEVELS,
  articles,
  dialogue,
  says,
  spaced = (value) => value,
  arabicMarks = false,
  read = {},
  tiles = (sentence) => sentence.split(" ").filter(Boolean),
  orders = () => [],
  holds,
  asked = (meaning) => meaning,
}) {
  const SOURCE = join(root, "supabase", `${name}-course`);

  const pad = (n) => String(n).padStart(2, "0");
  const hash = (value) => createHash("md5").update(value).digest("hex");
  const uuid = (value) => {
    const h = hash(value);
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
  };
  /** The same mixed order on every build. */
  function mixed(list, seed) {
    return list
      .map((value, index) => ({ value, key: hash(`${seed}|${index}|${JSON.stringify(value)}`) }))
      .sort((a, b) => (a.key < b.key ? -1 : 1))
      .map((entry) => entry.value);
  }
  const same = (value) =>
    value
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[.!?؟,،;:]+$/u, "")
      .replace(/\s+/g, " ")
      .trim();

  /** An Arabic text of the source: with `arabicMarks` it carries its direction marks everywhere. */
  function arabic(value) {
    if (!arabicMarks || !ARABIC_LETTER.test(value)) return value;
    // Only forms of the language, listed with Arabic commas: a line that reads left to right.
    if (!/[\u0620-\u064a]/.test(value)) return value.replaceAll("،", ",");
    // ¿ and ¡ open a phrase, so they stay on the left of it inside an Arabic line.
    return plainArabic(value).replace(/[¿¡]+(?=[A-Za-zÀ-ÿ])/g, "\u200e$&");
  }

  // ---------- reading the source ----------

  function parseUnit(source, where) {
    const fail = (line, why) => {
      throw new Error(`${where}: ${why}\n  ${line}`);
    };
    const cells = (text) => text.split(" | ").map((cell) => arabic(cell.trim()));
    let unit = null;
    let block = null;
    let part = null;
    const reader = (kind) => (value) => read[kind]?.(value, unit.no) ?? value;
    const text = (value) => spaced(reader("text")(value));
    const title = (value) => spaced(reader("title")(value));
    const word = reader("word");
    const prose = reader("prose");
    for (const raw of source.split("\n")) {
      const line = raw.trim();
      if (!line || line.startsWith("//")) continue;
      const need = (list, count) => {
        if (list.length !== count || list.some((cell) => !cell))
          fail(line, `needs ${count} filled parts`);
        return list;
      };
      if (line.startsWith("@unit ")) {
        const [no, ar, en] = need(cells(line.slice(6)), 3);
        unit = { no: Number(no), ar, en, blocks: [] };
      } else if (line.startsWith("@words ")) {
        const [code, ar, en] = need(cells(line.slice(7)), 3);
        block = { type: "words", code, ar: prose(ar), en: prose(en), words: [], sentences: [] };
        unit.blocks.push(block);
      } else if (line.startsWith("@lesson ")) {
        const [code, fr, ar, en] = need(cells(line.slice(8)), 4);
        block = {
          type: "lesson",
          code,
          fr: title(fr),
          ar: prose(ar),
          en: prose(en),
          parts: [],
          words: false,
        };
        part = null;
        unit.blocks.push(block);
      } else if (block?.type === "words") {
        if (line.startsWith("* ")) {
          const [sentence, ar, en] = need(cells(line.slice(2)), 3);
          const focus = /\{([^}]+)\}/.exec(sentence)?.[1];
          if (!focus) fail(line, "needs a {gap word}");
          block.sentences.push({
            text: reader("text")(sentence.replace(/[{}]/g, "")),
            focus: word(focus),
            ar,
            en,
          });
        } else {
          const list = cells(line);
          if (list.length === 6) list.push("");
          if (list.length !== 7) fail(line, "a word needs 6 or 7 parts");
          need(list.slice(0, 6), 6);
          const [shown, ar, en, example, exampleAr, exampleEn, emoji] = list;
          const typed = articles.exec(shown);
          block.words.push({
            article: typed ? typed[1].trim() : null,
            word: word(typed ? typed[2] : shown),
            ar,
            en,
            example: reader("text")(example),
            exampleAr,
            exampleEn,
            emoji,
          });
        }
      } else if (block?.type === "lesson") {
        if (line === "words") block.words = true;
        else if (line.startsWith("intro | "))
          block.intro = need(cells(line.slice(8)), 2).map(prose);
        else if (line.startsWith("sum | ")) block.sum = need(cells(line.slice(6)), 2).map(prose);
        else if (line.startsWith("# ")) {
          const [fr, ar, en] = need(cells(line.slice(2)), 3);
          part = {
            fr: title(fr),
            ar: prose(ar),
            en: prose(en),
            rules: [],
            rows: [],
            examples: [],
            questions: [],
          };
          block.parts.push(part);
        } else if (line.startsWith("rule | "))
          part.rules.push(need(cells(line.slice(7)), 2).map(prose));
        else if (/^[-=] /.test(line)) {
          const [fr, ar, en] = need(cells(line.slice(2)), 3);
          part.rows.push({ fr: text(fr), ar: prose(ar), en: prose(en), ask: line[0] === "-" });
        } else if (line.startsWith("> ")) {
          const [fr, ar, en] = need(cells(line.slice(2)), 3);
          part.examples.push({ fr: text(fr), ar, en });
        } else if (line.startsWith("? ")) {
          const [prompt, choices, ar, en] = need(cells(line.slice(2)), 4);
          const options = choices.split(" / ").map((option) => text(option.trim()));
          if (prompt.split("___").length !== 2) fail(line, "needs one ___");
          if (options.length < 2 || options.length > 4) fail(line, "needs 2 to 4 options");
          if (new Set(options.map(same)).size !== options.length)
            fail(line, "two options are the same");
          part.questions.push({ prompt: text(prompt), options, ar: prose(ar), en: prose(en) });
        } else fail(line, "is not understood");
      } else fail(line, "is outside a stop or a lesson");
    }
    if (!unit) throw new Error(`${where}: no @unit`);
    return unit;
  }

  // ---------- building ----------

  const ASK_AR = "اختر الكلمة المناسبة";
  const ASK_EN = "Choose the right word";

  function choice(q, tag, seed) {
    return {
      template: "choice_fill",
      skill_tag: tag,
      prompt: q.prompt,
      instruction_ar: ASK_AR,
      instruction_en: ASK_EN,
      options: mixed(q.options, seed + q.prompt),
      keep_option_order: false,
      answer: q.options[0],
      hint_ar: "",
      hint_en: "",
      explain_ar: q.ar,
      explain_en: q.en,
    };
  }

  /** «What does it mean?» with the meanings of two other rows as the wrong answers. */
  function meaning(row, others, tag, seed) {
    const seen = new Set([same(row.ar)]);
    const seenEn = new Set([same(row.en)]);
    const wrong = [];
    for (const other of mixed(others, seed + row.fr)) {
      if (seen.has(same(other.ar)) || seenEn.has(same(other.en)) || same(other.fr) === same(row.fr))
        continue;
      if (other.ar.length > 80 || other.en.length > 80) continue;
      seen.add(same(other.ar));
      seenEn.add(same(other.en));
      wrong.push(other);
      if (wrong.length === 2) break;
    }
    if (wrong.length < 2 || row.fr.length > 60) return null;
    const list = mixed([row, ...wrong], `${seed}m${row.fr}`);
    return {
      template: "meaning_choice",
      skill_tag: tag,
      prompt: spaced(says.meaning),
      instruction_ar: "اختر المعنى الصحيح",
      instruction_en: "Choose the right meaning",
      word: row.fr,
      options: list.map((entry) => asked(entry.ar)),
      options_en: list.map((entry) => asked(entry.en)),
      answer: asked(row.ar),
      answer_en: asked(row.en),
      explain_ar: `«${row.fr}» معناها: ${row.ar}`,
      explain_en: `“${row.fr}” means: ${row.en}`,
    };
  }

  function order(example, tag) {
    const answer = tiles(example.fr);
    if (answer.length < 3 || answer.length > 9 || dialogue.test(example.fr)) return null;
    if (answer.some((tile) => tile.length > 40)) return null;
    const accepted = orders(answer);
    if (!accepted) return null;
    return {
      template: "word_order",
      skill_tag: tag,
      prompt: example.ar,
      prompt_en: example.en,
      instruction_ar: "رتّب الكلمات لتكوين الجملة",
      instruction_en: "Put the words in order",
      answer,
      accepted,
      explain_ar: `الجملة: ${example.fr}`,
      explain_en: `The sentence: ${example.fr}`,
    };
  }

  function buildPart(part, index, page, lesson, seed) {
    const tag = `${lesson.kind}.part${index + 1}`;
    const asked = part.questions.map((q) => choice(q, tag, seed));
    const rows = part.rows.filter((row) => row.ask);
    const meanings = rows.map((row) => meaning(row, rows, tag, seed)).filter(Boolean);
    const orders = part.examples.map((example) => order(example, tag)).filter(Boolean);
    const guided = [asked.shift() ?? meanings.shift()].filter(Boolean);
    const practice = asked.splice(0, 6);
    const remediation = [];
    if (orders.length) practice.push(orders.shift());
    if (meanings.length) practice.push(meanings.shift());
    while (practice.length < 7 && meanings.length > 2) practice.push(meanings.shift());
    for (const bank of [asked, orders, meanings, orders, meanings])
      if (remediation.length < 2 && bank.length) remediation.push(bank.shift());
    while (practice.length < 5 && remediation.length) practice.push(remediation.pop());
    const id = (letter) => (item, i) => ({
      ...item,
      source_page: page,
      id: `${letter}${index + 1}-${i + 1}`,
    });
    // The lesson keeps six examples; a longer reading text goes in as pairs of lines.
    let examples = part.examples;
    while (examples.length > 6) {
      const next = [];
      for (let i = 0; i < examples.length; i += 2) {
        const [a, b] = [examples[i], examples[i + 1]];
        next.push(b ? { fr: `${a.fr} ${b.fr}`, ar: `${a.ar} ${b.ar}`, en: `${a.en} ${b.en}` } : a);
      }
      examples = next;
    }
    return {
      title: part.fr,
      title_ar: part.ar,
      title_en: part.en,
      source_pages: [page],
      explain: {
        rule_ar: part.rules.map((rule) => rule[0]).join(" "),
        rule_en: part.rules.map((rule) => rule[1]).join(" "),
        table: part.rows.map((row) => ({ left: row.fr, right: row.ar, right_en: row.en })),
        examples: examples.map((e) => ({ text: e.fr, note_ar: e.ar, note_en: e.en })),
      },
      guided: guided.map(id("g")),
      practice: practice.map(id("p")),
      remediation: remediation.map(id("r")),
      mastery: { required: 5, min_correct: 4 },
      id: `part${index + 1}`,
    };
  }

  const ARABIC_LETTER = /[\u0600-\u06ff]/;
  // A letter of a language written from left to right: Latin, Armenian with its marks, Japanese or Korean.
  const LTR =
    "A-Za-zÀ-ÿœŒ\\u0531-\\u0587\\u3005-\\u3007\\u3041-\\u30ff\\u4e00-\\u9fff\\u3131-\\u318e\\uac00-\\ud7a3";
  // Japanese with the signs written around it, which would change sides inside an Arabic line.
  const JAPANESE_RUN =
    /[「『（〜…]*[0-9]*[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff][[\]0-9\u3001-\u3011\u301c\u3041-\u30ff\u4e00-\u9fff…！（）？：]*/g;
  // Korean with the signs of its grammar and its sentences: -(으)면, 은/는, ~고, “네.”
  const KOREAN = "\\u3131-\\u318e\\uac00-\\ud7a3";
  const KOREAN_RUN = new RegExp(
    `[-~(“‘]*[0-9]*[${KOREAN}](?:[${KOREAN}0-9 /()~.,!?…“”‘’+-]*[${KOREAN}0-9)~!?…”’-])?`,
    "g",
  );
  /** A run of Korean between two marks; a bracket that is the Arabic sentence's own stays outside. */
  function koreanRun(run) {
    let [from, to] = [0, run.length];
    const open = (text) => text.split("(").length - text.split(")").length;
    while (open(run.slice(from, to)) > 0 && run[from] === "(") from += 1;
    while (open(run.slice(from, to)) < 0 && run[to - 1] === ")") to -= 1;
    return `${run.slice(0, from)}\u200e${run.slice(from, to)}\u200e${run.slice(to)}`;
  }
  const ANY_LETTER = new RegExp(`[\\u0600-\\u06ff${LTR}]`);
  const HYPHEN_BEFORE = new RegExp(`(^|[^${LTR}0-9_])-(?=[${LTR}])`, "g");
  const HYPHEN_AFTER = new RegExp(`([${LTR}])-(?![${LTR}0-9_])`, "g");
  const CLOSING_MARK = new RegExp(`[${LTR}](?:[\\s\\u00a0\\u202f]*[?!…])+`, "g");

  /**
   * Arabic shown as plain text: an arrow between two words of the language runs left to right there, and the
   * hyphen of an ending (-ons, parl-) and the mark that closes a question stay on their side.
   */
  function plainArabic(ar) {
    if (ar.includes("\u200e")) return ar; // marked when it was read
    return ar
      .replace(/ ← /g, (arrow, at) => {
        const before = [...ar.slice(0, at)].reverse().find((letter) => ANY_LETTER.test(letter));
        const after = [...ar.slice(at + 3)].find((letter) => ANY_LETTER.test(letter));
        const latin = (letter) => letter && !ARABIC_LETTER.test(letter);
        return latin(before) && latin(after) ? " → " : arrow;
      })
      .replace(HYPHEN_BEFORE, "$1\u200e-")
      .replace(HYPHEN_AFTER, "$1-\u200e")
      .replace(CLOSING_MARK, "$&\u200e")
      .replace(JAPANESE_RUN, "\u200e$&\u200e")
      .replace(KOREAN_RUN, koreanRun);
  }

  /**
   * Arabic on the study page, whose blocks read left to right: the line keeps its own direction. Chromium
   * leaves a first letter that comes from another font (Armenian, Japanese, Korean) outside the line, unless a mark is before it.
   */
  const rightToLeft = (ar) =>
    ARABIC_LETTER.test(ar)
      ? `\u2067${/^\u200e?[\u0531-\u0587\u3005-\u30ff\u4e00-\u9fff\u3131-\u318e\uac00-\ud7a3]/.test(ar) ? "\u200f" : ""}${plainArabic(ar)}\u2069`
      : ar;

  /** The example that shows a rule: the one sharing most of the rule's words, each used once. */
  function exampleFor(rule, examples, used) {
    const wordsOf = (value) =>
      new Set(
        value
          .toLowerCase()
          .match(/[a-zà-ÿœ\u0561-\u0587\u3005-\u30ff\u4e00-\u9fff\uac00-\ud7a3]+/g) ?? [],
      );
    const words = wordsOf(rule);
    const said = { has: (word) => (holds ? holds(rule, word) : words.has(word)) };
    let best = null;
    for (const [i, example] of examples.entries()) {
      const shared = [...wordsOf(example.fr)].filter((word) => said.has(word)).length;
      const score = shared - (used.has(i) ? 100 : 0) - i / 100;
      if (!best || score > best.score) best = { i, score };
    }
    used.add(best.i);
    return examples[best.i];
  }

  /** The study page of a lesson: rules, table and examples of each part, in one language. */
  function guide(lesson, parts, page, en) {
    const pick = (ar, english) => (en ? english : ar);
    // A table's Arabic keeps its full stop on its own side.
    const cell = (ar, english) => pick(arabicMarks ? rightToLeft(ar) : ar, english);
    const columns = [
      { label: native, tone: "blue" },
      { label: en ? "English" : "العربية", tone: "green" },
    ];
    const sections = [];
    const slides = [];
    for (const part of parts) {
      const before = sections.length;
      const reading = lesson.kind === "R" && part.examples.length > 3;
      const heading = pick(part.ar, part.en);
      const used = new Set();
      const rules = {
        kind: "rules",
        heading,
        items: part.rules.map((rule) => {
          const e = exampleFor(rule[0], part.examples, used);
          const long = `${e.fr} — ${pick(rightToLeft(e.ar), e.en)}`;
          return {
            rule: pick(rightToLeft(rule[0]), rule[1]),
            examples: [long.length <= 120 ? long : e.fr],
          };
        }),
      };
      const table = {
        kind: "table",
        heading: part.fr,
        columns,
        row_headers: false,
        rows: part.rows.slice(0, 8).map((row) => [row.fr, cell(row.ar, row.en)]),
      };
      if (reading) {
        const lines = part.examples.map((e) => [e.fr, cell(e.ar, e.en)]);
        for (let i = 0; i < lines.length; i += 8)
          sections.push({ ...table, heading: part.fr, rows: lines.slice(i, i + 8) });
        sections.push({ ...table, heading: pick("كلمات النص", "Words from the text") }, rules);
      } else {
        sections.push(rules, table, {
          kind: "usage",
          heading: pick("أمثلة", "Examples"),
          items: part.examples.slice(0, 6).map((e) => {
            const label = pick(e.ar, e.en).replace(/\.$/, "");
            return label.length <= 40
              ? { label, example: e.fr }
              : { label: "", example: `${e.fr} — ${label}` };
          }),
        });
      }
      slides.push({ title: heading, count: sections.length - before });
    }
    return {
      version: 1,
      title: en ? lesson.en : lesson.fr,
      intro: pick(rightToLeft(lesson.intro[0]), lesson.intro[1]),
      sections,
      slides,
      callout: pick(rightToLeft(lesson.sum[0]), lesson.sum[1]),
      arabic_note: en ? "" : `في هذا الدرس: ${lesson.ar}.`,
      source: { from_page: page, to_page: page },
    };
  }

  /** A words stop as a part of the unit's review lesson. */
  function wordsPart(unit) {
    const stops = unit.blocks.filter((b) => b.type === "words");
    const picked = [];
    for (let i = 0; picked.length < 8 && i < 12; i++)
      for (const stop of stops) if (stop.words[i] && picked.length < 8) picked.push(stop.words[i]);
    const row = (w) => ({ fr: spaced(shownWord(w)), ar: w.ar, en: w.en, ask: true });
    const rest = stops.flatMap((s) => s.words).filter((w) => !picked.includes(w));
    const sentences = stops.flatMap((s) => s.sentences.slice(0, 1));
    return {
      fr: says.words,
      ar: "كلمات الوحدة",
      en: "The unit's words",
      rules: [
        [
          `راجع كلمات الوحدة: اقرأ الكلمة ${says.inArabic} وتذكّر معناها قبل أن تنظر إلى الجهة الثانية.`,
          `Review the unit's words: read the ${english} and recall the meaning before you look across.`,
        ],
      ],
      rows: picked.map(row),
      rest: rest.map(row),
      examples: sentences.map((s) => ({ fr: spaced(s.text), ar: s.ar, en: s.en })),
      questions: [],
    };
  }

  const shownWord = (w) =>
    w.article ? `${w.article}${w.article.endsWith("'") ? "" : " "}${w.word}` : w.word;

  function buildLesson(unit, block, level, seq) {
    const LV = level.toUpperCase();
    const code = `${LV}-U${pad(unit.no)}-${block.code}`;
    const lesson = { ...block, kind: block.code[0] };
    const page = unit.no - LEVELS[level].units[0] + 1;
    if (!lesson.intro || !lesson.sum) throw new Error(`${code}: intro and sum are needed`);
    const parts = [...(lesson.words ? [wordsPart(unit)] : []), ...lesson.parts];
    const built = parts.map((part, i) => {
      if (!part.examples.length) throw new Error(`${code} «${part.fr}»: needs an example`);
      if (!part.rules.length) throw new Error(`${code} «${part.fr}»: needs a rule`);
      if (part.rest) {
        const all = [...part.rows, ...part.rest];
        const list = mixed(all, code)
          .map((row) => meaning(row, all, "Q.words", code))
          .filter(Boolean);
        const extra = { ...part, questions: [] };
        const section = buildPart({ ...extra, rows: part.rows }, i, page, lesson, code);
        const id = (letter) => (item, n) => ({
          ...item,
          source_page: page,
          id: `${letter}${i + 1}-${n + 1}`,
        });
        section.guided = list.slice(0, 1).map(id("g"));
        section.practice = list.slice(1, 8).map(id("p"));
        section.remediation = list.slice(8, 10).map(id("r"));
        return section;
      }
      return buildPart(part, i, page, lesson, code);
    });
    const vocabulary = parts
      .flatMap((part) =>
        part.rows
          .filter((row) => row.ask)
          .slice(0, 3)
          .map((row) => ({
            word: row.fr,
            meaning_ar: row.ar,
            meaning_en: row.en,
            example: (part.examples.find((e) => e.fr.includes(row.fr)) ?? part.examples[0]).fr,
          })),
      )
      .slice(0, 6);
    const intro_ar = `في هذا الدرس: ${lesson.ar}.`;
    return {
      code: code.toLowerCase(),
      questions: lesson.parts.flatMap((part) => (lesson.kind === "R" ? [] : part.questions)),
      lesson: {
        seq,
        lesson: {
          title: `${code} · ${lesson.fr}`,
          title_ar: `${code} · ${lesson.ar}`,
          topic: lesson.en,
          source_from_page: page,
          source_to_page: page,
          summary: lesson.intro[0],
          objectives: parts.map((part, i) => ({
            id: `${code.toLowerCase()}-p${i + 1}`,
            text: part.fr,
            text_ar: part.ar,
            criteria: `Answers the questions of part ${i + 1} (${part.en}).`,
            check_prompts: [part.examples[0].fr],
            weight: i === 0 ? 3 : 2,
          })),
          plan: {
            phases: [
              { phase: "warmup", minutes: 1, steps: [intro_ar] },
              {
                phase: "teach",
                minutes: 3,
                steps: parts.map((part, i) => `Part ${i + 1}: ${part.fr} – ${part.ar}`),
              },
              {
                phase: "practice",
                minutes: 4,
                steps: [
                  "Guided example, then the practice questions of each part (5 asked, mastery 4 of 5).",
                ],
              },
              { phase: "check", minutes: 1, steps: parts.map((part) => part.examples[0].fr) },
              { phase: "wrap", minutes: 1, steps: [lesson.sum[0]] },
            ],
            teacher_notes:
              "Arabic explanations in simple Standard Arabic. No new grammar beyond this lesson.",
          },
          vocabulary,
          image_prompt: "",
        },
        content: {
          schema: 2,
          language: lang,
          estimated_minutes: 11,
          intro_ar,
          intro_en: `In this lesson: ${lesson.en}.`,
          sections: built,
          wrap: { summary_ar: lesson.sum[0], summary_en: lesson.sum[1] },
        },
      },
      guide: {
        title: `${code} · ${lesson.fr}`,
        code: code.toLowerCase(),
        from_page: page,
        to_page: page,
        content: {
          ...guide(lesson, parts, page, false),
          en: guide(lesson, parts, page, true),
        },
      },
    };
  }

  function buildWords(unit, block, level) {
    const prefix = `${lang}u${pad(unit.no)}${block.code.toLowerCase()}`;
    return {
      type: "words",
      title: `${level.toUpperCase()}-U${pad(unit.no)}-${block.code} · ${block.ar}`,
      words: block.words.map((w, i) => ({
        id: `${prefix}-w${pad(i + 1)}`,
        word: w.word,
        article: w.article,
        plural: "",
        meaning: w.ar,
        meaning_en: w.en,
        example: w.example,
        example_ar: w.exampleAr,
        example_en: w.exampleEn,
        emoji: w.emoji,
        audio: "",
        audio_slow: "",
        example_audio: "",
        example_audio_slow: "",
      })),
      sentences: block.sentences.map((s, i) => ({
        id: `${prefix}-s${pad(i + 1)}`,
        text: s.text,
        meaning: s.ar,
        meaning_en: s.en,
        focus: s.focus,
        audio: "",
        audio_slow: "",
      })),
      exercises: [
        "meaning",
        "listen",
        "reverse",
        "match",
        "letters",
        "blank",
        "speak",
        "sentence_meaning",
        "sentence_order",
      ],
    };
  }

  /** A question's reason, Arabic then English; one line when it has no Arabic. */
  function reasonLines(ar, en) {
    if (!ARABIC_LETTER.test(ar)) return en;
    // A line that opens with a word of the language still reads right to left.
    const opens = ar.match(ANY_LETTER)?.[0];
    return `${opens && !ARABIC_LETTER.test(opens) ? "\u200f" : ""}${plainArabic(ar)}\n${en}`;
  }

  /** An exercises stop: the written questions of some lessons, marked one by one (a quiz stop). */
  function buildQuiz(unit, level, code, ar, questions) {
    const title = `${level.toUpperCase()}-U${pad(unit.no)}-${code} · ${ar}`;
    return {
      type: "quiz",
      title,
      questions: questions.slice(0, 24).map((q) => ({
        id: uuid(`${title}|${q.prompt}`),
        stem: q.prompt.replace("___", "……"),
        options: mixed(q.options, title + q.prompt).map((body) => ({
          body,
          is_correct: body === q.options[0],
        })),
        // Arabic line, then the English line: the page shows the learner's own (path-titles-en.ts).
        explanation: reasonLines(q.ar, q.en),
      })),
    };
  }

  function buildLevel(level, dir = join(SOURCE, level)) {
    const units = readdirSync(dir)
      .filter((name) => /^u\d+\.txt$/.test(name))
      .sort()
      .map((name) => parseUnit(readFileSync(join(dir, name), "utf8"), `${level}/${name}`));
    const lessons = [];
    const guides = [];
    const layout = [];
    const titles = {};
    let seq = 0;
    for (const unit of units) {
      const heading = `الوحدة ${unit.no}: ${unit.ar}`;
      layout.push({ type: "unit", title: heading });
      titles[heading] = `Unit ${unit.no}: ${unit.en}`;
      let waiting = [];
      let quizzes = 0;
      let lessonsHere = 0;
      const quiz = () => {
        if (!waiting.length) return;
        quizzes += 1;
        const stop = buildQuiz(unit, level, `T${quizzes}`, `تمارين ${quizzes}`, waiting);
        titles[stop.title] = stop.title.replace(`تمارين ${quizzes}`, `Exercises ${quizzes}`);
        layout.push(stop);
        waiting = [];
      };
      for (const block of unit.blocks) {
        if (block.type === "words") {
          const stop = buildWords(unit, block, level);
          titles[stop.title] = stop.title.replace(block.ar, block.en);
          layout.push(stop);
          continue;
        }
        seq += 1;
        const built = buildLesson(unit, block, level, seq);
        lessons.push(built.lesson);
        guides.push(built.guide);
        layout.push({ type: "lesson", title: built.lesson.lesson.title });
        waiting.push(...built.questions);
        lessonsHere += 1;
        // The unit's questions so far come after its second lesson, the rest at its end.
        if (lessonsHere === 2 || block === unit.blocks[unit.blocks.length - 1]) quiz();
      }
    }
    return { level, units, lessons, guides, layout, titles };
  }

  // ---------- SQL ----------

  function json(value) {
    const text = JSON.stringify(value);
    if (text.includes("$json$")) throw new Error("the course holds $json$");
    return `$json$${text}$json$`;
  }

  function buildSql(level) {
    const course = buildLevel(level);
    const LV = level.toUpperCase();
    const book = `${native} ${LV} – Uzywa`;
    const [first, last] = LEVELS[level].units;
    const template = readFileSync(join(SOURCE, "migration.sql"), "utf8");
    return template
      .replaceAll("{{LV}}", LV)
      .replaceAll("{{BOOK}}", book)
      .replaceAll("{{PAGES}}", String(last - first + 1))
      .replaceAll("{{UNITS}}", `${first}–${last}`)
      .replace("{{LANGUAGE}}\n", () =>
        level === "a1" ? readFileSync(join(SOURCE, "language.sql"), "utf8") + "\n" : "",
      )
      .replace("{{LESSONS}}", () => json(course.lessons))
      .replace("{{LAYOUT}}", () => json(course.layout))
      .replace("{{GUIDES}}", () => json(course.guides));
  }

  function sqlFiles(level) {
    const { migration, drizzle } = LEVELS[level];
    return [
      join(root, "supabase", "migrations", `${migration}.sql`),
      join(root, "drizzle", "migrations", `${drizzle}.sql`),
    ];
  }

  /** English names of the units and stops, for learners who learn through English. */
  function titlesFile() {
    const titles = {};
    for (const level of Object.keys(LEVELS))
      if (existsSync(join(SOURCE, level))) Object.assign(titles, buildLevel(level).titles);
    return `// Written by scripts/build-${name}-course-sql.mjs from supabase/${name}-course: do not edit by hand.
// English names of the ${english} path's units and stops, for learners who learn through English.
export const ${name.toUpperCase()}_TITLES_EN: Record<string, string> = ${JSON.stringify(titles, null, 2)};
`;
  }
  const TITLES_FILE = join(root, "src", "lib", `path-titles-${name}.ts`);

  /** Run from the command line: writes a level's migrations and the titles file, or prints it. */
  function command(argv) {
    const level = argv[2];
    if (!LEVELS[level]) throw new Error("Say which level: a1, a2, b1, b2 or c1.");
    if (argv.includes("--json")) process.stdout.write(JSON.stringify(buildLevel(level)));
    else {
      const sql = buildSql(level);
      for (const file of sqlFiles(level)) writeFileSync(file, sql);
      writeFileSync(TITLES_FILE, titlesFile());
      console.log(`${level}: ${(sql.length / 1e6).toFixed(2)} MB`);
    }
  }

  return {
    SOURCE,
    LEVELS,
    TITLES_FILE,
    parseUnit,
    shownWord,
    buildLevel,
    buildSql,
    sqlFiles,
    titlesFile,
    command,
  };
}
