# Translation quality: what passes and what fails

A learner picks their language; the Arabic side of what they open is translated into it once and
kept for everyone (`src/lib/translate`). A kept text is read by every later learner, so a translation
is kept only when it passes the checks below, and a new language is offered only when a sample of it
was read against the list.

## A text passes when

| #   | Standard                        | Fails when                                                                               | Who looks                |
| --- | ------------------------------- | ---------------------------------------------------------------------------------------- | ------------------------ |
| 1   | The taught language stays       | a German (or other taught) word, ending or article was changed, translated or lost       | the code, every text     |
| 2   | Nothing is left in Arabic       | an Arabic letter shows to a reader whose language does not use them                      | the code, every text     |
| 3   | It is in the learner's language | another alphabet, or the English copied back                                             | the code, every text     |
| 4   | The marks are whole             | `[[ ]]`, `{{ }}`, `//` or `___` was lost, or HTML came in                                | the code, every text     |
| 5   | Answers stay different          | two answers of one question read the same                                                | the code, every question |
| 6   | It fits                         | more than three times as long as the original                                            | the code, every text     |
| 7   | The meaning is right            | the word's meaning is another sense than the example shows; a rule says something untrue | a reader, a sample       |
| 8   | It reads naturally              | word for word, stiff, or a register a teacher would not use                              | a reader, a sample       |
| 9   | It is true for this reader      | it compares with Arabic, or gives an Arabic speaker's advice                             | a reader, a sample       |
| 10  | One thing has one name          | the same grammar word is called two things on one page                                   | a reader, a sample       |

A text that fails 1 to 6 is asked for once more; failing again it is not kept, and the learner reads
it in English. A language passes when, in its sample, at most 1 text in 50 fails 7 and at most 1 in
20 fails 8 to 10. "A reader" is not a native speaker unless the sample says so: write down who read. Until it passes, the line under the language list counts it as on trial; when it does, add its code to
`PASSED` in `src/lib/translate/languages.ts`.

## The learner's side

- The first group (the page's first slide, five words, five questions) shows within about 3 seconds
  the first time, and at once after that.
- While it is on its way the place shows as loading, never Arabic, and nothing jumps when it comes.
- The rest is asked for at the third, and is there by the sixth.
- Two learners opening the same page together pay for it once.
- The model down, slow, turned off or over the day's limit: the page still opens, in English.
- Right-to-left languages (Urdu, Persian, Hebrew…) read from the right; the taught language does not.

## Sample of a new language

One group each from a beginner's page, an advanced page, a words stop, exercises, a quiz and titles,
from German and from another course; the board's answers and a book page. Record in the table how many
texts were read, by whom, and the failures.

| Language                            | Date       | Texts read | Failed 1 to 6  | Failed 7 | Failed 8 to 10 | Read by                           |
| ----------------------------------- | ---------- | ---------- | -------------- | -------- | -------------- | --------------------------------- |
| Hindi, first instructions           | 2026-12-28 | 127        | 7 (6 caught)   | 17       | 19             | an AI reviewer, no native speaker |
| Mexican Spanish, first instructions | 2026-12-28 | 127        | 3              | 4        | 14             | an AI reviewer, no native speaker |
| Hindi, after the fixes              | 2026-12-28 | 48         | 4 (all caught) | 3 of 44  | 11 of 44       | an AI reviewer, no native speaker |
| Mexican Spanish, after the fixes    | 2026-12-28 | 40         | 3 (all caught) | 3 of 37  | 2 of 37        | an AI reviewer, no native speaker |

What this says: neither language reaches the marks above yet. Mexican Spanish is close, and a learner
can use it; Hindi is right in most places but stiff in about one text in four. The samples are small,
and a few of these errors have been answered in the instructions since (a heading that names taught words, a plan said
in the present). One small group in 20 more languages passed the code's checks almost everywhere,
which says nothing about 7 to 10. Before a language is advertised, let someone who grew up with it
read one lesson.
