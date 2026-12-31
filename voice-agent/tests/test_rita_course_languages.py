"""French and Spanish calls (Dec 2026): what was said is told apart from English, the voice, the
waits and the prompt follow the language, and a German or English call is read as before."""

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bot
from rita_cartesia_tts import RitaCartesiaTTSService
from rita_completeness import Ending, ending_of, looks_complete, looks_complete_short_unpunctuated
from rita_course_languages import (
    COURSE_LANGUAGES,
    CourseMarks,
    course_language,
    spoken_course_language,
)
from rita_course_voice_probe import LINES, match, middle_try
from rita_dialect import LANGUAGE_NAMES, asks_how_to_say, greeting_for
from rita_dialogue_acts import Act, classify, interrupts_speaking_bot
from rita_free_talk_prompt import BOARD_LOOK, free_talk_greeting, free_talk_prompt
from rita_language_commands import detect_language_command
from rita_state import RitaSessionState, infer_turn_language
from rita_study_prompt import study_talk_prompt
from rita_talk_probe import TALKS, Turn, check_course, measure
from rita_word_joiner import split_at_word_boundary

FRENCH = {"code": "fr", "name": "French", "speechCode": "fr"}
SPANISH = {"code": "es", "name": "Spanish", "speechCode": "es"}


@pytest.mark.parametrize(
    ("learning", "text", "language"),
    [
        ("fr", "Bonjour, je voudrais un café.", "fr"),
        ("fr", "J'aime le football", "fr"),
        ("fr", "Tu es du Maroc ?", "fr"),
        ("fr", "Oui", "fr"),
        ("fr", "I want to order a coffee", "en"),
        ("fr", "What does dépaysement mean?", "en"),
        ("fr", "كيف بقول Bonjour بالفرنسي؟", "ar"),
        ("es", "Hola, quiero un café", "es"),
        ("es", "He comido con mi hermano", "es"),
        ("es", "Sí", "es"),
        ("es", "Can you explain ser and estar?", "en"),
        ("es", "شو يعني ojalá بالإسباني؟", "ar"),
        # The other calls keep their reading, French words included.
        ("de", "Ich habe Hunger und möchte essen", "de"),
        ("de", "I was there yesterday with my friend", "en"),
        (None, "Bonjour mon ami", "en"),
    ],
)
def test_the_language_of_a_line(learning, text, language):
    assert infer_turn_language(text, learning) == language


def test_only_a_french_or_spanish_learner_gets_the_new_reading():
    assert course_language("es-mx") is COURSE_LANGUAGES["es"]
    assert course_language("de") is course_language(None) is None
    assert spoken_course_language("Bonjour", "de") is None


def test_the_voice_speaks_the_language_of_the_turn():
    service = RitaCartesiaTTSService(api_key="k", voice_id="v")
    for code in ("fr", "es", "de", "en", "ar"):
        service.set_turn_language(code)
        assert service._rita_language == code
    service.set_turn_language("nl")
    assert service._rita_language == "ar"
    state = RitaSessionState(learning="fr")
    state.observe_user_turn("Je m'appelle Sami.")
    assert state.current_turn_language == state.reply_language() == "fr"
    assert {"fr", "es"} <= set(LANGUAGE_NAMES)
    source = (Path(bot.__file__)).read_text(encoding="utf-8")
    assert source.count("in LANGUAGE_NAMES") == 2
    assert source.count('learning=target["code"] if target else None') == 2


def test_the_recogniser_expects_the_language_taught():
    assert "Bonjour" in bot.expected_words(bot.parse_target_language({"targetLanguage": FRENCH}))
    assert "Hola" in bot.expected_words(bot.parse_target_language({"targetLanguage": SPANISH}))
    assert bot.expected_words(None) == ["German Lab", "Guten Morgen"]
    assert bot.expected_words({"code": "de"}) == ["German Lab", "Guten Morgen"]


@pytest.mark.parametrize(
    ("learning", "text"),
    [("fr", "Je voudrais un."), ("fr", "J'habite à."), ("fr", "Je pense que."),
     ("es", "Quiero comprar una."), ("es", "Vivo en."), ("es", "Hablo con mi hermano y.")],
)
def test_a_line_that_stops_mid_sentence_waits(learning, text):
    assert ending_of(text, 0.95, learning) is Ending.HANGING
    assert not looks_complete(text, learning)


def test_finished_lines_and_thinking_sounds():
    for learning, text in (("fr", "Je suis étudiant."), ("fr", "Donne-le."), ("fr", "C'est pour qui ?"),
                           ("es", "No lo sé."), ("es", "Me gusta mucho el café.")):
        assert ending_of(text, 0.95, learning) is Ending.OPEN, text
    assert ending_of("Je veux, euh.", 0.95, "fr") is Ending.THINKING
    assert ending_of("Quiero, eh.", 0.95, "es") is Ending.THINKING
    for text in ("Bonjour ça va", "Hola, ¿qué tal?", "Comment vas-tu"):
        assert looks_complete_short_unpunctuated(text), text


def test_their_words_do_not_hold_a_german_or_english_line():
    for learning, text in (("de", "Ich mag es."), ("en", "I have a son."), ("en", "Please tell me."), (None, "Ich mag es.")):
        assert ending_of(text, 0.3, learning) is Ending.OPEN, text
        assert looks_complete(text, learning)


def test_short_turns_are_understood():
    for text, act in (("Oui.", Act.YES), ("Sí", Act.YES), ("Non", Act.NO), ("Je ne sais pas", Act.DONT_KNOW),
                      ("No sé", Act.DONT_KNOW), ("Je ne comprends pas", Act.SIMPLIFY), ("No entiendo", Act.SIMPLIFY),
                      ("J'ai compris", Act.UNDERSTOOD), ("Répète s'il te plaît", Act.REPEAT),
                      ("Je m'appelle Sami", Act.OTHER), ("Me gusta el café", Act.OTHER)):
        assert classify(text).act is act, text
    for text in ("Arrête", "¡Basta!", "Attends", "Espera"):
        assert interrupts_speaking_bot(text)[0], text


def test_orders_to_change_the_language():
    for text, code in (("احكي معي بالفرنسي", "fr"), ("اشرحلي بالإسباني", "es"), ("speak French", "fr"),
                       ("Parle-moi en français", "fr"), ("Tu peux m'expliquer en arabe ?", "ar"),
                       ("¿Puedes hablar en inglés?", "en"), ("Explícame esto en árabe", "ar")):
        assert detect_language_command(text).language == code, text
    for text in ("Je parle français au travail", "Hablar español es difícil", "Habla español", "بدي أحكي فرنسي شوي"):
        assert detect_language_command(text) is None, text
    for text in ("كيف أحكي صباح الخير بالفرنسي", "Comment on dit good morning ?", "¿Cómo se dice car?"):
        assert asks_how_to_say(text), text


def test_the_prompt_teaches_with_the_languages_own_examples():
    for target, own, other in ((FRENCH, "passé composé", "Ser y estar"), (SPANISH, "Ser y estar", "passé composé")):
        for learner in ("ar", "en"):
            prompt = free_talk_prompt(target, "side", learner)
            assert "German" not in prompt and "Feierabend" not in prompt
            assert "never mark or" in prompt.replace("\n  ", " ")
            assert prompt.count("[[SHEET]]\n#") >= 2 and "Uzywa: [[WAIT]]" in prompt
            assert "{" not in prompt and "hurting" in prompt
            assert other not in prompt
        assert own in free_talk_prompt(target, "side")
        assert "never mark" in study_talk_prompt(target)
        assert BOARD_LOOK[target["code"]]
    assert "Je t'ai écrit la règle à droite." in free_talk_prompt(FRENCH, "side")
    assert "Te he escrito la regla en la pizarra." in free_talk_prompt(SPANISH, "sheet")
    german = free_talk_prompt({"code": "de", "name": "German"}, "side")
    assert "Feierabend" in german and "sound the same" not in german


def test_her_first_words():
    assert "معلّمتك للفرنسي" in free_talk_greeting(FRENCH)
    assert "your Spanish teacher" in free_talk_greeting(SPANISH, learner="en")
    assert "Bonjour" in greeting_for("Bonjour", "fr") or "Salut" in greeting_for("Bonjour", "fr")


def test_french_words_stay_whole_across_an_apostrophe():
    assert split_at_word_boundary("Je vais à l'", elision=True) == ("Je vais à ", "l'")
    assert split_at_word_boundary("Je vais à l'hô", elision=True) == ("Je vais à ", "l'hô")
    assert split_at_word_boundary("il dit 'oui '", elision=True) == ("il dit 'oui '", "")
    assert split_at_word_boundary("I don'") == ("I don'", "")


def test_the_probe_reads_the_language_the_mark_and_the_wait():
    right = Turn("x", reply_in="fr", mark="ok")
    assert check_course(right, "[[OK]] Super ! Tu fais quoi ?", "Super ! Tu fais quoi ?", "fr") == []
    assert check_course(right, "[[FIX]] Super !", "Super !", "fr") == ["marked fix, not ok"]
    assert check_course(right, "[[OK]] What do you do?", "What do you do?", "fr") == ["answered in en, not in fr"]
    assert check_course(Turn("x", wait=True), "[[WAIT]]", "", "fr") == []
    assert check_course(Turn("x", wait=True), "Oui ?", "Oui ?", "fr")
    assert check_course(Turn("x"), "[[WAIT]]", "", "fr") == ["waited on a finished line"]
    assert measure("[[OK]] Super !")["spoken"] == "Super !"
    assert {talk.target["code"] for talk in TALKS} == {"en", "de", "fr", "es", "ja", "ko"}
    assert match("L'hôtel, c'est ici.", "l hotel c est ici") == 1
    assert {line[0] for line in LINES} == {"fr", "es", "ja", "ko"}


@pytest.mark.parametrize(
    ("pieces", "said"),
    [
        (["[[OK]] ¿Cómo ", "estás؟"], "[[OK]] ¿Cómo estás?"),
        (["Enchanté، Sami", "؟"], "Enchanté, Sami?"),
        (["\"ojalá\" ", "يعني إن شاء الله، ", "واضح؟"], '"ojalá" يعني إن شاء الله، واضح؟'),
        (["شو يعني ", "dommage؟"], "شو يعني dommage؟"),
    ],
)
def test_a_french_or_spanish_sentence_keeps_its_own_marks(pieces, said):
    marks = CourseMarks()
    assert "".join(marks.feed(piece) for piece in pieces) == said
    marks.reset()
    assert marks.feed("Hola؟") == "Hola?"


def test_the_middle_hearing_stands_for_a_line():
    tries = [{"match": 0.6, "ok": False}, {"match": 1.0, "ok": True}, {"match": 0.9, "ok": True}]
    assert middle_try(tries) == {"match": 0.9, "ok": True, "matches": [0.6, 1.0, 0.9]}


def test_a_word_question_and_the_mark_rules_reach_the_french_and_spanish_prompts_only():
    rule = "What a word or phrase means: say it aloud"
    for target in (FRENCH, SPANISH):
        assert rule in free_talk_prompt(target)
        assert "One mark at most" in free_talk_prompt(target)
    assert rule not in free_talk_prompt({"code": "de", "name": "German", "speechCode": "de"})
