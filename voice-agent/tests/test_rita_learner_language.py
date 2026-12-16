"""A learner who learns through English (learnerLanguage "en", chosen in Settings) hears and reads
English, never Arabic; every older page (no learnerLanguage) keeps the Arabic prompts unchanged."""

import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from rita_free_talk_prompt import (  # noqa: E402
    free_talk_greeting,
    free_talk_prompt,
    parse_learner_language,
    voice_call_intro,
)
from rita_study_prompt import study_talk_prompt  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
GERMAN = {"code": "de", "name": "German", "speech_code": "de"}
ARABIC = re.compile("[؀-ۿ]")


def test_the_learner_language_comes_from_the_start_request():
    assert parse_learner_language({"learnerLanguage": "en"}) == "en"
    assert parse_learner_language({"learnerLanguage": "ar"}) == "ar"
    assert parse_learner_language({}) == "ar"
    assert parse_learner_language({"learnerLanguage": "fr"}) == "ar"
    assert parse_learner_language(None) == "ar"


def test_an_english_learner_is_welcomed_in_english():
    assert free_talk_greeting(GERMAN, learner="en") == (
        "Hi! I'm Uzywa, your German teacher. What would you like to talk about today?"
    )
    assert not ARABIC.search(free_talk_greeting(GERMAN, resumed=True, learner="en"))


def test_the_arabic_welcome_is_unchanged_by_default():
    assert free_talk_greeting(GERMAN) == free_talk_greeting(GERMAN, learner="ar")
    assert "معلّمتك للألماني" in free_talk_greeting(GERMAN)


def test_the_english_learners_prompt_says_english_and_never_arabic():
    prompt = free_talk_prompt(GERMAN, "side", learner="en")
    assert "The learner's own language is English" in prompt
    assert "never use\nArabic" in prompt
    assert "| English | German |" in prompt
    assert "Jordanian" not in prompt.split("How to answer:")[1].split("Listening:")[0]
    # Only the shared identity line, one shared example phrase and the two lines that say what an
    # Arabic marker means may hold Arabic letters.
    arabic_lines = [line for line in prompt.splitlines() if ARABIC.search(line)]
    assert len(arabic_lines) <= 4, arabic_lines


def test_the_arabic_prompt_is_unchanged_by_default():
    assert free_talk_prompt(GERMAN, "side") == free_talk_prompt(GERMAN, "side", learner="ar")
    assert "The learner's own language is Arabic" in voice_call_intro("German")


def test_an_english_learners_lesson_is_explained_in_english():
    prompt = study_talk_prompt(GERMAN, None, "automatic", "en")
    assert "Explain in simple English" in prompt
    assert "The learner's own language is English" in prompt
    assert "Learner: Hi Uzywa" in prompt
    # Their choice of German explanations stays theirs.
    assert "Explain in simple German" in study_talk_prompt(GERMAN, None, "de", "en")
    # An Arabic choice left over from before is not used for an English learner.
    assert "Explain in simple English" in study_talk_prompt(GERMAN, None, "ar", "en")


def test_the_worker_passes_the_learner_language_on():
    source = (ROOT / "bot.py").read_text(encoding="utf-8")
    assert "learner = parse_learner_language(body)" in source
    assert "learner=parse_learner_language(body)" in source
    greet = source[source.index("async def greet_learner"):source.index("install_ready_gate(")]
    assert 'tts.set_turn_language("en" if learner == "en" else "ar")' in greet
    assert "learner=learner" in greet
