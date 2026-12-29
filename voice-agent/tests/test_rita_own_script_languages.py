"""Japanese, Korean and Armenian calls (Dec 2026): they are written in their own letters, so what was
said, how it ends and how long it is are read from those letters, and every other call stays as it was."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import bot
from rita_cartesia_tts import RitaCartesiaTTSService
from rita_completeness import Ending, ending_of, looks_complete, looks_complete_short_unpunctuated
from rita_course_language_base import common_marks, spoken_words
from rita_course_languages import COURSE_LANGUAGES, CourseMarks
from rita_course_voice_probe import match
from rita_dialect import asks_how_to_say, greeting_for
from rita_dialogue_acts import Act, classify, interrupts_speaking_bot
from rita_free_talk_prompt import free_talk_greeting, free_talk_prompt
from rita_language_commands import detect_language_command
from rita_state import RitaSessionState, infer_turn_language
from rita_study_prompt import study_talk_prompt
from rita_talk_probe import Turn, check_course, measure
from rita_word_joiner import split_at_word_boundary

JAPANESE = {"code": "ja", "name": "Japanese", "speechCode": "ja"}
KOREAN = {"code": "ko", "name": "Korean", "speechCode": "ko"}
ARMENIAN = {"code": "hy", "name": "Armenian", "speechCode": "hy"}


@pytest.mark.parametrize(
    ("learning", "text", "language"),
    [
        ("ja", "昨日、友達と映画を見ました。", "ja"),
        ("ja", "はい", "ja"),
        ("ja", "What does もったいない mean?", "en"),
        ("ja", "I want to order a coffee", "en"),
        ("ja", "شو يعني もったいない؟", "ar"),
        ("ja", "بدي أحكي عن شغلي", "ar"),
        ("ko", "어제 친구하고 영화를 봤어요.", "ko"),
        ("ko", "네", "ko"),
        ("ko", "كيف بقول 안녕하세요 بالكوري؟", "ar"),
        ("hy", "Ես ապրում եմ Երևանում։", "hy"),
        ("hy", "Այո", "hy"),
        ("hy", "Can you explain ջան?", "en"),
        # The other calls keep their reading.
        ("de", "Ich habe Hunger und möchte essen", "de"),
        ("fr", "Bonjour, je voudrais un café.", "fr"),
    ],
)
def test_the_language_of_a_line(learning, text, language):
    assert infer_turn_language(text, learning) == language


def test_marks_and_word_counts_of_their_scripts():
    assert common_marks("元気ですか？はい、元気です。") == "元気ですか?はい,元気です."
    assert common_marks("Ինչպե՞ս ես։") == "Ինչպես ես?"
    assert common_marks("Լավ եմ։ Իսկ դո՞ւ։") == "Լավ եմ. Իսկ դու?"
    assert common_marks("Ո՞վ է նա։ Չգիտեմ։") == "Ով է նա. Չգիտեմ."
    for text in ("شو اسمك؟", "Wie geht's? Gut.", "¿Qué tal?"):
        assert common_marks(text) == text
    assert spoken_words("昨日、友達と映画を見ました。") >= 4
    assert spoken_words("어제 친구를 만났어요") == 3
    assert spoken_words("one two three") == 3


@pytest.mark.parametrize(
    ("learning", "text"),
    [
        ("ja", "私は。"), ("ja", "昨日、友達と。"), ("ja", "日本に。"), ("ja", "それから。"),
        ("ko", "저는."), ("ko", "어제 학교에서."), ("ko", "친구를."), ("ko", "저는 커피를 좋아하지만."),
        ("hy", "Ես ուզում եմ մի։"), ("hy", "Ես և։"),
    ],
)
def test_a_line_that_stops_mid_sentence_waits(learning, text):
    assert ending_of(text, 0.95, learning) is Ending.HANGING
    assert not looks_complete(text, learning)


@pytest.mark.parametrize(
    ("learning", "text"),
    [
        ("ja", "昨日、映画を見ました。"), ("ja", "学生です。"), ("ja", "こんにちは。"), ("ja", "はい。"),
        ("ja", "寿司が好きです。"), ("ja", "ありがとう。"), ("ja", "本当に？"),
        ("ko", "영화를 봤어요."), ("ko", "안녕하세요."), ("ko", "네."), ("ko", "저는 학생입니다."),
        ("ko", "뭐 했어요?"), ("hy", "Ես ուսանող եմ։"), ("hy", "Ինչպե՞ս ես։"),
    ],
)
def test_a_finished_line_is_answered(learning, text):
    assert ending_of(text, 0.95, learning) is Ending.OPEN
    assert looks_complete(text, learning)


def test_thinking_sounds_and_greetings():
    for learning, text in (("ja", "えーと。"), ("ja", "あのー。"), ("ko", "음."), ("ko", "저는 어.")):
        assert ending_of(text, 0.95, learning) is Ending.THINKING, text
    for text in ("こんにちは", "안녕하세요", "Բարև ձեզ"):
        assert looks_complete_short_unpunctuated(text), text


def test_their_endings_are_read_only_for_their_learners():
    for text in ("私は。", "저는."):
        assert ending_of(text, 0.95, "de") is Ending.OPEN
        assert ending_of(text, 0.95, None) is Ending.OPEN


def test_short_turns_are_understood():
    for text, act in (
        ("はい", Act.BACKCHANNEL), ("いいえ", Act.NO), ("知りません", Act.DONT_KNOW), ("わかりません", Act.SIMPLIFY),
        ("네", Act.BACKCHANNEL), ("아니요", Act.NO), ("몰라요", Act.DONT_KNOW),
        ("Այո", Act.YES), ("Ոչ", Act.NO), ("Չգիտեմ", Act.DONT_KNOW),
        ("学生です。", Act.OTHER), ("저는 학생이에요.", Act.OTHER),
    ):
        assert classify(text).act is act, text
    for text in ("ちょっと待って", "잠깐만요", "Սպասիր", "止めて", "그만"):
        assert interrupts_speaking_bot(text)[0], text


def test_orders_to_change_the_language():
    for text, code in (
        ("احكي معي بالياباني", "ja"), ("اشرحلي بالكوري", "ko"), ("احكي معي بالأرمني", "hy"),
        ("speak Japanese", "ja"), ("speak Korean please", "ko"), ("英語で話してください", "en"),
        ("アラビア語で説明してください", "ar"), ("영어로 말해 주세요", "en"), ("아랍어로 설명해 주세요", "ar"),
        ("Խոսիր հայերեն", "hy"), ("Բացատրիր արաբերեն", "ar"),
    ):
        found = detect_language_command(text)
        assert found and found.language == code, text
    for text in ("英語が好きです", "한국어 공부해요", "بدي أحكي ياباني شوي", "Ես սովորում եմ հայերեն"):
        assert detect_language_command(text) is None, text
    assert asks_how_to_say("كيف أحكي صباح الخير بالياباني")


def test_the_prompt_teaches_with_the_languages_own_examples():
    for target, own in ((JAPANESE, "過去形"), (KOREAN, "과거형"), (ARMENIAN, "Անցյալ ժամանակ")):
        course = COURSE_LANGUAGES[target["code"]]
        for learner in ("ar", "en"):
            prompt = free_talk_prompt(target, "side", learner)
            assert "German" not in prompt and "Feierabend" not in prompt
            assert "{" not in prompt and "hurting" in prompt and "Uzywa: [[WAIT]]" in prompt
            assert prompt.count("[[SHEET]]\n#") >= 2
            assert f"in {target['name']}\n  letters" in prompt and "in Latin\n  letters" not in prompt
            assert course.board_rule[0] in prompt or learner == "en"
        assert own in free_talk_prompt(target, "side")
        assert "never mark" in study_talk_prompt(target).replace("\n  ", " ")
    assert "لياباني" in free_talk_greeting(JAPANESE) and "لكوري" in free_talk_greeting(KOREAN)
    assert "your Japanese teacher" in free_talk_greeting(JAPANESE, learner="en")
    assert "こんにちは" in greeting_for("こんにちは", "ja") and "안녕하세요" in greeting_for("안녕하세요", "ko")


def test_the_recogniser_expects_their_words():
    assert "こんにちは" in bot.expected_words(bot.parse_target_language({"targetLanguage": JAPANESE}))
    assert "안녕하세요" in bot.expected_words(bot.parse_target_language({"targetLanguage": KOREAN}))


def _said_in(service: RitaCartesiaTTSService, text: str, context_id: str) -> str:
    return json.loads(service._build_msg(text=text, context_id=context_id))["language"]


def test_an_answer_is_said_in_the_language_it_is_written_in():
    service = RitaCartesiaTTSService(api_key="k", voice_id="v", course=COURSE_LANGUAGES["ja"])
    service.set_turn_language("ja")
    assert _said_in(service, "いいですね！", "one") == "ja"
    # «アラビア語で…» : the turn was Japanese, the answer is Arabic, and it stays Arabic to its end.
    assert _said_in(service, "تمام، ", "two") == "ar"
    assert _said_in(service, "いただきます", "two") == "ar"
    service.set_turn_language("ar")
    assert _said_in(service, "お会計をお願いします。", "three") == "ar"
    service.set_turn_language("en")
    assert _said_in(service, "It means ", "four") == "en"
    assert _said_in(service, "いいですね", "five") == "ja"


def test_other_calls_keep_the_language_of_the_turn():
    for course in (None, COURSE_LANGUAGES["fr"]):
        service = RitaCartesiaTTSService(api_key="k", voice_id="v", course=course)
        service.set_turn_language("de")
        assert _said_in(service, "تمام", "one") == "de"
        assert service._process_word_timestamps_for_language(["Guten", "Tag"], [0.0, 0.4]) == [
            ("Guten", 0.0), ("Tag", 0.4),
        ]


def test_japanese_is_written_in_the_chat_without_spaces():
    service = RitaCartesiaTTSService(api_key="k", voice_id="v", course=COURSE_LANGUAGES["ja"])
    service.set_turn_language("ja")
    _said_in(service, "今日は", "one")
    assert service._process_word_timestamps_for_language(["今", "日", "は"], [0.1, 0.2, 0.3]) == [("今日は", 0.1)]
    korean = RitaCartesiaTTSService(api_key="k", voice_id="v", course=COURSE_LANGUAGES["ko"])
    korean.set_turn_language("ko")
    _said_in(korean, "네, 좋아요", "one")
    assert korean._process_word_timestamps_for_language(["네,", "좋아요"], [0.1, 0.4]) == [
        ("네,", 0.1), ("좋아요", 0.4),
    ]


def test_a_japanese_word_is_not_cut_and_the_first_words_do_not_wait():
    assert split_at_word_boundary("昨日は友") == ("昨日は", "友")
    assert split_at_word_boundary("すごいですね！") == ("すごいですね！", "")
    assert split_at_word_boundary("어제 친") == ("어제 ", "친")
    assert split_at_word_boundary("Guten Mor") == ("Guten ", "Mor")


def test_their_sentences_keep_their_own_marks():
    japanese = CourseMarks(COURSE_LANGUAGES["ja"].marks)
    assert japanese.feed("元気ですか؟") == "元気ですか？"
    japanese.reset()
    assert japanese.feed("شو يعني 猫؟") == "شو يعني 猫؟"


def test_the_whole_turn_follows_the_learner():
    state = RitaSessionState(learning="ja")
    state.observe_user_turn("昨日、友達と映画を見ました。")
    assert state.current_turn_language == state.reply_language() == "ja"
    state.observe_user_turn("شو يعني もったいない؟")
    assert state.current_turn_language == "ar"


def test_the_probe_reads_them():
    right = Turn("x", reply_in="ja", mark="ok")
    said = "いいですね！どんな仕事をしていますか？"
    assert check_course(right, f"[[OK]] {said}", said, "ja") == []
    assert check_course(right, "[[OK]] What do you do?", "What do you do?", "ja")
    measured = measure(f"[[OK]] {said}")
    assert (measured["sentences"], measured["questions"]) == (2, 1) and 4 <= measured["words"] <= 10
    assert match("昨日、映画を見ました。", "昨日映画を見ました") == 1
    assert match("오늘은 무슨 이야기를 할까요?", "오늘은 무슨 이야기를 할 까요") == 1
