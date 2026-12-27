// Probe only (never merged): «فهّمني» in the free conversation, with the site's own requests.
import { boardContent } from "../src/lib/free-talk-board.ts";
import { boardLesson, chatLesson, talkExplainRequest, type TalkLesson } from "../src/lib/free-talk-explain.ts";
import { guideSegments } from "../src/lib/guides/guide-blocks.ts";

const list = (own: string, lang: string, rows: string[]) =>
  `# Words\n> Everyday words.\n## Words\n| ${own} | ${lang} |\n${rows.map((r) => `| ${r} |`).join("\n")}`;
const cases: unknown[] = [];
const add = (id: string, lesson: TalkLesson | null, learner: "ar" | "en") => {
  if (!lesson) throw new Error(id);
  const request = talkExplainRequest({ ...lesson, language: "automatic", learner });
  cases.push({ id: `${id} «${lesson.quote}»`, action: "gist", kind: "phrase", request });
};
const board = (id: string, sheet: string, learner: "ar" | "en", keep: RegExp) => {
  const content = boardContent(sheet)!;
  const p = guideSegments(content).filter((s) => keep.test(s.seg));
  add(id, boardLesson(content, { segIds: p.map((s) => s.seg), parts: p.map((s) => s.text), exact: p.map((s) => s.text).join(" ") }, learner), learner);
};
const DE = ["der Kühlschrank", "der Ofen", "die Spüle", "das Messer"];
const own = { ar: ["ثلاجة", "فرن", "مجلى", "سكينة"], en: ["fridge", "oven", "sink", "knife"] };
const kitchen = (l: "ar" | "en") => list(l === "ar" ? "Arabic" : "English", "German", DE.map((w, i) => `${own[l][i]} | **${w}**`));
board("ar list de", kitchen("ar"), "ar", /^s1\./);
board("en list de", kitchen("en"), "en", /^s1\./);
board("ar one word de", kitchen("ar"), "ar", /^s1\.r2\.c2$/);
board("ar list en", list("Arabic", "English", ["ضغط الدم | **blood pressure**", "ضيق نفس | **shortness of breath**", "صداع | **headache**", "حرارة | **fever**"]), "ar", /^s1\./);
board("ar sentences es", list("Arabic", "Spanish", ["شاي | Yo bebo **té** por la mañana.", "خبز | Ella come **pan** con queso."]), "ar", /^s1\.r/);
const chat = (id: string, exact: string, text: string, learner: "ar" | "en") =>
  add(id, chatLesson(exact, { who: "rita", text, before: "" }), learner);
chat("ar chat de", "Was hast du heute gekocht?", "Super, das klingt gut! Was hast du heute gekocht?", "ar");
chat("ar chat fr", "Qu'est-ce que tu as mangé ce matin ?", "Très bien ! Qu'est-ce que tu as mangé ce matin ?", "ar");
chat("en chat mixed", "Feierabend means the time after work, when you go home", "Feierabend means the time after work, when you go home.", "en");
chat("ar chat es", "¿Qué has comido hoy en casa?", "¡Qué bien! ¿Qué has comido hoy en casa?", "ar");
chat("ar chat de habe", "Ich habe gestern einen Film gesehen.", "Ich habe gestern einen Film gesehen.", "ar");
const only = process.env.ONLY?.split(",");
process.stdout.write(JSON.stringify(only ? cases.filter((_, i) => only.includes(String(i))) : cases, null, 1));
