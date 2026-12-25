-- Library: a French shelf of 30 graded story books (A1 to B2), for learners of French.
--
-- Every text was written for Uzywa: 18 original stories, and 12 retellings or shortened versions of
-- old tales and public-domain classics (Perrault, La Fontaine, Leprince de Beaumont, Galland,
-- Voltaire, Hugo, Dumas, Verne, Maupassant). The PDFs and covers are files of the site itself
-- (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book opens from
-- «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (all seven
-- are there since the German shelf). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $french$
declare
  v_cats  jsonb := $json$[
  {
    "key": "easy",
    "name_ar": "قصص سهلة",
    "name_en": "Easy Readers",
    "color": "green",
    "icon": "book"
  },
  {
    "key": "classics",
    "name_ar": "روايات كلاسيكية",
    "name_en": "Classic Novels",
    "color": "rose",
    "icon": "heart"
  },
  {
    "key": "mystery",
    "name_ar": "غموض وتحقيق",
    "name_en": "Mystery & Detective",
    "color": "teal",
    "icon": "search"
  },
  {
    "key": "gothic",
    "name_ar": "رعب وقوطي",
    "name_en": "Gothic & Horror",
    "color": "violet",
    "icon": "feather"
  },
  {
    "key": "adventure",
    "name_ar": "مغامرات وخيال علمي",
    "name_en": "Adventure & Sci-Fi",
    "color": "amber",
    "icon": "rocket"
  },
  {
    "key": "fantasy",
    "name_ar": "خيال وحكايات",
    "name_en": "Fantasy & Fairy Tales",
    "color": "sky",
    "icon": "globe"
  },
  {
    "key": "wisdom",
    "name_ar": "حكمة واستراتيجية",
    "name_en": "Wisdom & Strategy",
    "color": "indigo",
    "icon": "brain"
  }
]$json$::jsonb;
  v_books jsonb := $json$[
  {
    "slug": "fr-le-marche-du-samedi",
    "title": "Le marché du samedi",
    "alt_title": "سوق يوم السبت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "هوغو عمره عشر سنين، ولأول مرة بيروح عالسوق لحاله عشان يجيب لستّه أغراض الشوربة. معه كيس أزرق وعشرين يورو وورقة، بس الورقة بتضيع! كيف رح يعرف شو بدها الستّ؟ بيسأل البياعين، وبيغمّض عيونه، وبيستعمل أنفه. قصة دافية ومضحكة، فيها أسماء الخضار والأسعار والطلب بأدب، مثالية كأول كتاب فرنسي.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-le-marche-du-samedi.webp",
    "file_path": "/starter-books/fr-le-marche-du-samedi.pdf"
  },
  {
    "slug": "fr-un-chien-dans-le-bus",
    "title": "Un chien dans le bus",
    "alt_title": "كلب في الباص",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "مليكة بتسوق باص رقم ٤ بمدينة نانت. كل يوم الساعة ثمانية وعشر دقايق بيطلع عالباص كلب صغير بنّي، لحاله، وبيقعد عند الشباك وبينزل بموقف المستشفى. لمين هالكلب؟ وليش بيروح لهناك؟ مليكة بتقرر تلحقه بيوم عطلتها. قصة عن الوفا بتخلّيك تبتسم، فيها المواصلات والوقت وأسئلة وأجوبة كثير.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-un-chien-dans-le-bus.webp",
    "file_path": "/starter-books/fr-un-chien-dans-le-bus.pdf"
  },
  {
    "slug": "fr-la-valise-rouge",
    "title": "La valise rouge",
    "alt_title": "الشنطة الحمرا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "كريم جاي من عمّان على نيس عشان عرس أخته رنا، والعرس الليلة! بيفتح شنطته الحمرا، وبدل البدلة بيلاقي ثلاث طواقي وبلالين وأنف مهرّج أحمر. وبنفس الوقت، بمكان ثاني، مهرّجة اسمها جولييت بتفتح شنطة حمرا وبتلاقي بدلة سودا. سباق مع الوقت بيضحّك، فيه كلمات الأواعي والألوان والسفر والساعة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-la-valise-rouge.webp",
    "file_path": "/starter-books/fr-la-valise-rouge.pdf"
  },
  {
    "slug": "fr-le-canape-dans-l-escalier",
    "title": "Le canapé dans l'escalier",
    "alt_title": "الكنباية اللي علّقت بالدرج",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "سامي ساكن جديد بالطابق الخامس بعمارة بمدينة ليل، والمصعد خربان. هو وصاحبته كلارا طالعين بكنباية خضرا ثقيلة، وبين الطابق الثاني والثالث الكنباية بتعلق! لا طالعة ولا نازلة. وواحد ورا الثاني، الجيران اللي عمرهم ما حكوا مع بعض بيقعدوا عليها. قصة مرحة عن الجيرة، فيها الطوابق والبيت والأكل والتعارف.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-le-canape-dans-l-escalier.webp",
    "file_path": "/starter-books/fr-le-canape-dans-l-escalier.pdf"
  },
  {
    "slug": "fr-le-gateau-de-leo",
    "title": "Le gâteau de Léo",
    "alt_title": "كعكة ليو",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "اليوم عيد ميلاد الماما، وليو (تسع سنين) وأبوه بدهم يعملوا كعكة شوكولاتة بالسر. المشكلة إنه لا ليو ولا أبوه بيعرفوا يعملوا كعك، وفي علبة بيضا بالخزانة مش مكتوب عليها إشي... قصة مضحكة بالمطبخ، فيها المكونات والكميات وأفعال الطبخ، وبسّة مسكينة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-le-gateau-de-leo.webp",
    "file_path": "/starter-books/fr-le-gateau-de-leo.pdf"
  },
  {
    "slug": "fr-une-journee-a-paris",
    "title": "Une journée à Paris",
    "alt_title": "يوم في باريس",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "ياسمين وابن عمها ريّان معهم يوم واحد بس بباريس، وورقة عليها خمس إشيا لازم يعملوها: كرواسون، نوتردام، الموناليزا، الشانزليزيه، وبرج إيفل. بس باب المترو بيسكّر بينهم، وتلفون ياسمين طافي! كيف رح يلاقوا بعض بمدينة فيها ملايين؟ جولة بأشهر أماكن باريس، مع الاتجاهات والمترو والوقت.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-une-journee-a-paris.webp",
    "file_path": "/starter-books/fr-une-journee-a-paris.pdf"
  },
  {
    "slug": "fr-mamie-dans-les-buts",
    "title": "Mamie dans les buts",
    "alt_title": "ستّي حارسة المرمى",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "فريق «أسود الشارع الأخضر» بتولوز ناقصه حارس مرمى، والمباراة الكبيرة يوم السبت. عالكرسي بالحديقة في ستّ بشعر أبيض وكيس خبز، هي روزا، ستّ الكابتن نينا. الكابتن ما كانت بتعرف إنه ستّها بتمسك الطابة بهالشكل! قصة حماسية عن كرة القدم واللعب الجماعي، وإنه الواحد ما بينحكم عليه من شكله.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-mamie-dans-les-buts.webp",
    "file_path": "/starter-books/fr-mamie-dans-les-buts.pdf"
  },
  {
    "slug": "fr-un-bruit-dans-la-nuit",
    "title": "Un bruit dans la nuit",
    "alt_title": "صوت في الليل",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "عيلة بن علي أول مرة بتخيّم بالغابة. ولد من المخيّم بيحكي لإيناس وآدم إنه بالليل في وحش بيعمل صوت مرعب. وفعلاً، بنص الليل: «كررر... كررر... بفف!». آدم بيخبّي راسه، وإيناس اللي بدها تصير عالمة بتاخد المصباح وبتفتح الخيمة. قصة مشوّقة ومضحكة، فيها الطبيعة والحيوانات والعيلة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A1.",
    "cover_path": "/book-covers/fr-un-bruit-dans-la-nuit.webp",
    "file_path": "/starter-books/fr-un-bruit-dans-la-nuit.pdf"
  },
  {
    "slug": "fr-le-chat-botte-et-autres-contes",
    "title": "Le Chat botté et autres contes",
    "alt_title": "القط أبو جزمة وحكايات ثانية",
    "author": "d'après Charles Perrault",
    "year": 1697,
    "pages": 11,
    "level": "A2",
    "category": "fantasy",
    "description": "ثلاث من أشهر حكايات شارل بيرو بفرنسي سهل: ليلى والذئب (بنهايتها الفرنسية الأصلية!)، القط أبو جزمة اللي بشطارته بيعمل من صاحبه الفقير ماركيز، والجنّيات، حكاية الأختين اللي وحدة بيطلع من تمّها ورد وألماس، والثانية ضفادع. حكايات بتعرفها، فبتقدر تركز على اللغة وتتمرّن على الماضي.\n\nالنسخة: النص الأصلي ملك عام (1697)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-le-chat-botte-et-autres-contes.webp",
    "file_path": "/starter-books/fr-le-chat-botte-et-autres-contes.pdf"
  },
  {
    "slug": "fr-cendrillon-et-autres-contes",
    "title": "Cendrillon et autres contes",
    "alt_title": "سندريلا وحكايات ثانية",
    "author": "d'après Charles Perrault",
    "year": 1697,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "المجموعة الثانية من حكايات شارل بيرو بفرنسي سهل: سندريلا مع القرعة وحذاء الزجاج زي ما كتبها بيرو أول مرة، الأميرة النايمة اللي نامت مية سنة هي وكل القصر، وعقلة الإصبع الصغير اللي بحصى بيضا وعقل كبير أنقذ إخوته الستة من الغول. لغة الحكايات الكلاسيكية بجمل قصيرة وواضحة.\n\nالنسخة: النص الأصلي ملك عام (1697)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-cendrillon-et-autres-contes.webp",
    "file_path": "/starter-books/fr-cendrillon-et-autres-contes.pdf"
  },
  {
    "slug": "fr-fables-et-sagesses",
    "title": "Fables et sagesses",
    "alt_title": "حكايات وحِكم",
    "author": "d'après Jean de La Fontaine",
    "year": 1668,
    "pages": 11,
    "level": "A2",
    "category": "wisdom",
    "description": "سبع حكايات على لسان الحيوانات من لافونتين، اللي كل ولد فرنسي بيحفظها بالمدرسة: الغراب والثعلب، الزيز والنملة، الضفدعة والثور، الذئب والكلب، بيريت وجرّة الحليب، الفلاح وأولاده، والسنديانة والقصبة. كل حكاية قصيرة وبآخرها درس. وبآخر الكتاب ثمانية أمثال فرنسية بتنحكى كل يوم مع شرحها.\n\nالنسخة: النص الأصلي ملك عام (1668–1678)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-fables-et-sagesses.webp",
    "file_path": "/starter-books/fr-fables-et-sagesses.pdf"
  },
  {
    "slug": "fr-le-voleur-de-croissants",
    "title": "Le voleur de croissants",
    "alt_title": "لص الكرواسون",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "mystery",
    "description": "إيناس بتتعلّم صنعة الخبازة بمدينة كولمار، وكل يوم الساعة أربعة الصبح بيختفي دزّينة كرواسون من الطاولة. المشتبه فيهم: ساعي البريد اللي دايماً جوعان، والجارة اللي بتكره صوت الفرن، وغاستون، بسّ الحارة السمين. إيناس بتعمل فخ بالطحين وبتستنّى بالعتمة... تحقيق صغير ولذيذ، ونهايته أدفى من الفرن.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-le-voleur-de-croissants.webp",
    "file_path": "/starter-books/fr-le-voleur-de-croissants.pdf"
  },
  {
    "slug": "fr-cartes-postales-de-theo",
    "title": "Les cartes postales de Théo",
    "alt_title": "بطاقات تيو البريدية",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A2",
    "category": "easy",
    "description": "تيو نازل على البسكليت من دنكيرك بأقصى شمال فرنسا لحد نيس، على بسكليت جدّه الحمرا. وأخته مانون كسرت رجلها، فبيبعتلها بطاقة من كل مدينة: أميان، باريس، قصر شامبور، بركان بوي دو دوم، أفينيون. وعلى الطريق بيلتقي بأوديت، ستّ عمرها ٧١ سنة، بتعرف هالبسكليت من زمان... رحلة بفرنسا كلها، وقصة حب استنّت خمسين سنة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-cartes-postales-de-theo.webp",
    "file_path": "/starter-books/fr-cartes-postales-de-theo.pdf"
  },
  {
    "slug": "fr-le-piano-de-la-gare",
    "title": "Le piano de la gare",
    "alt_title": "بيانو المحطة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "easy",
    "description": "إلياس من الشام، وبيشتغل بالليل بتنظيف محطة القطار بمدينة رين. كل ليلة الساعة وحدة بيحط المكنسة عجنب وبيعزف عشر دقايق على بيانو المحطة، وما حدا بيعرف. لحد ما ليلة كاميل، طالبة كمنجة بتخاف تعزف قدام الناس، بتفوّت آخر قطار. قصة هادية عن الموسيقى والغربة والشجاعة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-le-piano-de-la-gare.webp",
    "file_path": "/starter-books/fr-le-piano-de-la-gare.pdf"
  },
  {
    "slug": "fr-zoe-et-le-nuage",
    "title": "Zoé et le nuage",
    "alt_title": "زوي والغيمة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "بقرية ما نزل فيها المطر من ثلاث سنين، زوي (تسع سنين) بتلاقي غيمة صغيرة قد الخروف عالقة بأنتين التلفزيون. بتخبّيها بغرفتها وبتطعميها بخار الشاي، والغيمة بتكبر! بس المختار وأهل القرية كل واحد بدّه المطر إله. حكاية خيالية حنونة عن الطبيعة، وعن إنه اللي بتحبه لازم أحياناً تتركه يروح.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-zoe-et-le-nuage.webp",
    "file_path": "/starter-books/fr-zoe-et-le-nuage.pdf"
  },
  {
    "slug": "fr-dernier-bus-pour-la-lune",
    "title": "Dernier bus pour la Lune",
    "alt_title": "آخر باص على القمر",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "سنة 2094، الناس بتروح عالقمر بصواريخ سريعة، وما حدا ضل يركب «مارغريت»، الباص الفضائي الأصفر القديم. بآخر رحلة إله في راكبين بس: ستّ عمرها ٨١ سنة بمعطف أحمر، وولد مخبّى بين الشنط. وفجأة بيوصل نداء استغاثة... خيال علمي دافي ومشوّق، عن الأشياء البطيئة اللي لسا إلها قيمة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-dernier-bus-pour-la-lune.webp",
    "file_path": "/starter-books/fr-dernier-bus-pour-la-lune.pdf"
  },
  {
    "slug": "fr-la-riviere-cachee",
    "title": "La rivière cachée",
    "alt_title": "النهر المخبّى",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "آية وماكسيم عمرهم ١٢ سنة، وبيسمعوا صوت مي تحت ساحة عمارتهم بباريس. هاد «البييفر»، نهر حقيقي المدينة غطّته من أكثر من مية سنة! وعلى خريطة قديمة في إشارة صغيرة وحرفين: É. R. ولما بيضيع كلب الحارسة، بيلاقوا باب صغير ودرج نازل بالعتمة. مغامرة تحت باريس وسرّ عمره أكثر من ١٥٠ سنة. (النهر حقيقي، والقصة خيالية.)\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي مبسّط بمستوى A2.",
    "cover_path": "/book-covers/fr-la-riviere-cachee.webp",
    "file_path": "/starter-books/fr-la-riviere-cachee.pdf"
  },
  {
    "slug": "fr-la-belle-et-la-bete",
    "title": "La Belle et la Bête",
    "alt_title": "الجميلة والوحش",
    "author": "d'après Leprince de Beaumont",
    "year": 1756,
    "pages": 12,
    "level": "B1",
    "category": "fantasy",
    "description": "قبل كل الأفلام كانت هاي الحكاية: تاجر خسر كل ثروته، ووردة وحدة انقطفت من حديقة قصر غريب، ووحش بيطلب حياة مقابلها. الجميلة بتروح مكان أبوها، وكل ليلة الساعة تسعة الوحش بيسألها نفس السؤال. النسخة الفرنسية الأصلية من سنة 1756، معادة بلغة أوضح، عن الفرق بين الشكل والقلب. وبآخر الكتاب صفحة بتشرح صيغة passé simple.\n\nالنسخة: النص الأصلي ملك عام (1756)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-la-belle-et-la-bete.webp",
    "file_path": "/starter-books/fr-la-belle-et-la-bete.pdf"
  },
  {
    "slug": "fr-barbe-bleue-et-autres-legendes",
    "title": "La Barbe bleue et autres légendes",
    "alt_title": "ذو اللحية الزرقا وأساطير ثانية",
    "author": "d'après Perrault et la tradition",
    "year": null,
    "pages": 11,
    "level": "B1",
    "category": "gothic",
    "description": "ثلاث حكايات مظلمة من فرنسا: ذو اللحية الزرقا اللي أعطى مرته كل المفاتيح ومنعها من باب واحد؛ «الأنكو»، خادم الموت ببريتاني، وعربايته اللي بتصرّ بالليل؛ والسيدة البيضا اللي بتستنّى عجنب الطريق بالليل. رعب كلاسيكي بلا مبالغة، بلغة مستوى B1، وبآخره صفحة بتشرح صيغة passé simple.\n\nالنسخة: حكاية بيرو (1697) والأساطير الشعبية ملك عام، وهاي إعادة سرد جديدة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-barbe-bleue-et-autres-legendes.webp",
    "file_path": "/starter-books/fr-barbe-bleue-et-autres-legendes.pdf"
  },
  {
    "slug": "fr-le-carnet-du-chef",
    "title": "Le carnet du chef",
    "alt_title": "دفتر الشيف",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "mystery",
    "description": "بمطعم مشهور على بحيرة أنسي، اختفى الدفتر اللي فيه وصفة الصلصة الخضرا السرية، بنفس اليوم اللي جاي فيه أهم ناقد طعام. الكابتن لوسي موريل عندها ثلاث مشتبه فيهم، وسؤال مش راضي يروح من بالها: ليش الشيف محتاج الدفتر، إذا هو اللي اخترع الوصفة؟ رواية بوليسية قصيرة بنكهة المطبخ الفرنسي.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي بمستوى B1.",
    "cover_path": "/book-covers/fr-le-carnet-du-chef.webp",
    "file_path": "/starter-books/fr-le-carnet-du-chef.pdf"
  },
  {
    "slug": "fr-les-mots-dans-les-livres",
    "title": "Les mots dans les livres",
    "alt_title": "الكلمات اللي بين الصفحات",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "easy",
    "description": "غابرييل ورثت من عمتها مكتبة كتب مستعملة بمدينة تور، وبدها تبيعها قبل الصيف. وهي بتفضّي الرفوف، بتوقع ورقة من صفحة ٦٠. وبعدها ورقة ثانية بكتاب ثاني. ناس ما بيعرفوا بعض، من سنين بيتركوا لبعض رسائل بين الصفحات... قصة عن الوحدة والكتب، وعن الشجاعة إنك تقلب الصفحة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي بمستوى B1.",
    "cover_path": "/book-covers/fr-les-mots-dans-les-livres.webp",
    "file_path": "/starter-books/fr-les-mots-dans-les-livres.pdf"
  },
  {
    "slug": "fr-la-chambre-numero-9",
    "title": "La chambre numéro 9",
    "alt_title": "الغرفة رقم 9",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "gothic",
    "description": "الثلج سكّر الطريق بجبال أوفيرن، والمصور أدريان ما لقى إلا «فندق الضباب»، وغرفة وحدة فاضية: رقم 9. بسجلّ الفندق في اسم موقّع قبله بنفس الغرفة، والحبر لسا طري. وبيقلب الصفحات: نفس الاسم ونفس الخط كل عشر سنين من 1976. قصة أشباح شتوية، هادية وحزينة وجميلة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي بمستوى B1.",
    "cover_path": "/book-covers/fr-la-chambre-numero-9.webp",
    "file_path": "/starter-books/fr-la-chambre-numero-9.pdf"
  },
  {
    "slug": "fr-cosette",
    "title": "Cosette (Les Misérables)",
    "alt_title": "كوزيت (من رواية البؤساء)",
    "author": "d'après Victor Hugo",
    "year": 1862,
    "pages": 13,
    "level": "B1",
    "category": "classics",
    "description": "ليلة عيد الميلاد سنة 1823، بنت صغيرة عمرها ثمن سنين طالعة لحالها بالعتمة عالغابة، بسطل أكبر منها، لأنه أصحاب الخان بعتوها تجيب مي. وفجأة السطل بيصير خفيف: إيد كبيرة حملته معها. لقاء كوزيت وجان فالجان، من أجمل صفحات رواية «البؤساء» لفيكتور هوغو، معاد سرده بلغة أسهل، مع صفحة بتشرح صيغة passé simple.\n\nالنسخة: النص الأصلي ملك عام (1862)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-cosette.webp",
    "file_path": "/starter-books/fr-cosette.pdf"
  },
  {
    "slug": "fr-ali-baba-et-les-quarante-voleurs",
    "title": "Ali Baba et les quarante voleurs",
    "alt_title": "علي بابا والأربعون حرامي",
    "author": "d'après Antoine Galland",
    "year": 1717,
    "pages": 13,
    "level": "B1",
    "category": "fantasy",
    "description": "«افتح يا سمسم!» الحكاية اللي بتعرفها من زمان، بس بالفرنسي: علي بابا الحطّاب، وأخوه قاسم الطمّاع اللي نسي الكلمة، ومرجانة الأذكى من الكل. هالقصة دخلت أدب العالم أول مرة بالفرنسي مع أنطوان غالان، مترجم «ألف ليلة وليلة»، اللي سمعها من الراوي الحلبي حنّا دياب. معادة بلغة مستوى B1 مع صفحة عن passé simple.\n\nالنسخة: النص الأصلي ملك عام (1717)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-ali-baba-et-les-quarante-voleurs.webp",
    "file_path": "/starter-books/fr-ali-baba-et-les-quarante-voleurs.pdf"
  },
  {
    "slug": "fr-le-tour-du-monde-en-80-jours",
    "title": "Le Tour du monde en quatre-vingts jours (version facile)",
    "alt_title": "حول العالم في ثمانين يوماً (نسخة سهلة)",
    "author": "d'après Jules Verne",
    "year": 1873,
    "pages": 12,
    "level": "B1",
    "category": "adventure",
    "description": "لندن، 1872. فيلياس فوغ، رجل دقيق زي الساعة، بيراهن بنص ثروته إنه يلف العالم بثمانين يوم، وبيطلع بنفس الليلة مع خادمه الفرنسي باسبارتو. قطارات وسفن وفيل وعاصفة وسيرك، ومفتش شرطة وراهم من بلد لبلد، ومفاجأة بآخر دقيقة. أشهر رواية لجول فيرن معادة السرد بلغة أسهل، مع صفحة بتشرح صيغة passé simple.\n\nالنسخة: النص الأصلي ملك عام (1873)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-le-tour-du-monde-en-80-jours.webp",
    "file_path": "/starter-books/fr-le-tour-du-monde-en-80-jours.pdf"
  },
  {
    "slug": "fr-la-parure-et-autres-nouvelles",
    "title": "La Parure et autres nouvelles",
    "alt_title": "العقد وقصص ثانية",
    "author": "d'après Guy de Maupassant",
    "year": 1884,
    "pages": 11,
    "level": "B2",
    "category": "classics",
    "description": "قصتين من أقوى ما كتب موباسان. «العقد»: ماتيلد بتستعير عقد ألماس لليلة وحدة وبتضيّعه، وبتدفع ثمنه عشر سنين من عمرها، وآخر جملة بالقصة ما بتنتسى. و«الخيط»: فلاح عجوز لقط خيط من الأرض، فاتهموه بسرقة محفظة وما حدا صدّقه. نص قريب من الأصل ومختصر، لمستوى B2، وبآخره صفحة صغيرة عن الكاتب.\n\nالنسخة: النص الأصلي ملك عام (1884)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-la-parure-et-autres-nouvelles.webp",
    "file_path": "/starter-books/fr-la-parure-et-autres-nouvelles.pdf"
  },
  {
    "slug": "fr-le-comte-de-monte-cristo",
    "title": "Le Comte de Monte-Cristo (version facile)",
    "alt_title": "الكونت دي مونت كريستو (نسخة سهلة)",
    "author": "d'après Alexandre Dumas",
    "year": 1844,
    "pages": 12,
    "level": "B2",
    "category": "classics",
    "description": "إدمون دانتس عمره ١٩ سنة، رح يصير قبطان ويتجوز البنت اللي بيحبها. بيوم خطوبته بيعتقلوه برسالة كاذبة، وبيرموه بسجن وسط البحر أربعتاشر سنة. وهناك بيتعلّم كل إشي من سجين عجوز، وبيعرف مكان كنز. وبعدها بيرجع لباريس باسم ثاني... أعظم رواية انتقام بالأدب الفرنسي بستّ فصول، لمستوى B2.\n\nالنسخة: النص الأصلي ملك عام (1844)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-le-comte-de-monte-cristo.webp",
    "file_path": "/starter-books/fr-le-comte-de-monte-cristo.pdf"
  },
  {
    "slug": "fr-le-horla-et-autres-recits",
    "title": "Le Horla et autres récits",
    "alt_title": "الهورلا وقصص ثانية",
    "author": "d'après Guy de Maupassant",
    "year": 1887,
    "pages": 10,
    "level": "B2",
    "category": "gothic",
    "description": "دفتر يوميات رجل عاقل بيبلش يلاحظ إشي غريب: المي بتخلص بالليل من الإبريق المسكّر، ووردة بتنقطف لحالها قدام عيونه، وصورته بتختفي من المراية. هو انجنّ، ولا في كائن ما بينشاف ساكن معه؟ ومعها «اليد»، تحقيق لقاضي بكورسيكا بجريمة ما إلها تفسير. رعب نفسي كلاسيكي من موباسان، مختصر لمستوى B2.\n\nالنسخة: النص الأصلي ملك عام (1887)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-le-horla-et-autres-recits.webp",
    "file_path": "/starter-books/fr-le-horla-et-autres-recits.pdf"
  },
  {
    "slug": "fr-candide",
    "title": "Candide (version facile)",
    "alt_title": "كانديد (نسخة سهلة)",
    "author": "d'après Voltaire",
    "year": 1759,
    "pages": 15,
    "level": "B2",
    "category": "wisdom",
    "description": "كانديد شب طيب، معلّمه علّمه إنه «كل إشي ماشي بأحسن شكل بأحسن عالم ممكن». وبعدين بيطلع عالعالم: حرب، وزلزال لشبونة، ومحاكم، وبلاد الذهب إلدورادو، ورجل مستعبَد بيحكيله شو ثمن السكّر بأوروبا. حكاية فلسفية سريعة وساخرة لفولتير، وآخر جملة فيها صارت مثل: «لازم نزرع حديقتنا». مختصرة لمستوى B2 مع شرح قصير.\n\nالنسخة: النص الأصلي ملك عام (1759)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/fr-candide.webp",
    "file_path": "/starter-books/fr-candide.pdf"
  },
  {
    "slug": "fr-l-homme-qui-vendait-du-temps",
    "title": "L'homme qui vendait du temps",
    "alt_title": "الرجل الذي كان يبيع الوقت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B2",
    "category": "fantasy",
    "description": "كلير مهندسة معمارية ما عندها دقيقة فاضية. بليلة مطر بتدخل على محل غريب بمدينة بيزانسون، صاحبه بيبيع الوقت بقناني صغيرة: ساعة، يوم، أسبوع. والثمن؟ ذكرى صغيرة، وهو اللي بيختارها. صفقة ممتازة، لحد ما أبوها بيشغّل قدامها علبة موسيقى قديمة، وهي ما بتتذكرها. حكاية خيالية عن الشغل والعيلة واللي ما بينشرى.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بفرنسي بمستوى B2.",
    "cover_path": "/book-covers/fr-l-homme-qui-vendait-du-temps.webp",
    "file_path": "/starter-books/fr-l-homme-qui-vendait-du-temps.pdf"
  }
]$json$::jsonb;
  c       jsonb;
  b       jsonb;
  v_ids   jsonb := '{}'::jsonb;
  v_id    uuid;
  v_sort  integer;
  v_key   text;
  v_added integer := 0;
  v_kept  integer := 0;
begin
  if to_regprocedure('public.book_key(text)') is null
     or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'books' and column_name = 'import_key'
     ) then
    raise exception 'french_library_needs_library_updates'
      using hint = 'Apply the library database updates (status, import key) first.';
  end if;

  for c in select * from jsonb_array_elements(v_cats) loop
    select id into v_id from public.book_categories
      where public.book_key(name_en) = public.book_key(c->>'name_en')
         or public.book_key(name_ar) = public.book_key(c->>'name_ar')
      order by created_at
      limit 1;
    if v_id is null then
      select coalesce(max(sort), -1) + 1 into v_sort from public.book_categories;
      insert into public.book_categories (name_ar, name_en, color, icon, sort)
      values (c->>'name_ar', c->>'name_en', c->>'color', c->>'icon', v_sort)
      returning id into v_id;
    end if;
    v_ids := v_ids || jsonb_build_object(c->>'key', v_id);
  end loop;

  for b in select * from jsonb_array_elements(v_books) loop
    v_key := public.book_key(b->>'title') || '|' || public.book_key(b->>'author');
    if exists (
      select 1 from public.books x
      where x.import_key = v_key
         or (public.book_key(x.title) = public.book_key(b->>'title')
             and public.book_key(x.author) = public.book_key(b->>'author'))
    ) then
      v_kept := v_kept + 1;
      continue;
    end if;
    select coalesce(max(sort), -1) + 1 into v_sort from public.books
      where category_id = (v_ids->>(b->>'category'))::uuid;
    insert into public.books (
      title, alt_title, author, description, category_id, level, language, pages, year,
      cover_path, file_path, status, rights_checked, import_key, sort
    ) values (
      b->>'title',
      b->>'alt_title',
      b->>'author',
      b->>'description',
      (v_ids->>(b->>'category'))::uuid,
      b->>'level',
      'fr',
      (b->>'pages')::integer,
      (b->>'year')::integer,
      b->>'cover_path',
      b->>'file_path',
      'published',
      true,
      v_key,
      v_sort
    );
    v_added := v_added + 1;
  end loop;

  raise notice 'french library: % books added, % already there', v_added, v_kept;
end
$french$;
