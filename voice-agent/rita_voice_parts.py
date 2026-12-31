"""One spoken answer in the languages it is written in (Dec 2026).

Uzywa's voice says one language per request: a Japanese phrase inside an Arabic answer («بتقول:
"お会計をお願いします。"»), read with the Arabic setting, came back from the recogniser as noise. For a
language with its own letters an answer is therefore said in parts, each with its own language, one
after the other: the next part starts when the voice has made the one before it, so the parts never
mix and one call never asks for two at once.

Pure state, no network: rita_cartesia_tts.py sends what this returns.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import NamedTuple

from rita_course_language_base import CourseLanguage

_ARABIC = re.compile("[\u0621-\u064a\u066e-\u06d3]")
_LATIN_WORD = re.compile(r"[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ'’-]*")


class PartMessage(NamedTuple):
    part_id: str
    language: str
    text: str
    #: False: the part is complete (sent with no text)
    more: bool


@dataclass
class _Part:
    id: str
    language: str
    #: how long its sound is, so far
    seconds: float = 0.0
    waiting: list[PartMessage] = field(default_factory=list)


def language_runs(
    text: str, course: CourseLanguage, base: str, current: str
) -> list[tuple[str, str]]:
    """The text cut where its language changes: [(language, piece)], "" while nothing tells it.

    Arabic letters are Arabic and the course's own letters its language. Latin letters keep the
    language of what stands before them (a medical term in an Arabic answer, "Wi-Fi" in a Japanese
    one), except in an answer to an English line, where an English word goes back to English. Spaces,
    marks and digits stay with the piece before them.
    """

    own = course.letters
    runs: list[tuple[str, str]] = []
    language, start, at = current, 0, 0
    while at < len(text):
        found, end = "", at + 1
        if _ARABIC.match(text, at):
            found = "ar"
        elif own is not None and own.match(text, at):
            found = course.code
        elif word := _LATIN_WORD.match(text, at):
            end = word.end()
            glued = own is not None and (
                (at > 0 and own.match(text, at - 1)) or (end < len(text) and own.match(text, end))
            )
            if base == "en" and not glued:
                found = "en"
            elif not language:
                found = base
        if found and found != language:
            if language:
                runs.append((language, text[start:at]))
                start = at
            language = found
        at = end
    runs.append((language, text[start:]))
    return [run for run in runs if run[1]]


class AnswerParts:
    """The parts of one answer, in order. The first keeps the answer's own id."""

    def __init__(self, answer_id: str, course: CourseLanguage, base: str):
        self._id = answer_id
        self._course = course
        self._base = base
        self._parts: list[_Part] = []
        self._playing = 0
        self._lead = ""
        self._finished = False

    @property
    def active_id(self) -> str:
        """The part the voice is making now."""

        return self._parts[self._playing].id if self._parts else self._id

    def feed(self, text: str) -> list[PartMessage]:
        """The next words of the answer: what to send now."""

        out: list[PartMessage] = []
        current = self._parts[-1].language if self._parts else ""
        for language, piece in language_runs(self._lead + text, self._course, self._base, current):
            self._lead = ""
            if not language:  # only marks so far: they go with the first word
                self._lead = piece
            else:
                out += self._say(language, piece)
        return out

    def finish(self) -> list[PartMessage]:
        """The answer is complete."""

        if self._finished:
            return []
        self._finished = True
        out = self._say(self._base, self._lead) if self._lead.strip() else []
        self._lead = ""
        return out + (self._emit("", more=False) if self._parts else [])

    def done(self, part_id: str) -> tuple[list[PartMessage], bool]:
        """The voice has made this part: (what to send now, whether the whole answer is said)."""

        if not self._parts or part_id != self.active_id:
            return [], False
        if self._playing == len(self._parts) - 1:
            return [], True
        self._playing += 1
        part = self._parts[self._playing]
        waiting, part.waiting = part.waiting, []
        return waiting, False

    def language(self, part_id: str) -> str:
        return next((part.language for part in self._parts if part.id == part_id), self._base)

    def add_sound(self, part_id: str, seconds: float) -> None:
        for part in self._parts:
            if part.id == part_id:
                part.seconds += seconds

    def starts_at(self, part_id: str) -> float:
        """Where this part starts in the answer's sound, in seconds."""

        start = 0.0
        for part in self._parts:
            if part.id == part_id:
                break
            start += part.seconds
        return start

    def _say(self, language: str, text: str) -> list[PartMessage]:
        out: list[PartMessage] = []
        if self._parts and self._parts[-1].language != language:
            out += self._emit("", more=False)
        if not self._parts or self._parts[-1].language != language:
            count = len(self._parts)
            self._parts.append(_Part(f"{self._id}_p{count}" if count else self._id, language))
        return out + self._emit(text, more=True)

    def _emit(self, text: str, *, more: bool) -> list[PartMessage]:
        part = self._parts[-1]
        message = PartMessage(part.id, part.language, text, more)
        if len(self._parts) - 1 == self._playing:
            return [message]
        part.waiting.append(message)
        return []


def answer_id_of(part_id: str) -> str:
    """The answer a part belongs to."""

    return re.sub(r"_p\d+$", "", part_id)


def spoken_parts(text: str, course: CourseLanguage, base: str) -> list[tuple[str, str]]:
    """A whole line as the voice will say it: [(language, piece)]."""

    answer = AnswerParts("line", course, base)
    messages = answer.feed(text) + answer.finish()
    for part in list(answer._parts):
        messages += answer.done(part.id)[0]
    said: dict[str, tuple[str, str]] = {}
    for message in messages:
        before = said.get(message.part_id, (message.language, ""))[1]
        said[message.part_id] = (message.language, before + message.text)
    return list(said.values())
