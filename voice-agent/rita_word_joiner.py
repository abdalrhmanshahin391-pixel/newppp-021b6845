"""Send the voice whole words, never pieces of a word.

The language model streams its reply in small pieces, and an Arabic word is often split across two
or three of them ("هلا" arrives as "ها" then "لا"). The voice speaks each piece as soon as it
arrives, so a split word is spoken with a gap inside it and comes out as "ها لا".

This step sits between the language model and the voice. It holds back only the unfinished last word
of the text so far and releases it when the next piece shows the word has ended. That costs about one
piece of waiting (tens of milliseconds) and the rest of the stream is unchanged.
"""

from __future__ import annotations

import re

from loguru import logger
from pipecat.frames.frames import (
    Frame,
    InterruptionFrame,
    LLMFullResponseEndFrame,
    LLMFullResponseStartFrame,
    LLMTextFrame,
)
from pipecat.processors.frame_processor import FrameDirection, FrameProcessor

# Punctuation that ends a word: nothing can still be glued to it.
_WORD_ENDS = ".!?؟،,;:؛…)]\"”»'’。、！？」』։"
# Japanese has no spaces: a word written in kanji or katakana starts after the hiragana that closes
# the one before (昨日は|友達と|映画を).
_HIRAGANA = re.compile(r"[\u3041-\u309f]")
_KANJI_OR_KATAKANA = re.compile(r"[\u3005-\u3007\u30a1-\u30ff\u4e00-\u9fff]")
# A word longer than this (a URL, a long compound) is released anyway so a reply can never stall.
MAX_HELD_CHARS = 24


def split_at_word_boundary(text: str, *, elision: bool = False) -> tuple[str, str]:
    """Return (text that is safe to speak now, the unfinished last word to hold back).

    `elision`: French glues words with an apostrophe (l'hôtel, j'ai), so one after a letter does not
    end a word there.
    """

    def ends(at: int) -> bool:
        char = text[at]
        if elision and char in "'’" and at > 0 and text[at - 1].isalpha():
            return False
        return char.isspace() or char in _WORD_ENDS

    def starts_japanese_word(at: int) -> bool:
        return bool(_KANJI_OR_KATAKANA.match(text[at]) and _HIRAGANA.match(text[at - 1]))

    if not text or ends(len(text) - 1):
        return text, ""
    start = len(text)
    while start > 0 and not ends(start - 1):
        start -= 1
        if start > 0 and starts_japanese_word(start):
            break
    held = text[start:]
    if len(held) > MAX_HELD_CHARS:
        return text, ""
    return text[:start], held


class RitaWordJoiner(FrameProcessor):
    """Place between the language model and the voice (before the speech cleaner)."""

    def __init__(self, *, elision: bool = False, **kwargs):
        super().__init__(**kwargs)
        self._elision = elision
        self._held = ""
        #: Words that arrived in two or more pieces in the last reply (counts only, never text).
        self.repaired_splits = 0

    async def process_frame(self, frame: Frame, direction: FrameDirection):
        await super().process_frame(frame, direction)
        if direction == FrameDirection.DOWNSTREAM:
            try:
                if isinstance(frame, LLMFullResponseStartFrame | InterruptionFrame):
                    self._held = ""
                    if isinstance(frame, LLMFullResponseStartFrame):
                        self.repaired_splits = 0
                elif isinstance(frame, LLMTextFrame):
                    if self._held and frame.text and not (frame.text[0].isspace() or frame.text[0] in _WORD_ENDS):
                        self.repaired_splits += 1  # this piece continues the word held from before
                    emit, self._held = split_at_word_boundary(
                        self._held + frame.text, elision=self._elision
                    )
                    if not emit:
                        return  # only the start of a word so far; wait for the next piece
                    frame.text = emit
                elif isinstance(frame, LLMFullResponseEndFrame) and self._held:
                    tail, self._held = self._held, ""
                    await self.push_frame(LLMTextFrame(tail), direction)
                if isinstance(frame, LLMFullResponseEndFrame) and self.repaired_splits:
                    logger.bind(repaired_splits=self.repaired_splits).info("Uzywa word joiner repaired split words")
            except Exception as error:  # noqa: BLE001  joining must never silence Uzywa
                logger.bind(error=repr(error)).warning("Uzywa word joiner failed")
                self._held = ""
        await self.push_frame(frame, direction)
