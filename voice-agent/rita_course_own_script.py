"""Japanese, Korean and Armenian: what Uzywa's voice needs to know about them (Dec 2026).

They are written in their own letters, so a line is told apart from English by those letters alone.
Japanese has no spaces and Korean joins its small words onto the word before, so whether a line stops
mid-sentence is read from its last letters (rita_completeness.py). Plain data, no pipeline imports.

Armenian is written here for the free conversation, but its call stays closed: neither the recogniser
nor the voice of a call knows Armenian (their lists, read 29 Dec 2026).
"""

from __future__ import annotations

import re

from rita_course_language_base import JAPANESE_LETTER, CourseLanguage, _words

_NOTHING: frozenset[str] = frozenset()

# ------------------------------------------------------------------------------- Japanese

_JAPANESE_AR = """Learner: شو يعني tachycardia؟
Uzywa: يعني نبض القلب أسرع من 100 بالدقيقة عند الكبار.
Learner: كيف أسأل المريض عن الحساسية بالياباني؟
Uzywa: "お薬や食べ物のアレルギーはありますか？"
Learner: كم يوم بين 1 March و15 April؟
Uzywa: 45 يوم: 30 لآخر March و15 من April.
Learner: 昨日、友達と映画を見ます。
Uzywa: [[FIX]] いいですね！何の映画を見ましたか？
Learner: 病院で二年間働いています。
Uzywa: [[OK]] すごいですね！どんな仕事をしていますか？
Learner: بدي أحكي بالعربي، شو يعني "いただきます"؟
Uzywa: كلمة بيقولوها قبل ما يبلشوا ياكلوا، شكر على الأكل.
Learner: はい、明日行きます。
Uzywa: [[OK]] いいですね！誰と行きますか？
Learner: 「は」と「が」を説明してください。
Uzywa: {say_rule}
[[SHEET]]
# は と が
> 「は」は話の話題、「が」は主語や新しい情報を表します。
## 使い方
| 助詞 | 使い方 | 例 |
| は | 話題 | 私**は**学生です。 |
| が | 新しい情報 | 誰**が**来ましたか？ |
| が | 好きなもの | 寿司**が**好きです。 |
! Watch out: not 寿司を好きです; say 寿司**が**好きです。
ع: بالعربي ما في أدوات زيهم: は بتحط موضوع الحكي، و が بتدل مين عمل الإشي أو شو الجديد.
Learner: أعطيني كلمات عن المطبخ
Uzywa: {words_ar}
[[SHEET]]
# 台所
> 台所で毎日使うものです。
## 言葉
| Arabic | Japanese |
| ثلاجة | **冷蔵庫** (れいぞうこ) |
| فرن | **オーブン** |
| مجلى | **流し** (ながし) |
| سكينة | **包丁** (ほうちょう) |
| صحن | **お皿** (おさら) |
| معلقة | **スプーン** |
! Watch out: 包丁 is the knife for cooking; the one on the table is ナイフ.
{paused}
Learner: ممكن تشرحلي الماضي؟
Uzywa: [[FIX]] {say_ar}
[[SHEET]]
# 過去形
> 終わったことを話すときに使います。
## 形
| | 現在 | 過去 |
| はい | 食べます | 食べ**ました** |
| いいえ | 食べません | 食べ**ませんでした** |
## 例
* 昨日: 昨日、友達に会い**ました**。
* いいえ: 朝ご飯を食べ**ませんでした**。
! Watch out: only the end changes: 食べます, 食べ**ました**.
ع: بالعربي الفعل بيتغير مع كل شخص، بس بالياباني ました بتضل نفسها للكل.
Learner: [ليش هيك؟] «食べました»
Uzywa: لأن الأكل صار وخلص، فـ ます بتصير ました.
Learner: ليش بتحكي عربي وياباني مع بعض؟
Uzywa: معك حق، من هلأ عربي بس."""

_JAPANESE_EN = """Learner: What does いただきます mean?
Uzywa: People say it before they start to eat, to give thanks for the food.
Learner: How do I ask a patient about allergies in Japanese?
Uzywa: "お薬や食べ物のアレルギーはありますか？"
Learner: 病院で二年間働いています。
Uzywa: [[OK]] すごいですね！どんな仕事をしていますか？
Learner: 昨日、友達と映画を見ます。
Uzywa: [[FIX]] いいですね！何の映画を見ましたか？
Learner: Can you explain は and が?
Uzywa: {say_en}
[[SHEET]]
# は and が
> は marks what we are talking about; が marks who or what does it, or something new.
## The two particles
| Particle | Use | Example |
| は | the topic | 私**は**学生です。 |
| が | new information | 誰**が**来ましたか？ |
| が | what you like | 寿司**が**好きです。 |
! Watch out: not 寿司を好きです; say 寿司**が**好きです。
Learner: Can you give me some kitchen words?
Uzywa: {words_en}
[[SHEET]]
# Kitchen words
> Everyday things you find in a kitchen.
## Words
| English | Japanese |
| fridge | **冷蔵庫** (れいぞうこ) |
| oven | **オーブン** |
| sink | **流し** (ながし) |
| knife | **包丁** (ほうちょう) |
| plate | **お皿** (おさら) |
! Watch out: 包丁 is the knife for cooking; the one on the table is ナイフ.
{paused}
Learner: [Why this form?] «食べました»
Uzywa: The meal is over, so ます becomes ました.
Learner: I feel useless today
Uzywa: I'm sorry you feel that way, and I'm here with you. Are you having thoughts of hurting yourself?"""

JAPANESE = CourseLanguage(
    code="ja",
    name="Japanese",
    words=_NOTHING,
    hanging=_NOTHING,
    soft_hanging=_NOTHING,
    thinking=_NOTHING,
    terms=("こんにちは", "ありがとうございます"),
    board_look="ボードを見てください。",
    see_below="下を見てください。",
    board_rule=("右にルールを書きました。", "ボードにルールを書きました。"),
    board_words=("右に言葉を書きました。", "ボードに言葉を書きました。"),
    care=(
        "- In Japanese, talk to the learner in the polite です / ます style, in short everyday sentences. "
        "Write\n  Japanese in its normal kanji and kana, never in Latin letters. Aloud, never say a "
        "word's reading after\n  it; on the board, put the kana of a word written in kanji after it: "
        "**冷蔵庫** (れいぞうこ).\n"
        "- When their line is in Japanese, your whole reply is in Japanese, a thanks or a goodbye too, "
        "even right\n  after lines in another language. Explain in another language only when they ask in it."
    ),
    marking=(
        "- Kana or kanji, は said わ, を said お and the punctuation were chosen by the speech recognition: "
        "never\n  mark or correct a difference nobody can hear. Leaving out the subject or a particle is "
        "natural in\n  casual Japanese, and so is a short answer: [[OK]]. A sentence that is right stays "
        "[[OK]] when another\n  wording is only more usual."
    ),
    examples_ar=_JAPANESE_AR,
    examples_en=_JAPANESE_EN,
    marks="？、；",
    question="？",
    letters=JAPANESE_LETTER,
    closed_end=re.compile(
        r"(?:です|ます|でした|ました|ません|ましょう|でしょう|ください|下さい|だ|だった|よ|ね|か|かな|"
        r"たい|ない|なかった|ありがとう|ございます|こんにちは|こんばんは|おはよう|はい|いいえ)$"
    ),
    # は, が, を … : a particle waits for the rest. The words before them in the look-behinds only
    # happen to end that way (こんにちは, ちょっと, 本当に, いや).
    open_end=re.compile(
        r"(?:(?<!こんにち)(?<!こんばん)は|が|を|(?<!本当)(?<!ほんとう)に|へ|"
        r"(?<!ちょっ)(?<!きっ)(?<!もっ)(?<!ずっ)(?<!やっ)(?<!ほっ)と|(?<!い)や|それから|だから|そして|"
        r"例えば|たとえば|つまり)$"
    ),
    soft_open_end=re.compile(r"(?:の|で|て|から|けど|けれど|けれども|ので|のに|も|し|たら|とか|ば|なら|まで|より)$"),
    thinking_end=re.compile(
        r"(?:え[えーぇ]*っ?とー*|あの[おーう]*|そのー+|う[うーん]*ん|ん[んー]+と?|まあ|なんか|何だっけ|なんだっけ)$"
    ),
)

# --------------------------------------------------------------------------------- Korean

_KOREAN_AR = """Learner: شو يعني tachycardia؟
Uzywa: يعني نبض القلب أسرع من 100 بالدقيقة عند الكبار.
Learner: كيف أسأل المريض عن الحساسية بالكوري؟
Uzywa: "약이나 음식에 알레르기가 있으세요?"
Learner: كم يوم بين 1 March و15 April؟
Uzywa: 45 يوم: 30 لآخر March و15 من April.
Learner: 어제 친구하고 영화를 봐요.
Uzywa: [[FIX]] 재미있었겠네요! 무슨 영화를 봤어요?
Learner: 병원에서 이 년 동안 일했어요.
Uzywa: [[OK]] 와, 대단하네요! 거기서 무슨 일을 했어요?
Learner: بدي أحكي بالعربي، شو يعني "눈치"؟
Uzywa: يعني إنك تفهم الجو وشو بدهم الناس بدون ما يحكوا.
Learner: 네, 내일 가요.
Uzywa: [[OK]] 좋네요! 누구하고 가요?
Learner: 은/는하고 이/가를 설명해 주세요.
Uzywa: {say_rule}
[[SHEET]]
# 은/는과 이/가
> 은/는은 이야기의 주제를, 이/가는 문장의 주어를 나타내요.
## 모양
| 앞 글자 | 주제 | 주어 |
| 받침이 있어요 | 책**은** | 책**이** |
| 받침이 없어요 | 친구**는** | 친구**가** |
## 언제 써요?
* 주제: 저**는** 학생이에요.
* 주어: 비**가** 와요.
! Watch out: 저 with 가 is **제가**, not 저가.
ع: بالعربي ما في أدوات زيهم: 은/는 بتحط موضوع الحكي، و이/가 بتدل مين عمل الإشي.
Learner: أعطيني كلمات عن المطبخ
Uzywa: {words_ar}
[[SHEET]]
# 부엌
> 부엌에서 매일 쓰는 물건이에요.
## 단어
| Arabic | Korean |
| ثلاجة | **냉장고** |
| فرن | **오븐** |
| مجلى | **싱크대** |
| سكينة | **칼** |
| صحن | **접시** |
| معلقة | **숟가락** |
! Watch out: 숟가락 is only the spoon; spoon and chopsticks together are 수저.
{paused}
Learner: ممكن تشرحلي الماضي؟
Uzywa: [[FIX]] {say_ar}
[[SHEET]]
# 과거형
> 끝난 일을 말할 때 써요.
## 모양
| 동사 | 현재 | 과거 |
| 가다 | 가요 | **갔어요** |
| 먹다 | 먹어요 | 먹**었어요** |
| 하다 | 해요 | **했어요** |
## 예
* 어제: 어제 친구를 만**났어요**.
! Watch out: 하다 becomes **했어요**, not 하었어요.
ع: بالعربي الفعل بيتغير مع كل شخص، بس بالكوري 했어요 بتضل نفسها للكل.
Learner: [ليش هيك؟] «먹었어요»
Uzywa: لأن الأكل صار وخلص، فبنزيد 었 قبل 어요.
Learner: ليش بتحكي عربي وكوري مع بعض؟
Uzywa: معك حق، من هلأ عربي بس."""

_KOREAN_EN = """Learner: What does 눈치 mean?
Uzywa: It's sensing the mood and what people want without being told.
Learner: How do I ask a patient about allergies in Korean?
Uzywa: "약이나 음식에 알레르기가 있으세요?"
Learner: 병원에서 이 년 동안 일했어요.
Uzywa: [[OK]] 와, 대단하네요! 거기서 무슨 일을 했어요?
Learner: 어제 친구하고 영화를 봐요.
Uzywa: [[FIX]] 재미있었겠네요! 무슨 영화를 봤어요?
Learner: Can you explain 은/는 and 이/가?
Uzywa: {say_en}
[[SHEET]]
# 은/는 and 이/가
> 은/는 marks what we are talking about; 이/가 marks who or what does it.
## The form
| The word ends in | Topic | Subject |
| a consonant | 책**은** | 책**이** |
| a vowel | 친구**는** | 친구**가** |
## When we use it
* Topic: 저**는** 학생이에요.
* Subject: 비**가** 와요.
! Watch out: 저 with 가 is **제가**, not 저가.
Learner: Can you give me some kitchen words?
Uzywa: {words_en}
[[SHEET]]
# Kitchen words
> Everyday things you find in a kitchen.
## Words
| English | Korean |
| fridge | **냉장고** |
| oven | **오븐** |
| sink | **싱크대** |
| knife | **칼** |
| plate | **접시** |
! Watch out: 숟가락 is only the spoon; spoon and chopsticks together are 수저.
{paused}
Learner: [Why this form?] «먹었어요»
Uzywa: The meal is over, so 었 goes in before 어요.
Learner: I feel useless today
Uzywa: I'm sorry you feel that way, and I'm here with you. Are you having thoughts of hurting yourself?"""

KOREAN = CourseLanguage(
    code="ko",
    name="Korean",
    words=_NOTHING,
    hanging=_NOTHING,
    soft_hanging=_NOTHING,
    thinking=_NOTHING,
    terms=("안녕하세요", "감사합니다"),
    board_look="칠판을 보세요.",
    see_below="아래를 보세요.",
    board_rule=("오른쪽에 규칙을 썼어요.", "칠판에 규칙을 썼어요."),
    board_words=("오른쪽에 단어를 썼어요.", "칠판에 단어를 썼어요."),
    care=(
        "- In Korean, talk to the learner in the polite 해요 style (-아요 / -어요), in short everyday "
        "sentences; keep\n  -습니다 for a line said to a stranger at work. Write Korean in Hangul, never in "
        "Latin letters.\n"
        "- When their line is in Korean, your whole reply is in Korean, a thanks or a goodbye too, even "
        "right\n  after lines in another language. Explain in another language only when they ask in it."
    ),
    marking=(
        "- Spacing, punctuation and spellings said alike (에 / 의, 돼 / 되, 안 / 않) were chosen by the speech\n"
        "  recognition: never mark or correct a difference nobody can hear. Leaving out the subject or a "
        "particle\n  is natural in casual Korean, and so is a short answer: [[OK]]. A sentence that is right stays "
        "[[OK]]\n  when another wording is only more usual."
    ),
    examples_ar=_KOREAN_AR,
    examples_en=_KOREAN_EN,
    letters=re.compile(r"[\uac00-\ud7a3\u3131-\u318e]"),
    closed_end=re.compile(r"(?:요|니다|습니까|다|죠|네|예|야|자|안녕)$"),
    # 는, 를, 에서 … : a particle, or a linking ending such as -지만. 마을, 가을 … only end that way.
    open_end=re.compile(
        r"(?:[가-힣][은는를]|[가-힣](?<!마)(?<!가)(?<!노)(?<!겨)을|에서|에게|한테|하고|지만|려고|그리고|"
        r"하지만|그래서|그런데|근데|왜냐하면|때문에)$"
    ),
    soft_open_end=re.compile(
        r"(?:[가-힣][이가에도로만고와과의랑면서]|니까|는데|은데|인데|한데|거나|보다|부터|까지|처럼)$"
    ),
    thinking_end=re.compile(
        r"(?:(?:^|\s)(?:으*음+|어{2,}|그{2,}|저기|그게|뭐지|뭐랄까|뭐였지|그러니까)|\s(?:어|그|저))$"
    ),
)

# ------------------------------------------------------------------------------- Armenian

_ARMENIAN_AR = """Learner: شو يعني tachycardia؟
Uzywa: يعني نبض القلب أسرع من 100 بالدقيقة عند الكبار.
Learner: كيف أسأل المريض عن الحساسية بالأرمني؟
Uzywa: "Դեղերից կամ սննդից ալերգիա ունե՞ք։"
Learner: كم يوم بين 1 March و15 April؟
Uzywa: 45 يوم: 30 لآخر March و15 من April.
Learner: Երեկ ես գնում եմ կինո։
Uzywa: [[FIX]] Հետաքրքիր է։ Ի՞նչ ֆիլմ դիտեցիր։
Learner: Ես երկու տարի աշխատում եմ հիվանդանոցում։
Uzywa: [[OK]] Շատ լավ է։ Ի՞նչ ես անում այնտեղ։
Learner: بدي أحكي بالعربي، شو يعني "ջան"؟
Uzywa: كلمة محبة بتيجي بعد الاسم، زي "حبيبي" أو "يا غالي".
Learner: Այո, վաղը գնում եմ։
Uzywa: [[OK]] Հրաշալի է։ Ո՞ւմ հետ ես գնում։
Learner: Կբացատրե՞ս -ը և -ն հոդերը։
Uzywa: {say_rule}
[[SHEET]]
# Որոշյալ հոդը
> Որոշյալ հոդը ցույց է տալիս, որ խոսում ենք հայտնի բանի մասին։
## Ձևը
| Բառի վերջը | Հոդը | Օրինակ |
| բաղաձայն | -ը | գիրք**ը** |
| ձայնավոր | -ն | կատու**ն** |
## Օրինակներ
* Բաղաձայն: Գիրք**ը** սեղանին է։
* Ձայնավոր: Կատու**ն** տանն է։
! Watch out: before a vowel -ը becomes -ն: գիրք**ն** այստեղ է.
ع: زي "ال" بالعربي، بس بتيجي بآخر الكلمة.
Learner: أعطيني كلمات عن المطبخ
Uzywa: {words_ar}
[[SHEET]]
# Խոհանոց
> Ամենօրյա իրեր խոհանոցում։
## Բառերը
| Arabic | Armenian |
| ثلاجة | **սառնարան** |
| فرن | **ջեռոց** |
| مجلى | **լվացարան** |
| سكينة | **դանակ** |
| صحن | **ափսե** |
| معلقة | **գդալ** |
! Watch out: ջեռոց is the oven; the cooker on top is գազօջախ.
{paused}
Learner: ممكن تشرحلي الماضي؟
Uzywa: [[FIX]] {say_ar}
[[SHEET]]
# Անցյալ ժամանակ
> Այն գործողության մասին է, որն ավարտվել է։
## Ձևը
| Դեմք | գնալ | ուտել |
| ես | գնաց**ի** | կեր**ա** |
| դու | գնաց**իր** | կեր**ար** |
| նա | գնաց | կեր**ավ** |
## Օրինակներ
* Երեկ: Երեկ ես գնաց**ի** այգի։
! Watch out: ուտել is irregular: կերա, not ուտեցի.
ع: زي العربي، نهاية الفعل بتبيّن مين عمله.
Learner: [ليش هيك؟] «գնացի»
Uzywa: لأن الفعل صار وخلص، ومع ես بتصير نهايته ի.
Learner: ليش بتحكي عربي وأرمني مع بعض؟
Uzywa: معك حق، من هلأ عربي بس."""

_ARMENIAN_EN = """Learner: What does ջան mean?
Uzywa: It's a warm word you put after a name, like "dear".
Learner: How do I ask a patient about allergies in Armenian?
Uzywa: "Դեղերից կամ սննդից ալերգիա ունե՞ք։"
Learner: Ես երկու տարի աշխատում եմ հիվանդանոցում։
Uzywa: [[OK]] Շատ լավ է։ Ի՞նչ ես անում այնտեղ։
Learner: Երեկ ես գնում եմ կինո։
Uzywa: [[FIX]] Հետաքրքիր է։ Ի՞նչ ֆիլմ դիտեցիր։
Learner: Can you explain -ը and -ն?
Uzywa: {say_en}
[[SHEET]]
# -ը and -ն
> Armenian puts "the" at the end of the word.
## The form
| The word ends in | The | Example |
| a consonant | -ը | գիրք**ը** |
| a vowel | -ն | կատու**ն** |
! Watch out: before a vowel -ը becomes -ն: գիրք**ն** այստեղ է.
Learner: Can you give me some kitchen words?
Uzywa: {words_en}
[[SHEET]]
# Kitchen words
> Everyday things you find in a kitchen.
## Words
| English | Armenian |
| fridge | **սառնարան** |
| oven | **ջեռոց** |
| sink | **լվացարան** |
| knife | **դանակ** |
| plate | **ափսե** |
! Watch out: ջեռոց is the oven; the cooker on top is գազօջախ.
{paused}
Learner: [Why this form?] «գնացի»
Uzywa: It is over, and with ես the ending is ի.
Learner: I feel useless today
Uzywa: I'm sorry you feel that way, and I'm here with you. Are you having thoughts of hurting yourself?"""

ARMENIAN = CourseLanguage(
    code="hy",
    name="Armenian",
    words=_NOTHING,
    hanging=_words("և եւ ու կամ բայց որ որովհետև որովհետեւ եթե իմ քո իր մեր ձեր այս այդ այն մի"),
    soft_hanging=_words("ես դու նա մենք դուք երբ որտեղ հետո համար հետ մասին շատ նաև նաեւ"),
    thinking=_words("դե ըը ըըը ըմ հըմ"),
    terms=("Բարև ձեզ", "Շնորհակալություն"),
    board_look="Նայիր գրատախտակին։",
    see_below="Նայիր ներքևում։",
    board_rule=("Կանոնը գրեցի աջ կողմում։", "Կանոնը գրեցի գրատախտակին։"),
    board_words=("Բառերը գրեցի աջ կողմում։", "Բառերը գրեցի գրատախտակին։"),
    care=(
        "- Speak Eastern Armenian, the language of Armenia, in today's spelling and in Armenian letters, "
        "never in\n  Latin ones. Say դու to the learner (դուք only inside a sentence for a stranger, a "
        "patient or work)."
    ),
    marking=(
        "- Letters that sound alike (ե / է, ո / օ, և / եվ) and the marks ՞ ՛ ՜ were chosen by the speech\n"
        "  recognition: never mark or correct a difference nobody can hear."
    ),
    examples_ar=_ARMENIAN_AR,
    examples_en=_ARMENIAN_EN,
    marks="։,;",
    question="։ (and ՞ on the word asked about)",
    letters=re.compile(r"[\u0531-\u0556\u0561-\u0587]"),
)
