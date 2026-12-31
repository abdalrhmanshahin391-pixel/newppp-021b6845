"""Japanese, Korean and Armenian calls (Dec 2026): they are written in their own letters, so what was
said, how it ends and how long it is are read from those letters, and every other call stays as it was."""

import asyncio
import base64
import json
import sys
from pathlib import Path
from unittest.mock import AsyncMock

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
from rita_voice_parts import AnswerParts, spoken_parts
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


class _Voice:
    """The voice's side of a call: it keeps what it was sent."""

    state = "open"

    def __init__(self):
        self.sent: list[dict] = []

    async def send(self, message: str):
        self.sent.append(json.loads(message))


def _service(code: str, turn: str):
    service = RitaCartesiaTTSService(api_key="k", voice_id="v", course=COURSE_LANGUAGES[code])
    service.set_turn_language(turn)
    voice = _Voice()
    service._websocket = voice
    service._get_websocket = lambda: voice
    service.start_tts_usage_metrics = AsyncMock()
    return service, voice


async def _speak(service, *pieces: str, context_id: str = "a"):
    for piece in pieces:
        async for _ in service.run_tts(piece, context_id):
            pass


def _sent(voice) -> list[tuple[str, str, str, bool]]:
    return [(m["context_id"], m["language"], m["transcript"], m["continue"]) for m in voice.sent]


def test_an_answer_is_said_in_the_languages_it_is_written_in():
    ja = COURSE_LANGUAGES["ja"]
    ko = COURSE_LANGUAGES["ko"]
    assert spoken_parts('بتقول: "お会計をお願いします。"', ja, "ar") == [
        ("ar", 'بتقول: "'), ("ja", 'お会計をお願いします。"')
    ]
    assert spoken_parts("답답하다 يعني تحس بالضيق.", ko, "ar") == [("ko", "답답하다 "), ("ar", "يعني تحس بالضيق.")]
    assert spoken_parts("답답하다 means to feel stuffy.", ko, "en") == [("ko", "답답하다 "), ("en", "means to feel stuffy.")]
    # A term in Latin letters stays with the words before it.
    assert spoken_parts("يعني tachycardia عند الكبار", ja, "ar") == [("ar", "يعني tachycardia عند الكبار")]
    assert spoken_parts("Wi-Fiはありますか？", ja, "ja") == [("ja", "Wi-Fiはありますか？")]
    assert spoken_parts("このTシャツ、いいですね！", ja, "en") == [("ja", "このTシャツ、いいですね！")]
    assert spoken_parts("「 123", ja, "ja") == [("ja", "「 123")]
    # «アラビア語で…»: the turn was Japanese and the answer is Arabic.
    assert spoken_parts("تمام، شو بدك؟", ja, "ja") == [("ar", "تمام، شو بدك؟")]


def test_the_parts_of_an_answer_are_made_one_after_the_other():
    async def call():
        service, voice = _service("ja", "ar")
        await _speak(service, "بتقول: ", '"', "お会計を", "お願いします。", '" ', "واضح؟")
        await service.flush_audio("a")
        first = _sent(voice)
        assert first == [("a", "ar", "بتقول: ", True), ("a", "ar", '"', True), ("a", "ar", "", False)]
        answer = service._answers["a"]
        waiting, said = answer.done("a")
        assert not said and [(m.language, m.text) for m in waiting] == [
            ("ja", "お会計を"), ("ja", "お願いします。"), ("ja", '" '), ("ja", "")
        ]
        waiting, said = answer.done("a_p1")
        assert not said and [(m.part_id, m.language, m.text, m.more) for m in waiting] == [
            ("a_p2", "ar", "واضح؟", True), ("a_p2", "ar", "", False)
        ]
        assert answer.done("a_p2") == ([], True)

    asyncio.run(call())


def test_the_call_plays_the_parts_as_one_answer():
    async def call():
        service, voice = _service("ja", "ar")
        await _speak(service, "بتقول ", "今日は")
        await service.flush_audio("a")
        sound = base64.b64encode(b"\0" * 48_000).decode()  # one second

        def words(part, said, starts):
            return {"type": "timestamps", "context_id": part,
                    "word_timestamps": {"words": said, "start": starts}}

        async def messages():
            for message in (
                {"type": "chunk", "context_id": "a", "data": sound},
                words("a", ["بتقول"], [0.1]),
                {"type": "done", "context_id": "a"},
                {"type": "chunk", "context_id": "a_p1", "data": sound},
                words("a_p1", ["今", "日", "は"], [0.2, 0.3, 0.4]),
                {"type": "done", "context_id": "a_p1"},
            ):
                yield json.dumps(message)

        class Socket(_Voice):
            def __aiter__(self):
                return messages()

        socket = Socket()
        service._get_websocket = lambda: socket
        service._sample_rate = 24_000
        service.audio_context_available = lambda context_id: context_id == "a"
        for name in ("stop_ttfb_metrics", "add_word_timestamps", "remove_audio_context",
                     "append_to_audio_context"):
            setattr(service, name, AsyncMock())
        await service._process_messages()
        assert [(m["context_id"], m["language"]) for m in socket.sent] == [("a_p1", "ja")] * 2
        assert [call.args[0] for call in service.append_to_audio_context.await_args_list] == ["a", "a"]
        timed = [call.args for call in service.add_word_timestamps.await_args_list]
        assert timed == [
            ([("بتقول", 0.1)], "a"),
            ([("今日は", 1.2)], "a"),
            ([("TTSStoppedFrame", 0), ("Reset", 0)], "a"),
        ]
        service.remove_audio_context.assert_awaited_once_with("a")
        assert service._answers == {}

    asyncio.run(call())


def test_an_interruption_stops_the_part_being_made_and_drops_the_rest():
    async def call():
        service, voice = _service("ko", "ar")
        await _speak(service, "بتقول ", "계산서 ", "يعني")
        service._answers["a"].done("a")
        service.stop_all_metrics = AsyncMock()
        await service.on_audio_context_interrupted("a")
        assert voice.sent[-1] == {"context_id": "a_p1", "cancel": True}
        assert service._answers == {}

    asyncio.run(call())


def test_korean_words_keep_their_spaces():
    answer = AnswerParts("a", COURSE_LANGUAGES["ko"], "ko")
    answer.feed("네, 좋아요")
    words = RitaCartesiaTTSService._part_words
    assert words(answer, "a", ["네,", "좋아요"], [0.1, 0.4]) == [("네,", 0.1), ("좋아요", 0.4)]
    assert words(answer, "a", ["좋", "아", "요"], [0.1, 0.2, 0.3]) == [("좋아요", 0.1)]


def test_other_calls_send_whole_answers_as_before():
    for course in (None, COURSE_LANGUAGES["fr"], COURSE_LANGUAGES["hy"]):
        service = RitaCartesiaTTSService(api_key="k", voice_id="v", course=course)
        service.set_turn_language("de")
        assert service._course is None
        assert json.loads(service._build_msg(text="تمام", context_id="one"))["language"] == "de"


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
