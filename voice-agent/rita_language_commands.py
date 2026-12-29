"""Spoken or typed requests to change the language Uzywa answers in.

Only a request in the shape of an order locks the language: "احكي معي بالإنجليزي",
"اشرحلي بالعربي", "speak English", "explain dative in English", "sprich Deutsch". A learner who
only mentions a language ("I speak German at work", "talk about German grammar") has asked for
nothing. A wrong lock is worse than a missed one, because it holds for the rest of the session.

Arabic is matched after `normalize`, so hamza forms (أحكي/احكي), "ى/ي" and "ة/ه" all agree.
"""

from __future__ import annotations

import re
from typing import NamedTuple

from rita_dialogue_acts import normalize


class LanguageCommand(NamedTuple):
    language: str  # ar | en | de | fr | es | ja | ko | hy
    dialect: str  # ar-JO | standard | en-GB
    #: the order was to explain in a language; how-to-say questions may still carry it
    explain: bool = False


# "I want to / I'd like to / I love to", before a first-person verb: a wish, not an order.
_WISH = r"(?:^|\s)(?:بدي|بدنا|حاب|حابب|حابه|حابة|بحب|نفسي|اريد|بتمني|ودي)"
_TALK = r"(?:احكي|احكو|تحكي|حكي|تكلم|تكلمي|كلمني|كلمينا|جاوب|جاوبي|رد|ردي)"
_EXPLAIN = r"(?:اشرح|اشرحي|تشرح|تشرحي|شرح|فسر|فسري|تفسر|تفسري)"
# "اشرحلي" glues the pronoun on; "احكي معي" keeps it apart.
_ME = r"(?:ل(?:ي|نا|ه))?(?:\s+(?:لي|لنا|معي|معنا|معاي))?"
# `normalize` folds the doubled lam of "باللغة" and "باللهجة", so they read "بالغه" and "بالهجه".
_BY = r"\s+(?:(?:ب|بالغه\s+|بلغه\s+|بالهجه\s+|بلهجه\s+)(?:ال)?)?"

_AR_ENGLISH = r"(?:انجليز|انكليز)(?:ي|يه)?"
_AR_GERMAN = r"(?:ال)?ماني(?:ه)?"
_AR_FRENCH = r"(?:فرنسي(?:ه)?|فرنساوي)"
_AR_SPANISH = r"(?:ا?سباني(?:ه|ولي)?|سبانش)"
_AR_OTHERS = {"ja": r"ياباني(?:ه)?", "ko": r"كوري(?:ه)?", "hy": r"ارمني(?:ه)?"}
_AR_ARABIC = r"(?:عربي\s+فصيح|عرب(?:ي|يه)|فصحي|اردني(?:ه)?)"

_EN_LANG = r"(english|german|arabic|deutsch|french|spanish|japanese|korean|armenian)"
_EN_LEAD = (
    r"(?:^|[.!?,;]\s*|\b(?:please|pls|can you|could you|would you|will you|let'?s|you can|you could|"
    r"you should|you must|i want you to|i'?d like you to|i would like you to)\s+(?:please\s+)?)"
)
_DE_LEAD = r"(?:^|[.!?,;]\s*|\b(?:bitte|kannst du|könntest du|kannst|könnte)\s+)"

_EN_NAMES = {"english": "en", "german": "de", "deutsch": "de", "arabic": "ar",
             "french": "fr", "spanish": "es", "japanese": "ja", "korean": "ko", "armenian": "hy"}
_DE_NAMES = {"deutsch": "de", "englisch": "en", "arabisch": "ar"}

#: "Parle français", "Explique en arabe", "Tu peux parler en anglais ?", "Háblame en inglés",
#: "¿Puedes hablar en inglés?". An infinitive counts only after "can you" ("Parler français est
#: difficile" orders nothing), and a bare "Habla español" is left alone: it also means "she speaks
#: Spanish".
_FR_NAMES = {"français": "fr", "anglais": "en", "arabe": "ar", "espagnol": "es", "allemand": "de"}
_ES_NAMES = {"español": "es", "inglés": "en", "árabe": "ar", "francés": "fr", "alemán": "de"}
_FR_CAN = r"\b(?:peux-tu|tu peux|pouvez-vous|vous pouvez)\s+(?:me\s+|m['’])?"
_ES_CAN = r"\b(?:puedes|puede|podrías)\s+(?:me\s+)?"
_FR_ORDER = re.compile(
    rf"(?:(?:^|[.!?,;]\s*)(?:parl(?:e|ez)|répon(?:ds|dez)|(?P<explain>expliqu(?:e|ez)))(?:-moi)?"
    rf"|{_FR_CAN}(?:parler|répondre|(?P<explain2>expliquer)))\b"
    rf"[^.?!]{{0,30}}?\b(?P<name>{'|'.join(_FR_NAMES)})\b"
)
_ES_ORDER = re.compile(
    rf"(?:(?:^|[.!?¡¿,;]\s*)(?:háblame|hábleme|respóndeme|contéstame|(?:habla|responde|contesta)(?=\s+en\b)"
    rf"|(?P<explain>explícame|explíqueme))"
    rf"|{_ES_CAN}(?:hablar(?:me)?|responder(?:me)?|(?P<explain2>explicar(?:me)?)))\b"
    rf"[^.?!]{{0,30}}?\b(?P<name>{'|'.join(_ES_NAMES)})\b"
)

#: 「英語で話してください」「アラビア語で説明して」: the language, で, and a verb asked for.
_JA_NAMES = {"日本語": "ja", "英語": "en", "アラビア語": "ar"}
_JA_ORDER = re.compile(
    rf"(?P<name>{'|'.join(_JA_NAMES)})で(?:もっと|少し|ゆっくり)?"
    r"(?:(?P<explain>説明して)|話して|答えて|しゃべって|言って)"
)
#: "영어로 말해 주세요", "아랍어로 설명해 줘"
_KO_NAMES = {"한국어": "ko", "영어": "en", "아랍어": "ar"}
_KO_ORDER = re.compile(
    rf"(?P<name>{'|'.join(_KO_NAMES)})로\s+(?:좀\s+|천천히\s+)?"
    r"(?:(?P<explain>설명해)|말해|말씀해|대답해|얘기해|이야기해)"
)
#: «Խոսիր հայերեն», «Բացատրիր արաբերեն»
_HY_NAMES = {"հայերեն": "hy", "անգլերեն": "en", "արաբերեն": "ar"}
_HY_ORDER = re.compile(
    rf"(?:(?P<explain>բացատրի?ր|բացատրեք)|խոսի?ր|խոսեք|պատասխանի?ր|պատասխանեք)\s+"
    rf"(?:ինձ\s+|ինձ հետ\s+)?(?P<name>{'|'.join(_HY_NAMES)})"
)


def _from_arabic(stem: str) -> LanguageCommand:
    if re.fullmatch(_AR_ENGLISH, stem):
        return LanguageCommand("en", "en-GB")
    if re.fullmatch(_AR_GERMAN, stem):
        return LanguageCommand("de", "standard")
    if re.fullmatch(_AR_FRENCH, stem):
        return LanguageCommand("fr", "standard")
    if re.fullmatch(_AR_SPANISH, stem):
        return LanguageCommand("es", "standard")
    for code, name in _AR_OTHERS.items():
        if re.fullmatch(name, stem):
            return LanguageCommand(code, "standard")
    if stem.startswith("فصح") or "فصيح" in stem:
        return LanguageCommand("ar", "standard")
    return LanguageCommand("ar", "ar-JO")


def detect_language_command(text: str, *, how_to_say: bool = False) -> LanguageCommand | None:
    """The language change this turn orders, or None.

    `how_to_say` is True for "كيف أحكي X بالإنجليزي": there "احكي" belongs to the question, so only
    an order to *explain* in a language still counts ("اشرحلي بالإنجليزي كيف أقولها بالألماني").
    """

    arabic = normalize(text)
    lang = (
        f"({_AR_ENGLISH}|{_AR_GERMAN}|{_AR_FRENCH}|{_AR_SPANISH}|"
        f"{'|'.join(_AR_OTHERS.values())}|{_AR_ARABIC})"
    )
    explain = re.search(rf"(?:^|\s){_EXPLAIN}{_ME}{_BY}{lang}\b", arabic)
    if explain:
        return _from_arabic(explain.group(1))._replace(explain=True)
    if not how_to_say:
        talk = re.search(rf"(?:^|\s){_TALK}{_ME}{_BY}{lang}\b", arabic)
        # "بدي أحكي ألماني شوي" is the learner wanting to practise (I want to speak German), not
        # an order to Uzywa; "بدي تحكي معي بالألماني" (you speak) still is one.
        wish = talk and talk.group(0).strip().startswith("احكي") and re.search(
            rf"{_WISH}\s+$", arabic[: talk.start() + 1]
        )
        if talk and not wish:
            return _from_arabic(talk.group(1))

    english = re.sub(r"\s+", " ", (text or "").casefold()).strip()
    explain_en = re.search(rf"{_EN_LEAD}explain\b[^.?!]{{0,30}}?\bin\s+{_EN_LANG}\b", english)
    if explain_en:
        code = _EN_NAMES[explain_en.group(1)]
        return LanguageCommand(code, _dialect(code), explain=True)
    if not how_to_say:
        talk_en = re.search(
            rf"{_EN_LEAD}(?:speak|talk|answer|reply|respond|continue)\b"
            rf"(?:\s+(?:to|with)\s+me)?\s+(?:in\s+)?{_EN_LANG}\b",
            english,
        )
        if talk_en:
            code = _EN_NAMES[talk_en.group(1)]
            return LanguageCommand(code, _dialect(code))
        german = re.search(
            rf"{_DE_LEAD}(?:sprich|sprechen|antworte|rede|erkläre)\w*\b[^.?!]{{0,25}}?"
            r"\b(?:auf\s+)?(deutsch|englisch|arabisch)\b",
            english,
        )
        if german:
            code = _DE_NAMES[german.group(1)]
            return LanguageCommand(code, _dialect(code))
    for pattern, names in ((_FR_ORDER, _FR_NAMES), (_ES_ORDER, _ES_NAMES)):
        order = pattern.search(english)
        if order:
            explains = bool(order.group("explain") or order.group("explain2"))
            if how_to_say and not explains:
                continue
            code = names[order.group("name")]
            return LanguageCommand(code, _dialect(code), explain=explains)
    for pattern, names in ((_JA_ORDER, _JA_NAMES), (_KO_ORDER, _KO_NAMES), (_HY_ORDER, _HY_NAMES)):
        order = pattern.search(english)
        if order and (order.group("explain") or not how_to_say):
            code = names[order.group("name")]
            return LanguageCommand(code, _dialect(code), explain=bool(order.group("explain")))
    return None


def _dialect(language: str) -> str:
    return {"ar": "ar-JO", "en": "en-GB"}.get(language, "standard")
