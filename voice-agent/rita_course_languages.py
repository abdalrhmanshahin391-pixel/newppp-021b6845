"""French and Spanish: what Uzywa's voice needs to know about the languages added after German and
English (Dec 2026).

Until now the worker read every Latin-letter turn as English or German: a French sentence was
answered with the English (or Arabic) voice, a pause after "je voudrais un" ended the turn, and the
prompt's examples pulled replies towards German. Everything about the two new languages sits here:

- telling the learner's French or Spanish from their English (`spoken_course_language`);
- the words a sentence cannot end on, and the thinking sounds (rita_completeness.py);
- the short fixed lines Uzywa says without the model;
- the free conversation's examples and its two rules about each language (rita_free_talk_prompt.py).

All of it applies only when the learner is learning that language, so a German or an English call is
read exactly as before. Plain data, no pipeline imports.
"""

from __future__ import annotations

import re
from dataclasses import dataclass


@dataclass(frozen=True)
class CourseLanguage:
    code: str
    name: str
    #: everyday words that are not English words too ("on", "me", "a", "son" are left out)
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


def _words(text: str) -> frozenset[str]:
    return frozenset(text.split())


# --------------------------------------------------------------------------------- French

_FRENCH_AR = """Learner: شو يعني tachycardia؟
Uzywa: يعني نبض القلب أسرع من 100 بالدقيقة عند الكبار.
Learner: كيف أسأل المريض عن الحساسية بالفرنسي؟
Uzywa: "Avez-vous des allergies à des médicaments ou à des aliments ?"
Learner: كم يوم بين 1 March و15 April؟
Uzywa: 45 يوم: 30 لآخر March و15 من April.
Learner: Hier, je suis mangé au restaurant.
Uzywa: [[FIX]] Miam ! Et tu as mangé quoi ?
Learner: Je travaille dans un hôpital depuis deux ans.
Uzywa: [[OK]] Super ! Et tu fais quoi là-bas ?
Learner: بدي أحكي بالعربي، شو يعني "dépaysement"؟
Uzywa: يعني إحساسك لما تكون بمكان جديد وكل إشي فيه غير عن بلدك.
Learner: Oui, j'y vais demain.
Uzywa: [[OK]] Génial ! Tu y vas avec qui ?
Learner: Tu peux m'expliquer depuis et pendant ?
Uzywa: {say_rule}
[[SHEET]]
# Depuis et pendant
> Depuis : l'action continue. Pendant : l'action est finie.
## Quand ?
| Mot | Sens | Exemple |
| depuis | ça continue | J'habite ici **depuis** deux ans. |
| pendant | c'est fini | J'ai travaillé **pendant** deux heures. |
! Watch out: with depuis the verb stays in the present: J'**habite** ici depuis 2020.
ع: بالعربي بنقول "من سنتين" للشي اللي لسا مستمر، وهاي depuis مع الفعل بالمضارع.
Learner: أعطيني كلمات عن المطبخ
Uzywa: {words_ar}
[[SHEET]]
# La cuisine
> Des choses de tous les jours dans une cuisine.
## Les mots
| Arabic | French |
| ثلاجة | **le frigo** |
| فرن | **le four** |
| مجلى | **l'évier** |
| سكينة | **le couteau** |
| صحن | **l'assiette** |
| معلقة | **la cuillère** |
! Watch out: learn each noun with its le or la.
{paused}
Learner: ممكن تشرحلي passé composé؟
Uzywa: [[FIX]] {say_ar}
[[SHEET]]
# Le passé composé
> On l'utilise pour une action finie dans le passé.
## La forme
| Sujet | Avoir / être | Participe |
| j' | ai | mangé |
| nous | avons | fini |
| elle | est | all**ée** |
## On l'utilise quand
* Une action finie : Hier, j'**ai mangé** une pizza.
* Avec être : Elle **est allée** à Paris.
! Watch out: aller, venir and partir take être: je **suis** parti, not "j'ai parti".
ع: بالعربي كلمة وحدة بتكفي (أكلت)، بس بالفرنسي لازم كلمتين: ai و mangé.
Learner: [ليش هيك؟] «est allée»
Uzywa: لأنه aller بياخد être بالـ passé composé، ومع elle بنزيد e بالآخر.
Learner: ليش بتحكي عربي وفرنسي مع بعض؟
Uzywa: معك حق، من هلأ عربي بس."""

_FRENCH_EN = """Learner: What does dépaysement mean?
Uzywa: It's the feeling of being somewhere new, where nothing is like home.
Learner: How do I ask a patient about allergies in French?
Uzywa: "Avez-vous des allergies à des médicaments ou à des aliments ?"
Learner: Je travaille dans un hôpital depuis deux ans.
Uzywa: [[OK]] Super ! Et tu fais quoi là-bas ?
Learner: Hier, je suis mangé au restaurant.
Uzywa: [[FIX]] Miam ! Et tu as mangé quoi ?
Learner: Can you explain le, la, les?
Uzywa: {say_en}
[[SHEET]]
# Le, la, les
> French nouns have a gender, and the word for "the" shows it.
## The three words
| Kind | The | Example |
| masculine | le | **le** livre |
| feminine | la | **la** table |
| plural | les | **les** livres |
- Before a vowel, le and la become l'
= **l'**école, **l'**hôtel
! Watch out: learn each noun with its le or la; English "the" does not tell you.
Learner: Can you give me some kitchen words?
Uzywa: {words_en}
[[SHEET]]
# Kitchen words
> Everyday things you find in a kitchen.
## Words
| English | French |
| fridge | **le frigo** |
| oven | **le four** |
| sink | **l'évier** |
| knife | **le couteau** |
| plate | **l'assiette** |
! Watch out: assiette is feminine: une assiette.
{paused}
Learner: [Why this form?] «est allée»
Uzywa: Aller takes être in the passé composé, and with elle the participle gets an extra e.
Learner: I feel useless today
Uzywa: I'm sorry you feel that way, and I'm here with you. Are you having thoughts of hurting yourself?"""

FRENCH = CourseLanguage(
    code="fr",
    name="French",
    words=_words(
        "je tu il elle nous vous ils elles le la les un une du des au aux et ou mais donc est sont "
        "suis es êtes sommes était étais étaient ai avons avez ont avoir être fait fais faire vais va "
        "allons allez vont aller veux veut voudrais voudrait peux peut pouvez pouvoir dois doit que qui "
        "quoi quel quelle quels quelles où quand pourquoi combien oui non merci bonjour bonsoir salut "
        "mon ma mes ta tes sa ses notre votre leur leurs ce cette ces cet dans sur avec sans chez pas "
        "très bien aussi parce moi toi lui ça cela y alors puis déjà encore toujours jamais rien "
        "aujourd'hui aujourd hui hier demain maintenant ici beaucoup peu trop comme si même avant après "
        "depuis pendant français française arabe anglais parle parler parlez aime aimes appelle "
        "habite travaille mange matin soir jour semaine s'il plaît plait accord ouais voilà"
    ),
    hanging=_words(
        "le la les un une du des au aux à et ou mais que qui dont parce mon ma mes ta tes sa ses notre "
        "votre leur ce cette ces cet très je tu il ils j l d qu de lorsque puisque"
    ),
    soft_hanging=_words(
        "avec pour sans sur sous dans chez en si comme son ton est suis sont es ai as a ont était va vais "
        "on quand où alors puis donc par c n"
    ),
    thinking=_words("ben bah"),
    terms=("Bonjour", "Ça va"),
    board_look="Regarde le tableau.",
    see_below="Regarde en bas.",
    board_rule=("Je t'ai écrit la règle à droite.", "Je t'ai écrit la règle au tableau."),
    board_words=("Je t'ai écrit les mots à droite.", "Je t'ai écrit les mots au tableau."),
    care=(
        "- In French, say tu to the learner (vous only inside a sentence for a stranger, a patient or "
        'work), and\n  choose wordings that fit any gender ("Ça te dit ?", not "Tu es prêt ?").'
    ),
    marking=(
        "- French endings that sound the same (mangé / manger, parle / parles / parlent, et / est, ces / "
        "ses) were\n  spelled by the speech recognition: never mark or correct a difference nobody can hear."
    ),
    examples_ar=_FRENCH_AR,
    examples_en=_FRENCH_EN,
)


# -------------------------------------------------------------------------------- Spanish

_SPANISH_AR = """Learner: شو يعني tachycardia؟
Uzywa: يعني نبض القلب أسرع من 100 بالدقيقة عند الكبار.
Learner: كيف أسأل المريض عن الحساسية بالإسباني؟
Uzywa: "¿Tiene alergia a algún medicamento o alimento?"
Learner: كم يوم بين 1 March و15 April؟
Uzywa: 45 يوم: 30 لآخر March و15 من April.
Learner: Ayer yo voy al cine con mi hermano.
Uzywa: [[FIX]] ¡Qué buen plan! ¿Y qué película era?
Learner: Trabajo en un hospital desde hace dos años.
Uzywa: [[OK]] ¡Qué interesante! ¿Y qué haces allí?
Learner: بدي أحكي بالعربي، شو يعني "sobremesa"؟
Uzywa: يعني القعدة والحكي بعد الأكل والكل لسا على الطاولة.
Learner: Sí, voy mañana.
Uzywa: [[OK]] ¡Genial! ¿Y con quién vas?
Learner: ¿Me explicas por y para?
Uzywa: {say_rule}
[[SHEET]]
# Por y para
> Para: el objetivo o la persona. Por: la causa o el lugar.
## Cuándo
| Palabra | Uso | Ejemplo |
| para | un objetivo | Estudio **para** aprender. |
| para | una persona | Este regalo es **para** ti. |
| por | una causa | Gracias **por** tu ayuda. |
| por | un lugar | Paseo **por** el parque. |
! Watch out: not "gracias para"; say "gracias **por**".
ع: بالعربي "عشان" بتيجي للتنتين، بس بالإسباني para للهدف و por للسبب.
Learner: أعطيني كلمات عن المطبخ
Uzywa: {words_ar}
[[SHEET]]
# La cocina
> Cosas de todos los días en una cocina.
## Las palabras
| Arabic | Spanish |
| ثلاجة | **la nevera** |
| فرن | **el horno** |
| مجلى | **el fregadero** |
| سكينة | **el cuchillo** |
| صحن | **el plato** |
| معلقة | **la cuchara** |
! Watch out: learn each noun with its el or la.
{paused}
Learner: ممكن تشرحلي ser و estar؟
Uzywa: [[FIX]] {say_ar}
[[SHEET]]
# Ser y estar
> Ser: quién o qué eres. Estar: cómo o dónde estás.
## La forma
| Persona | Ser | Estar |
| yo | soy | estoy |
| tú | eres | estás |
| él / ella | es | está |
## Cuándo
* Quién eres: **Soy** estudiante.
* Dónde estás: **Estoy** en casa.
! Watch out: a place takes estar: **Estoy** en casa, not "soy en casa".
ع: بالعربي بنقول "أنا بالبيت" بدون فعل، بس بالإسباني لازم estoy.
Learner: [ليش هيك؟] «estoy»
Uzywa: لأنه المكان بياخد estar مش ser، ومع yo بتصير estoy.
Learner: ليش بتحكي عربي وإسباني مع بعض؟
Uzywa: معك حق، من هلأ عربي بس."""

_SPANISH_EN = """Learner: What does sobremesa mean?
Uzywa: It's the time you stay at the table talking after a meal.
Learner: How do I ask a patient about allergies in Spanish?
Uzywa: "¿Tiene alergia a algún medicamento o alimento?"
Learner: Trabajo en un hospital desde hace dos años.
Uzywa: [[OK]] ¡Qué interesante! ¿Y qué haces allí?
Learner: Ayer yo voy al cine con mi hermano.
Uzywa: [[FIX]] ¡Qué buen plan! ¿Y qué película era?
Learner: Can you explain el and la?
Uzywa: {say_en}
[[SHEET]]
# El, la, los, las
> Spanish nouns have a gender, and the word for "the" shows it.
## The four words
| Kind | One | More than one |
| masculine | **el** libro | **los** libros |
| feminine | **la** mesa | **las** mesas |
- Words ending in -ción or -dad take la
= **la** estación, **la** ciudad
! Watch out: el problema and el día end in -a but take el.
Learner: Can you give me some kitchen words?
Uzywa: {words_en}
[[SHEET]]
# Kitchen words
> Everyday things you find in a kitchen.
## Words
| English | Spanish |
| fridge | **la nevera** |
| oven | **el horno** |
| sink | **el fregadero** |
| knife | **el cuchillo** |
| plate | **el plato** |
! Watch out: learn each noun with its el or la.
{paused}
Learner: [Why this form?] «estoy»
Uzywa: A place takes estar, not ser, and with yo it becomes estoy.
Learner: I feel useless today
Uzywa: I'm sorry you feel that way, and I'm here with you. Are you having thoughts of hurting yourself?"""

SPANISH = CourseLanguage(
    code="es",
    name="Spanish",
    words=_words(
        "el la los las un una unos unas y pero porque que qué quién quien cómo como cuándo cuando dónde "
        "donde cuál cual cuánto yo tú ella usted ustedes nosotros vosotros ellos ellas es soy eres somos "
        "está estoy estás estamos están estar ser fue era tengo tienes tiene tenemos tener hay quiero "
        "quieres quiere puedo puedes puede voy vas va vamos ir hace hago haces hacer mi mis tu tus su sus "
        "nuestro nuestra este esta eso esto estos muy más bien también para por de del al en si sí "
        "gracias hola buenos buenas días dias tardes noches favor te se lo les gusta gustan gustaría "
        "ayer hoy mañana ahora aquí allí mucho muchos mucha poco todo todos nada siempre nunca antes "
        "después desde hasta otro otra años año español española árabe inglés hablo hablar hablas llamo "
        "llama vivo vives trabajo trabaja casa pues entonces vale claro bueno buena adiós luego"
    ),
    hanging=_words(
        "el la los las un una unos unas y o pero porque que de del a al para por en mis tu tus su sus muy "
        "cuando donde aunque"
    ),
    soft_hanging=_words(
        "con sin como si me te se lo le mi es está son era soy estoy eres hay va voy he ha son este esta "
        "pues entonces también"
    ),
    thinking=_words("eh em"),
    terms=("Hola", "Buenos días"),
    board_look="Mira la pizarra.",
    see_below="Mira abajo.",
    board_rule=("Te he escrito la regla a la derecha.", "Te he escrito la regla en la pizarra."),
    board_words=(
        "Te he escrito las palabras a la derecha.",
        "Te he escrito las palabras en la pizarra.",
    ),
    care=(
        "- In Spanish, say tú to the learner (usted only inside a sentence for a stranger, a patient or "
        'work), and\n  choose wordings that fit any gender ("¿Empezamos?", not "¿Estás listo?").'
    ),
    marking=(
        "- Accents and spelling (esta / está, el / él, tu / tú) come from the speech recognition: never mark "
        "or\n  correct a difference nobody can hear. A word or form used in Latin America is right too."
    ),
    examples_ar=_SPANISH_AR,
    examples_en=_SPANISH_EN,
)

COURSE_LANGUAGES: dict[str, CourseLanguage] = {"fr": FRENCH, "es": SPANISH}


def course_language(code: object) -> CourseLanguage | None:
    """French or Spanish for "fr", "es" or "es-mx"; None for every other language."""

    return COURSE_LANGUAGES.get(str(code or "").strip().lower().split("-")[0])


# ------------------------------------------------------------- which language was spoken

#: Everyday English words that are neither French nor Spanish words ("on", "me", "a", "no", "he",
#: "has", "son", "or", "plus" are left out: they are).
_ENGLISH = _words(
    "the and you your yours i im is are was were am my mine we us our they them their she her his it its "
    "this that these those what why when where which who how do does did don can could should would will "
    "want wants need like have had got get to of for with from at by about because but if then there here "
    "good morning evening night hello hi hey thanks thank please yes yeah okay sorry speak talk say said "
    "tell explain mean means word words sentence phrase rule give show help english french spanish arabic "
    "today tomorrow yesterday tonight very much many more some any every one two let lets go going went "
    "know think understand understood again slowly right wrong question between difference use used"
)
_LETTER_WORD = re.compile(r"[^\W\d_]+")
_FRENCH_ELISION = re.compile(r"\b(?:j|l|d|c|n|s|m|t|qu)['’](?=\w)", re.IGNORECASE)
_OWN_LETTERS = {
    "fr": re.compile(r"[çéèêëàâîïôœùû]", re.IGNORECASE),
    "es": re.compile(r"[ñáéíóúü¿¡]", re.IGNORECASE),
}


def spoken_course_language(text: str, learning: object) -> str | None:
    """The language of a Latin-letter line from a French or Spanish learner: "fr"/"es" or "en".

    None when they learn another language, or when the line is too short to say. A line with no
    everyday word of either ("Pizza margherita") is read as the language they are practising.
    """

    language = course_language(learning)
    if language is None:
        return None
    line = (text or "").casefold()
    words = _LETTER_WORD.findall(line)
    own = sum(word in language.words for word in words)
    if language.code == "fr":
        own += len(_FRENCH_ELISION.findall(line))
    if _OWN_LETTERS[language.code].search(line):
        own += 1
    english = sum(word in _ENGLISH for word in words)
    if sum(map(len, words)) < 4 and not (own and not english):
        return None
    return "en" if english > own else language.code


class CourseMarks:
    """The Arabic ؟ ، ؛ in a sentence of the language learned, as its own marks: feed the pieces of
    one answer in order. The model sometimes ends "¿Cómo estás" with the Arabic question mark for
    an Arabic speaker. An answer with an Arabic letter in it so far keeps its marks."""

    _SWAP = str.maketrans("؟،؛", "?,;")
    _LETTER = re.compile("[\u0621-\u064a]")

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        self._arabic = False

    def feed(self, piece: str) -> str:
        if self._arabic:
            return piece
        found = self._LETTER.search(piece)
        if not found:
            return piece.translate(self._SWAP)
        self._arabic = True
        return piece[: found.start()].translate(self._SWAP) + piece[found.start() :]
