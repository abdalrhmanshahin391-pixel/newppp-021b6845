"""The shape of a course language and how text in its letters is counted and marked (Dec 2026).

The data itself is in rita_course_languages.py (French, Spanish) and rita_course_own_script.py
(Japanese, Korean, Armenian). Plain data and pure functions, no pipeline imports.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class CourseLanguage:
    code: str
    name: str
    #: everyday words that are not English words too ("on", "me", "a", "son" are left out); a language
    #: with its own letters (`letters`) needs none
    words: frozenset[str]
    #: a sentence almost never ends on these: the learner is mid-sentence
    hanging: frozenset[str]
    #: a sentence can end on these, but usually has not when the voice did not sound finished
    soft_hanging: frozenset[str]
    #: thinking sounds that are words in another language ("eh")
    thinking: frozenset[str]
    #: words the recogniser is told to expect
    terms: tuple[str, ...]
    #: said when an answer was all board / all sheet and no speech
    board_look: str
    see_below: str
    #: her one spoken line for a rule / for words on the board: beside the chat, in a sheet
    board_rule: tuple[str, str]
    board_words: tuple[str, str]
    #: rules about this language only, for the prompt
    care: str
    marking: str
    #: the prompt's example turns, for an Arabic speaker and for a learner through English
    examples_ar: str
    examples_en: str
    #: the language's own ?, comma and semicolon
    marks: str = "?,;"
    #: how a question ends, for the prompt
    question: str = "?"
    #: its letters, when they are neither Latin nor Arabic
    letters: re.Pattern[str] | None = None
    #: Japanese and Korean join small words onto the word before, so the end of a line is read by its
    #: last letters: an ending that closes a sentence, one that leaves it open, one that often does,
    #: and a thinking sound
    closed_end: re.Pattern[str] | None = None
    open_end: re.Pattern[str] | None = None
    soft_open_end: re.Pattern[str] | None = None
    thinking_end: re.Pattern[str] | None = None


def _words(text: str) -> frozenset[str]:
    return frozenset(text.split())


#: Kana and kanji. Japanese is written without spaces, so its words cannot be counted by them.
JAPANESE_LETTER = re.compile(r"[\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff]")
_JAPANESE_SIGN = re.compile(r"[\u3001-\u3007\u300c-\u300f\u3041-\u30ff\u4e00-\u9fff\uff01\uff1f]")
_LETTERS_IN_A_WORD = 3


def japanese_line(text: str) -> bool:
    """Whether a piece of speech is Japanese, its marks (。？「」) included."""

    return bool(_JAPANESE_SIGN.search(text or ""))


def spoken_words(text: str) -> int:
    """About how many words a line has: by its spaces, and in Japanese one for every three letters."""

    count = 0
    for piece in (text or "").split():
        japanese = len(JAPANESE_LETTER.findall(piece))
        count += max(1, round(japanese / _LETTERS_IN_A_WORD)) if japanese else 1
    return count


_WIDE_MARKS = str.maketrans("？！。、，", "?!.,,")
_ARMENIAN = re.compile(r"[\u0531-\u0587]")
_ARMENIAN_IN_WORD = str.maketrans("", "", "\u055b\u055c\u055e")


def common_marks(text: str) -> str:
    """The line with ? ! . and , for the marks of Japanese and Armenian; any other text unchanged.

    Armenian writes its question mark inside the word asked about («Ինչպե՞ս ես։»): a last sentence with
    one gets a ? at its end, and the marks inside words are taken out.
    """

    line = (text or "").translate(_WIDE_MARKS)
    if not _ARMENIAN.search(line):
        return line
    last = re.split(r"[։.!?]\s*(?=\S)", line)[-1]
    asked = "\u055e" in last
    line = line.translate(_ARMENIAN_IN_WORD).replace("։", ".")
    return line.rstrip(". ") + "?" if asked else line
