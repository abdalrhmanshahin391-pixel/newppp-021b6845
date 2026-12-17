// Builds the requests for a real check of the lesson wheel's quick helpers (the gist, a real-life
// dialogue, a pattern to say about yourself, the section's summary): real selections from real
// lessons, through the site's own selection check and context, with the site's own prompts.
// The model is asked inside Modal (voice-agent/study_helpers_probe.py), where GROQ_API_KEY lives.
//
//   node scripts/study-helpers-probe.ts > study-helpers-cases.json
//
// Run by the "study-helpers" task of .github/workflows/rita-content-probe.yml.
import { readFileSync } from "node:fs";
import { GuideContentSchema } from "../src/lib/guides/guide-content.ts";
import { guideSegments } from "../src/lib/guides/guide-blocks.ts";
import { availableActions, type StudyAction } from "../src/lib/study/study-actions.ts";
import { resolveSelection } from "../src/lib/study/study-resolve.ts";
import { textRequest } from "../src/lib/study/study-text-prompt.ts";

const MIGRATION = new URL(
  "../supabase/migrations/20261212200000_german_a1_lessons_stops_study.sql",
  import.meta.url,
);

/** The JSON list after `name jsonb := $json$` in the migration. */
function jsonList(sql: string, name: string): Array<Record<string, unknown>> {
  const start = sql.indexOf(`${name} jsonb := $json$`);
  if (start < 0) throw new Error(`${name} is not in the migration`);
  const from = start + `${name} jsonb := $json$`.length;
  return JSON.parse(sql.slice(from, sql.indexOf("$json$", from)));
}

type Pick = {
  /** The lesson's title starts with this code. */
  lesson: string;
  /** The text the learner selects (inside one piece of the guide), or the section for a summary. */
  text?: string;
  /** Or several whole pieces selected together (a rule and its example), as the learner did. */
  texts?: string[];
  section?: number;
  actions: StudyAction[];
};

const HELPERS: StudyAction[] = ["gist", "each_word"];

// Kept small on purpose (about 6 model calls a run). Dec 17 2026: a learner selected the du rule
// with its example («Ich heiße Sara…») and pressed «فهّمني»; the answer repeated the guide and
// never said what du or ich mean. That selection comes first, then a question, a lone word, the
// Sie rule, and one word-by-word table to check nothing else changed.
const PICKS: Pick[] = [
  {
    lesson: "A1-U01-S1",
    texts: [
      "مع الأصدقاء والعائلة نستعمل du ونقول الاسم الأول.",
      "Ich heiße Sara und ich komme aus Jordanien.",
    ],
    actions: ["gist"],
  },
  { lesson: "A1-U01-S1", text: "Woher kommst du?", actions: ["gist"] },
  { lesson: "A1-U01-S1", text: "du", actions: ["gist"] },
  { lesson: "A1-U01-S1", text: "مع شخص لا نعرفه، أو في العمل", actions: ["gist"] },
  { lesson: "A1-U01-S1", text: "Ich heiße Sara und ich komme aus Jordanien.", actions: ["each_word"] },
];

const sql = readFileSync(MIGRATION, "utf8");
const guides = jsonList(sql, "v_guides");
const lessons = jsonList(sql, "v_lessons");

const cases: unknown[] = [];
for (const pick of PICKS) {
  const guide = guides.find((item) => String(item.title).startsWith(pick.lesson));
  if (!guide) throw new Error(`No guide for ${pick.lesson}`);
  const content = GuideContentSchema.parse(guide.content);
  const lesson = lessons.find((item) =>
    String((item.lesson as Record<string, unknown>).title).startsWith(pick.lesson),
  )?.lesson as { objectives?: Array<{ text?: string; text_ar?: string }> } | undefined;
  const objectives = (lesson?.objectives ?? [])
    .map((item) => item.text || item.text_ar || "")
    .filter(Boolean);
  const all = guideSegments(content);
  const find = (text: string) => {
    // A lone word is looked for as a whole word inside a German line («du» in «Wie heißt du?»).
    const word = /^\p{L}+$/u.test(text) ? new RegExp(`(^|\\P{L})${text}(\\P{L}|$)`, "u") : null;
    const piece = all.find((segment) => (word ? word.test(segment.text) : segment.text.includes(text)));
    if (!piece) throw new Error(`«${text}» is not in ${pick.lesson}`);
    return piece;
  };
  const selection = pick.section
    ? { segIds: [`s${pick.section}.h`], exact: "" }
    : pick.texts
      ? (() => {
          const pieces = pick.texts.map(find);
          return { segIds: pieces.map((piece) => piece.seg), exact: pieces.map((piece) => piece.text).join(" ") };
        })()
      : { segIds: [find(pick.text as string).seg], exact: pick.text as string };
  for (const action of pick.actions) {
    const resolved = resolveSelection(content, selection, action, objectives);
    if (!resolved.ok)
      throw new Error(`${pick.lesson} «${pick.text ?? pick.texts}» ${action}: ${resolved.code}`);
    // The site refuses an action that does not suit the selection; so does the probe.
    if (action !== "summarize_section" && !availableActions(resolved.kind).includes(action)) {
      cases.push({ id: `${pick.lesson} ${action} «${resolved.quote}»`, skipped: resolved.kind });
      continue;
    }
    cases.push({
      id: `${pick.lesson} ${action} «${resolved.quote.slice(0, 60)}»`,
      action,
      kind: resolved.kind,
      quote: resolved.quote,
      context: resolved.context,
      request: textRequest({
        action,
        language: "automatic",
        quote: resolved.quote,
        context: resolved.context,
        kind: resolved.kind,
      }),
    });
  }
}
process.stdout.write(JSON.stringify(cases, null, 1));
