// What the free conversation's circle asks the model when the learner's language is neither Arabic
// nor English («لغتك»). free-talk-explain.ts writes «فهّمني» for those two; here the English one is
// turned to the learner's language, with the books' rules for it. Pure: tested with node.
import { explainIn, otherLanguage } from "./book-helper-prompt.ts";
import { wordLesson, wordLessonRules } from "./book-word-lesson.ts";
import { talkExplainRequest, type TalkLesson } from "./free-talk-explain.ts";
import { answerCode, answerTokens } from "./study/study-text-prompt.ts";
import { languageName } from "./translate/answer-language.ts";

/** The language «فهّمني» answers in. (An English speaker's is English whatever the wheel says.) */
export const talkAnswerCode = (language: string, learner = "ar"): string =>
  learner === "en" ? "en" : answerCode(language, learner);

export function boardExplainRequest(input: TalkLesson & { language: string; learner?: string }) {
  const code = talkAnswerCode(input.language, input.learner);
  const other = otherLanguage(code);
  // Arabic and English requests are exactly what they were.
  const request = talkExplainRequest({
    ...input,
    language: code === "ar" ? "ar" : "en",
    learner: input.learner === "en" || other ? "en" : "ar",
  });
  if (!other) return request;
  const one = wordLesson(input.quote, input.list).words.length === 1;
  const [system, user] = request.messages;
  return {
    ...request,
    max_completion_tokens: answerTokens(code, request.max_completion_tokens),
    messages: [
      {
        ...system,
        content: system.content
          .replace(wordLessonRules(true, one, "talk", "English"), () =>
            wordLessonRules(true, one, "talk", other, other),
          )
          .replace(explainIn("en"), () => explainIn(code)),
      },
      user,
    ],
  };
}

/** The board's own card rule, with the meaning in the learner's language. */
export function boardCardLine(learner = "ar"): string {
  if (learner !== "ar" && learner !== "en") {
    const name = languageName(learner);
    return `\nFor this grammar board a rule itself can be a card, even without examples. Copy the selected rule or key term on the front and explain its use on the back in ${name}. When the board pairs the language being learned with the meanings in English or another language (a table with a column of them), the front is always the side in the language being learned and the back its meaning in ${name}.`;
  }
  const meaning = learner === "en" ? "its meaning in English" : "its Arabic meaning";
  return `\nFor this grammar board a rule itself can be a card, even without examples. Copy the selected rule or key term on the front and explain its use on the back. When the board pairs Arabic with the language being learned (a table with an Arabic column), the front is always the side in the language being learned and the back ${meaning}: never an Arabic phrase on the front.`;
}
