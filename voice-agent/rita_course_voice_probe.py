"""Say French, Spanish, Japanese and Korean with Uzywa's voice and write down what a call's recogniser hears back.

The flag that opens the voice for a language must not go on before both halves of a call hold up in
it: the voice speaks it clearly, and the recogniser, listening for Arabic, that language and English
as in a real call, writes the same words in the same language. Fixed synthetic lines, no learner
data; the audio is dropped and only the words heard and a score come back.

    modal run modal_app.py::course_voice        # the keys stay in Modal's secret
"""

from __future__ import annotations

import asyncio
import re
import unicodedata
from difflib import SequenceMatcher
from typing import Any

from rita_course_language_base import JAPANESE_LETTER
from rita_course_languages import course_language
from rita_voice_parts import spoken_parts

#: The share of the words that must come back (a homophone or a dropped "ne" is not a bad voice).
MIN_MATCH = 0.8

#: Each line is said this many times: one unlucky hearing ("la diction" for "l'addition") is not a
#: bad voice, so the middle score decides.
TIMES = 3

#: (language, the voice setting of that turn, what she says). The last line of each language is an
#: Arabic answer with one phrase of the language in it, as a call says it: with the Arabic setting,
#: and a phrase in letters of its own with that language's setting.
LINES: tuple[tuple[str, str, str], ...] = (
    ("fr", "fr", "Bonjour ! Ça va ? On parle de quoi aujourd'hui ?"),
    ("fr", "fr", "Super ! Et tu fais quoi à l'hôpital ?"),
    ("fr", "fr", "Hier, j'ai mangé une pizza avec mes amis."),
    ("fr", "fr", "Je t'ai écrit la règle au tableau."),
    ("fr", "ar", "بتقول: \"L'addition, s'il vous plaît.\""),
    ("es", "es", "¡Hola! ¿Qué tal? ¿De qué hablamos hoy?"),
    ("es", "es", "¡Qué interesante! ¿Y qué haces en el hospital?"),
    ("es", "es", "Ayer comí una pizza con mis amigos."),
    ("es", "es", "Te he escrito la regla en la pizarra."),
    ("es", "ar", 'بتقول: "La cuenta, por favor."'),
    ("ja", "ja", "こんにちは！今日は何を話しましょうか？"),
    ("ja", "ja", "すごいですね！病院でどんな仕事をしていますか？"),
    ("ja", "ja", "昨日、友達と一緒に映画を見ました。"),
    ("ja", "ja", "右にルールを書きました。"),
    ("ja", "ar", 'بتقول: "お会計をお願いします。"'),
    ("ko", "ko", "안녕하세요! 오늘은 무슨 이야기를 할까요?"),
    ("ko", "ko", "와, 대단하네요! 병원에서 무슨 일을 해요?"),
    ("ko", "ko", "어제 친구하고 같이 영화를 봤어요."),
    ("ko", "ko", "오른쪽에 규칙을 썼어요."),
    ("ko", "ar", 'بتقول: "계산서 좀 주세요."'),
)

#: Japanese has no spaces, and where Korean puts them varies: both are compared letter by letter.
_BY_LETTER = re.compile(rf"{JAPANESE_LETTER.pattern}|[\uac00-\ud7a3]|[^\W\u3005-\u3007\u3041-\u30ff\u4e00-\u9fff\uac00-\ud7a3]+")


def bare_words(text: str) -> list[str]:
    """Lower-case words without accents or marks, so spelling alone never fails a line. A Japanese
    or Korean line is taken letter by letter."""

    folded = unicodedata.normalize("NFKD", text.casefold())
    folded = "".join(ch for ch in folded if not unicodedata.combining(ch))
    return _BY_LETTER.findall(unicodedata.normalize("NFC", folded))


def match(said: str, heard: str) -> float:
    return round(SequenceMatcher(None, bare_words(said), bare_words(heard)).ratio(), 2)


async def say(http, key: str, text: str, language: str) -> bytes:
    """The line as raw PCM from the call's voice and model."""

    from rita_cartesia_benchmark import SAMPLE_RATE
    from uzyra_voice_lines import CARTESIA_VERSION, _speech_body
    from uzyra_voice import VOICE_ID

    body = _speech_body(text, language, VOICE_ID)
    body["output_format"] = {
        "container": "raw", "encoding": "pcm_s16le", "sample_rate": SAMPLE_RATE,
    }
    headers = {"Cartesia-Version": CARTESIA_VERSION, "X-API-Key": key}
    async with http.post("https://api.cartesia.ai/tts/bytes", headers=headers, json=body) as response:
        audio = await response.read()
        if response.status != 200:
            raise RuntimeError(f"voice HTTP {response.status}")
        return audio


async def check_line(http, keys: tuple[str, str], line: tuple[str, str, str]) -> dict[str, Any]:
    from rita_cartesia_benchmark import SAMPLE_RATE, _soniox_transcribe_pcm

    language, setting, text = line
    out: dict[str, Any] = {"language": language, "setting": setting, "said": text}
    try:
        # As a call says it: with its own letters, the language changes inside the line.
        course = course_language(language)
        parts = spoken_parts(text, course, setting) if course and course.letters else [(setting, text)]
        sounds = [await say(http, keys[0], piece, code) for code, piece in parts]
        audio = b"".join(sounds)
        heard, _ = await _soniox_transcribe_pcm(
            audio, api_key=keys[1], language_hints=["ar", language, "en"]
        )
    except Exception as error:  # a network or provider problem fails the line, never passes it
        return {**out, "ok": False, "error": f"{type(error).__name__}: {str(error)[:80]}"}
    score = match(text, heard)
    seconds = round(len(audio) / 2 / SAMPLE_RATE, 1)
    return {**out, "heard": heard, "match": score, "seconds": seconds, "ok": score >= MIN_MATCH}


async def run_probe(cartesia_key: str, soniox_key: str, only: str = "") -> dict[str, Any]:
    import aiohttp

    codes = {part.strip() for part in only.split(",") if part.strip()}
    lines = [line for line in LINES if not codes or line[0] in codes]
    results: list[dict[str, Any]] = []
    async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=40)) as http:
        # Two at a time: the voice plan allows few lines at once and live calls share it.
        for at in range(0, len(lines), 2):
            pair = lines[at : at + 2]
            rounds = [
                await asyncio.gather(
                    *(check_line(http, (cartesia_key, soniox_key), line) for line in pair)
                )
                for _ in range(TIMES)
            ]
            results += [middle_try(list(tries)) for tries in zip(*rounds, strict=True)]
    return {"outcome": "ok" if all(r["ok"] for r in results) else "failed", "lines": results}


def middle_try(tries: list[dict[str, Any]]) -> dict[str, Any]:
    """The try with the middle score stands for the line; all the scores are kept beside it."""

    ranked = sorted(tries, key=lambda one: one.get("match", 0.0))
    return {**ranked[len(ranked) // 2], "matches": [one.get("match", 0.0) for one in tries]}


def print_result(result: dict[str, Any]) -> int:
    """Print every line with what was heard; return how many failed (1 when nothing ran)."""

    lines = result.get("lines", [])
    if not lines:
        print(f"nothing ran: {result.get('outcome')}")
        return 1
    for line in lines:
        print(f"{'ok  ' if line['ok'] else 'FAIL'} [{line['language']}/{line['setting']}] {line['said']}")
        print(f"     {line.get('error') or 'heard: ' + line['heard']}")
        if "match" in line:
            print(f"     match {line.get('matches', line['match'])}, {line['seconds']} s")
    failed = sum(not line["ok"] for line in lines)
    print(f"\n{len(lines) - failed} of {len(lines)} lines came back as said")
    return failed
