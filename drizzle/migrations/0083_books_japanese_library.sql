-- Library: a Japanese shelf of 30 graded story books (A1 to B2), for learners of Japanese.
--
-- Every text was prepared for Uzywa: 18 original stories, and 12 retellings or shortened versions of
-- old tales and public-domain classics (folk tales, The Tale of the Bamboo Cutter, rakugo, Natsume
-- Soseki, Mori Ogai, Akutagawa, Arishima, Miyazawa Kenji, Lafcadio Hearn). The PDFs and covers are
-- files of the site itself (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so
-- a book opens from «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (all seven
-- are there since the German shelf). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $japanese$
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
    "slug": "ja-konbini-no-neko",
    "title": "コンビニの猫",
    "alt_title": "قطة الدكان",
    "author": "Uzywa",
    "year": 2026,
    "pages": 14,
    "level": "A1",
    "category": "easy",
    "description": "بدكان صغير بالزاوية، الساعة ستة الصبح، الباب بيفتح لحاله ومحدا بيدخل. وبعدين بتنقص أونيغيري السلمون! الزبون السرّي قطة بيضا اسمها يوكي، وبتيجي كل يوم بنفس الدقيقة. ويوم الثلج ما بتيجي. قصة دافية فيها الساعة والأرقام وكلمات الدكان، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-konbini-no-neko.webp",
    "file_path": "/starter-books/ja-konbini-no-neko.pdf"
  },
  {
    "slug": "ja-aoi-kasa",
    "title": "青いかさ",
    "alt_title": "الشمسية الزرقا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "A1",
    "category": "easy",
    "description": "لينا طالبة من البرازيل، وبيوم مطر حدا أخد شمسيتها الزرقا بالغلط وترك وحدة قديمة. بتفتحها، بتلاقي جواتها سما مرسومة: غيمة وعصافير، وورقة عليها حرف واحد: T. مين صاحبها؟ قصة هادية عن المطر والرسم والصداقة، فيها كلمات الطقس والأيام والألوان، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-aoi-kasa.webp",
    "file_path": "/starter-books/ja-aoi-kasa.pdf"
  },
  {
    "slug": "ja-ramen-o-kudasai",
    "title": "ラーメンをください",
    "alt_title": "رامن لو سمحت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 13,
    "level": "A1",
    "category": "easy",
    "description": "عمر طالب أردني، واصل طوكيو اليوم، وجوعان كتير. بيلحق ريحة طيبة لحد مطعم رامن صغير، بس بالباب في ماكينة كبيرة كلها أزرار وكانجي، والناس وراه بتستنى. ستّ كبيرة لطيفة بتساعده يلاقي رامن بدون لحم خنزير. قصة بتعلمك كيف تطلب أكل باليابان، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-ramen-o-kudasai.webp",
    "file_path": "/starter-books/ja-ramen-o-kudasai.pdf"
  },
  {
    "slug": "ja-obaachan-no-sumaho",
    "title": "おばあちゃんのスマホ",
    "alt_title": "موبايل تيتا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A1",
    "category": "easy",
    "description": "هانا بتجيب موبايل هدية لتيتا الساكنة بقرية بين الجبال. أول صورة بتطلع إصبع كبير، وأول رسالة حرف واحد. بس شوي شوي صور الفجل والكلاب بتصير مشهورة على الإنترنت، وبيوم ما بتوصل رسالة الصبح! قصة مضحكة وحنونة فيها كلمات العيلة والأيام والمحادثات اليومية، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-obaachan-no-sumaho.webp",
    "file_path": "/starter-books/ja-obaachan-no-sumaho.pdf"
  },
  {
    "slug": "ja-densha-no-wasuremono",
    "title": "電車のわすれもの",
    "alt_title": "اللي انتسى بالقطار",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "بمحطة صغيرة جنب البحر، موظف المحطة بيلاقي شنطة بنية كبيرة وخفيفة كتير، وجواتها صدفة بيضا وحدة وبس. بعدين بيرن التلفون وطفل بيحكي: «البحر جواتها». قصة قصيرة ورقيقة كتير عن جد وحفيده، فيها كلمات المحطة والأشياء ووين الشي موجود، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-densha-no-wasuremono.webp",
    "file_path": "/starter-books/ja-densha-no-wasuremono.pdf"
  },
  {
    "slug": "ja-ohanami-no-obento",
    "title": "お花見のおべんとう",
    "alt_title": "غدا تحت زهر الكرز",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A1",
    "category": "easy",
    "description": "يوم مشوار زهر الكرز، والبابا مصمم يطبخ لحاله لأول مرة بحياته. البيض بيوقع، والسكر بيطلع ملح، وكرات الرز بتطلع زي الحجار، والكلبة مومو أسعد وحدة بالبيت. قصة عيلة بتضحّك من أول صفحة لآخرها، فيها كلمات المطبخ والأكل والأشكال، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-ohanami-no-obento.webp",
    "file_path": "/starter-books/ja-ohanami-no-obento.pdf"
  },
  {
    "slug": "ja-tanabata-no-negai",
    "title": "七夕のねがい",
    "alt_title": "أمنية التاناباتا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A1",
    "category": "easy",
    "description": "ليلة سبعة تموز، نجمتين بيلتقوا مرة وحدة بالسنة، والأولاد بيكتبوا أمنياتهم على ورق ملوّن. مي أمنيتها كبيرة وما بدها تحكيها، والكرسي اللي جنبها فاضي من نيسان. قصة عن صاحبتين وعيد ياباني حلو، فيها كلمات المدرسة والتواريخ و«بدي»، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-tanabata-no-negai.webp",
    "file_path": "/starter-books/ja-tanabata-no-negai.pdf"
  },
  {
    "slug": "ja-yuki-no-hi-no-boushi",
    "title": "雪の日のぼうし",
    "alt_title": "طاقية يوم الثلج",
    "author": "Uzywa",
    "year": 2026,
    "pages": 13,
    "level": "A1",
    "category": "easy",
    "description": "أستاذ جديد من أوكيناوا، وين ما بيثلّج أبداً، بيوصل لهوكايدو بنص الشتا وبيتزحلق من أول خطوة. طلابه بيعلموه يمشي زي البطريق ويعمل رجل ثلج، وبيحطوا عليه طاقية قش صيفية، والهوا بياخدها. قصة خفيفة فيها كلمات الشتا والأواعي والأماكن، وفوق كل كانجي لفظه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ja-yuki-no-hi-no-boushi.webp",
    "file_path": "/starter-books/ja-yuki-no-hi-no-boushi.pdf"
  },
  {
    "slug": "ja-kyoto-no-mikkakan",
    "title": "京都の三日間",
    "alt_title": "ثلاث أيام بكيوتو",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A2",
    "category": "easy",
    "description": "سارة بتسافر لحالها على كيوتو وبتضيع من أول ربع ساعة. بتنام بنُزُل قديم أرضه بتغني، وبتشرب شاي مع ست عمرها 83 سنة، وبتكتشف إنو شجرة القيقب بالحديقة تعبانة. ثلاث أيام بدون ولا معبد مشهور، وأحلى من كل المعابد. فيها كلمات السفر والطريق والضيافة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A2. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-kyoto-no-mikkakan.webp",
    "file_path": "/starter-books/ja-kyoto-no-mikkakan.pdf"
  },
  {
    "slug": "ja-kieta-dorayaki",
    "title": "消えたどら焼き",
    "alt_title": "الدوراياكي اللي اختفى",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "A2",
    "category": "mystery",
    "description": "ست حبات دوراياكي اختفوا من مطبخ دكان الحلو بعشر دقايق، والباب الوراني مفتوح، وعلى الأرض آثار صغيرة مدورة. ميو عمرها 11 سنة ومعها دفتر وعدسة، وعندها ثلاث مشتبه فيهم: واحد تمه مشبوه، وواحد شنطته مشبوهة، وواحد كله مشبوه. لغز مضحك بيمرّنك على السؤال والوصف.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A2. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-kieta-dorayaki.webp",
    "file_path": "/starter-books/ja-kieta-dorayaki.pdf"
  },
  {
    "slug": "ja-fujisan-no-asahi",
    "title": "富士山の朝日",
    "alt_title": "شروق جبل فوجي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 13,
    "level": "A2",
    "category": "adventure",
    "description": "كاي وعد أبوه يطلعوا على جبل فوجي سوا، بس رجل أبوه انصابت. فبيطلع مع عمته اللي صوتها عالي، ومعه عصاية أبوه القديمة. بالليل، بالبرد وفوق الغيم، بيلتقي بختيار عمره 78 سنة طالع كمان بوعد. قصة مغامرة عن المشي على مهل والوصول، فيها كلمات الطبيعة والجسم والوقت.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A2. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-fujisan-no-asahi.webp",
    "file_path": "/starter-books/ja-fujisan-no-asahi.pdf"
  },
  {
    "slug": "ja-shima-no-toudai",
    "title": "島の灯台",
    "alt_title": "منارة الجزيرة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A2",
    "category": "adventure",
    "description": "جزيرة فيها أربعين شخص ومية قطة ومنارة مطفية من عشر سنين. ناناه جاية تقضي الصيفية عند سيدها وزهقانة، لحد ليلة الإعصار: قارب ضايع بالبحر وأجهزته خربانة، وما في شي بيدلّه إلا ضو المنارة. قصة مشوقة عن البحر والشجاعة، فيها كلمات الطقس والبحر والآلات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A2. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-shima-no-toudai.webp",
    "file_path": "/starter-books/ja-shima-no-toudai.pdf"
  },
  {
    "slug": "ja-kitsune-no-men",
    "title": "きつねの面",
    "alt_title": "قناع الثعلب",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "A2",
    "category": "fantasy",
    "description": "بمهرجان صيفي بقرية جديدة عليه، تاكو لحاله وما معه إلا خمسمية ين. بيشتري قناع ثعلب أبيض من دكانة ما حدا شايفها غيره، والبياعة بتحذره: اشلحه قبل ما يسكت الطبل. بيلبسه، وبيصير المهرجان مهرجان ثاني. قصة خيال ساحرة عن الوحدة وأول صاحب.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى A2. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-kitsune-no-men.webp",
    "file_path": "/starter-books/ja-kitsune-no-men.pdf"
  },
  {
    "slug": "ja-momotarou",
    "title": "桃太郎",
    "alt_title": "موموتارو، ابن الدرّاقة",
    "author": "日本の昔話より",
    "year": null,
    "pages": 13,
    "level": "A2",
    "category": "adventure",
    "description": "أشهر حكاية يابانية على الإطلاق: درّاقة كبيرة بتنزل مع النهر، وبيطلع منها ولد. بيكبر وبياخد معه كلب وقرد وطائر تدرج، ومعهم أطيب كرات دخن باليابان، وبيروحوا على جزيرة الوحوش. كل طفل ياباني بيعرفها، وهون إلها نهاية صغيرة زيادة بتضحّك.\n\nالنسخة: النص الأصلي ملك عام (حكاية شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-momotarou.webp",
    "file_path": "/starter-books/ja-momotarou.pdf"
  },
  {
    "slug": "ja-tsuru-no-ongaeshi",
    "title": "つるの恩返し",
    "alt_title": "جميل الكركي",
    "author": "日本の昔話より",
    "year": null,
    "pages": 12,
    "level": "A2",
    "category": "fantasy",
    "description": "شاب فقير بينقذ طير كركي من الفخ بيوم ثلج، وبنفس الليلة بتدق بابه صبية غريبة. بتنسج قماش زي ضو القمر، وبتطلب منه شي واحد: لا تتطلع جوّا الغرفة وأنا بنسج. وهو بدّه يعرف. من أجمل حكايات اليابان وأحزنها، عن الوعد والطمع.\n\nالنسخة: النص الأصلي ملك عام (حكاية شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-tsuru-no-ongaeshi.webp",
    "file_path": "/starter-books/ja-tsuru-no-ongaeshi.pdf"
  },
  {
    "slug": "ja-kaguyahime",
    "title": "かぐや姫",
    "alt_title": "الأميرة كاغويا",
    "author": "『竹取物語』より",
    "year": null,
    "pages": 13,
    "level": "A2",
    "category": "fantasy",
    "description": "ختيار بيقطع خيزرانة بتلمع بالدهب، وبيلاقي جواتها بنت قد الكف. بتكبر وبتصير أجمل وحدة بالبلد، وخمس أمراء بيطلبوا إيدها، فبتطلب من كل واحد كنز مستحيل. وهي كل ليلة بتتطلع عالقمر وبتبكي. أقدم قصة خيالية يابانية، من فوق الألف سنة، وفيها سر اسم جبل فوجي.\n\nالنسخة: النص الأصلي ملك عام (من القرن العاشر تقريباً)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-kaguyahime.webp",
    "file_path": "/starter-books/ja-kaguyahime.pdf"
  },
  {
    "slug": "ja-manjuu-kowai",
    "title": "まんじゅうこわい",
    "alt_title": "بخاف من المعمول",
    "author": "古典落語より",
    "year": null,
    "pages": 11,
    "level": "A2",
    "category": "wisdom",
    "description": "خمس نكت طويلة من فن الراكوغو، الحكواتي الياباني القديم: شاب بيحكي إنه ما بيخاف إلا من الكعك المحشي الحلو، وبخيل بيدفع حق ريحة الأكل برنّة المصاري، وواحد بيغش بعدّ الفلوس وبيخسر، وولد ناسي كيف ينقرا اسم الزلمة، وراهب صغير بدّه يوقّع نجمة. بتضحك وبتتعلم العد والحوار.\n\nالنسخة: النص الأصلي ملك عام (حكايات شعبية مضحكة من مئات السنين)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا. وفوق كل كانجي لفظه.",
    "cover_path": "/book-covers/ja-manjuu-kowai.webp",
    "file_path": "/starter-books/ja-manjuu-kowai.pdf"
  },
  {
    "slug": "ja-shuuden-no-otoko",
    "title": "終電の男",
    "alt_title": "رجل القطار الأخير",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "mystery",
    "description": "كل يوم خميس، بآخر قطار، زلمة بمعطف رمادي بيترك كيس ورق على الكرسي وبينزل. جوّا الكيس: جزمة مطر حمرا لطفل، وبعدها طاقية صفرا، وبعدها ألوان. أكاري بتشتغل بمكتب المفقودات وبتلحق السر لآخر محطة. لغز هادي بيمسك القلب، بياباني طبيعي قريب من الروايات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ja-shuuden-no-otoko.webp",
    "file_path": "/starter-books/ja-shuuden-no-otoko.pdf"
  },
  {
    "slug": "ja-zashikiwarashi-no-yado",
    "title": "座敷わらしの宿",
    "alt_title": "نُزُل الطفلة الشبح",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "B1",
    "category": "gothic",
    "description": "كاتب صار له سنة مش قادر يكتب ولا سطر، بيوصل بالثلج على نُزُل قديم فاضي. صاحبته بتستناه مع إنه ما حجز، وبتحكيله ما يفتح آخر غرفة. وبالليل، خطوات صغيرة بتركض بالممر. قصة أشباح يابانية بتخوّف شوي وبتدفّي بالآخر، عن روح طفلة بتحمي البيوت القديمة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ja-zashikiwarashi-no-yado.webp",
    "file_path": "/starter-books/ja-zashikiwarashi-no-yado.pdf"
  },
  {
    "slug": "ja-saigo-no-sentou",
    "title": "最後の銭湯",
    "alt_title": "آخر حمّام بالحارة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "easy",
    "description": "حمّام شعبي بطوكيو عمره سبعين سنة، على حيطه جبل فوجي مرسوم «دايماً صافي»، ورح يسكّر آخر السنة لأنه الماكينة خربت. تاكومي طالب بيشتغل فيه، وبيبلش يشوف مين اللي بيجي كل يوم وليش. قصة دافية عن حارة كاملة بتلتم حوالين مكان واحد.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ja-saigo-no-sentou.webp",
    "file_path": "/starter-books/ja-saigo-no-sentou.pdf"
  },
  {
    "slug": "ja-kaizoku-no-chizu",
    "title": "海賊の地図",
    "alt_title": "خريطة القراصنة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 13,
    "level": "B1",
    "category": "adventure",
    "description": "كايتو وبنت عمه رين بيلاقوا خريطة قديمة وعليها ختم قراصنة موراكامي، وسطر شعر: «لما يكتمل القمر وينزل البحر، روح وين بيتطلع بوذا الحجر». الكهف ما بيفتح إلا أربعين دقيقة. مغامرة سريعة ببحر سيتو، مبنية على قراصنة عنجد كانوا يدلّوا السفن.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ja-kaizoku-no-chizu.webp",
    "file_path": "/starter-books/ja-kaizoku-no-chizu.pdf"
  },
  {
    "slug": "ja-chuumon-no-ooi-ryouriten",
    "title": "注文の多い料理店",
    "alt_title": "مطعم الطلبات الكثيرة",
    "author": "宮沢賢治の原作より",
    "year": 1924,
    "pages": 15,
    "level": "B1",
    "category": "gothic",
    "description": "صيادين مغرورين بيضيعوا بالجبل وبيلاقوا مطعم فخم. على كل باب مكتوب طلب: مشّطوا شعركم، اشلحوا الجزم، ادهنوا كريم… وهمّ بيفسروا كل شي لصالحهم. لحد ما يوصلوا لباب الملح. أشهر قصة لميازاوا كينجي، مضحكة ومخيفة بنفس الوقت.\n\nالنسخة: النص الأصلي ملك عام (1924)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-chuumon-no-ooi-ryouriten.webp",
    "file_path": "/starter-books/ja-chuumon-no-ooi-ryouriten.pdf"
  },
  {
    "slug": "ja-kumo-no-ito-to-toshishun",
    "title": "蜘蛛の糸・杜子春",
    "alt_title": "خيط العنكبوت وتوشيشون",
    "author": "芥川龍之介の原作より",
    "year": 1920,
    "pages": 14,
    "level": "B1",
    "category": "wisdom",
    "description": "قصتين قصار لأكبر كاتب قصة قصيرة باليابان. بالأولى، حرامي بجهنم بينزله خيط عنكبوت من الجنة لأنه مرة رحم عنكبوت. وبالثانية، شاب ضيّع ثروته ثلاث مرات بيقرر يصير ناسك خارق، والشرط إنه ما يحكي ولا كلمة شو ما صار. قصتين عن الطمع والرحمة وصوت الأم.\n\nالنسخة: النص الأصلي ملك عام (1918 و1920)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-kumo-no-ito-to-toshishun.webp",
    "file_path": "/starter-books/ja-kumo-no-ito-to-toshishun.pdf"
  },
  {
    "slug": "ja-yukionna-to-houichi",
    "title": "雪女と耳なし芳一",
    "alt_title": "امرأة الثلج وهويتشي بلا آذان",
    "author": "小泉八雲の原作より",
    "year": 1904,
    "pages": 13,
    "level": "B1",
    "category": "gothic",
    "description": "أشهر قصتين رعب يابانيات. امرأة بيضا بتنفخ على زلمة نايم وبتترك الثاني بشرط: لا تحكي لحدا شو شفت. وعازف أعمى كل ليلة بيجي حدا ياخده يعزف لجمهور ما بيعرف مين همّ. جمعهم لافكاديو هيرن بكتاب «كوايدان». اقراهم والضو مضوّي.\n\nالنسخة: النص الأصلي ملك عام (1904)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-yukionna-to-houichi.webp",
    "file_path": "/starter-books/ja-yukionna-to-houichi.pdf"
  },
  {
    "slug": "ja-hitofusa-no-budou",
    "title": "一房の葡萄",
    "alt_title": "عنقود عنب",
    "author": "有島武郎の原作より",
    "year": 1920,
    "pages": 14,
    "level": "B1",
    "category": "classics",
    "description": "ولد بيحب الرسم وما عنده الأزرق والأحمر اللي بيشبهوا البحر، وصاحبه جيم عنده. بلحظة ضعف بيسرقهم، وبينكشف قدام الكل، وبياخدوه عند المعلمة اللي بيحبها. وبدل العقاب، بتعطيه عنقود عنب. من أرق ما انكتب بالياباني عن الغلط والمسامحة.\n\nالنسخة: النص الأصلي ملك عام (1920)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-hitofusa-no-budou.webp",
    "file_path": "/starter-books/ja-hitofusa-no-budou.pdf"
  },
  {
    "slug": "ja-wagahai-wa-neko-de-aru",
    "title": "吾輩は猫である",
    "alt_title": "أنا قط",
    "author": "夏目漱石の原作より",
    "year": 1905,
    "pages": 17,
    "level": "B2",
    "category": "classics",
    "description": "«أنا قط، ولسّا ما إلي اسم». بهالجملة بتبدأ أشهر رواية يابانية، والراوي قط مغرور بيراقب صاحبه الأستاذ الكسلان وضيوفه وبيحكم على البشر كلهم. فيها مشهد الرسم، ومعركة المعجنات اللزجة اللي خلّته يرقص على رجلين. سخرية ذكية بياباني أدبي فخم.\n\nالنسخة: النص الأصلي ملك عام (1905)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-wagahai-wa-neko-de-aru.webp",
    "file_path": "/starter-books/ja-wagahai-wa-neko-de-aru.pdf"
  },
  {
    "slug": "ja-botchan",
    "title": "坊っちゃん",
    "alt_title": "بوتشان",
    "author": "夏目漱石の原作より",
    "year": 1906,
    "pages": 16,
    "level": "B2",
    "category": "classics",
    "description": "معلم شاب من طوكيو، عصبي وصريح وما بيعرف يجامل، بينبعت يعلّم رياضيات بمدينة بعيدة. بيعطي كل الأساتذة ألقاب، والطلاب بيحطوله جراد بالفراش، والمدير المساعد أبو القميص الأحمر طالع كذاب. رواية مضحكة وسريعة كل اليابانيين قرؤوها بالمدرسة.\n\nالنسخة: النص الأصلي ملك عام (1906)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-botchan.webp",
    "file_path": "/starter-books/ja-botchan.pdf"
  },
  {
    "slug": "ja-saigo-no-ikku",
    "title": "最後の一句",
    "alt_title": "آخر جملة",
    "author": "森鷗外の原作より",
    "year": 1915,
    "pages": 18,
    "level": "B2",
    "category": "classics",
    "description": "أوساكا، سنة 1738. أب محكوم عليه بالإعدام، وبنته إيتشي عمرها 16 سنة بتقعد قدام باب المحكمة وبتطلب إنهم ياخدوها بداله. القاضي بيخوّفها، وهي بترد بجملة وحدة هادية بتخلّي كل الموجودين يسكتوا. قصة تاريخية قوية عن الشجاعة قدام السلطة.\n\nالنسخة: النص الأصلي ملك عام (1915)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-saigo-no-ikku.webp",
    "file_path": "/starter-books/ja-saigo-no-ikku.pdf"
  },
  {
    "slug": "ja-ginga-tetsudou-no-yoru",
    "title": "銀河鉄道の夜",
    "alt_title": "ليلة قطار المجرّة",
    "author": "宮沢賢治の原作より",
    "year": 1934,
    "pages": 18,
    "level": "B2",
    "category": "fantasy",
    "description": "جوفاني ولد فقير وحيد، ليلة عيد المجرّة بيغفى على تلة، وبيصحى بقطار ماشي على درب التبانة مع صاحبه كامبانيلا. بيمرّوا على ناس غريبين ونار العقرب وصليب الجنوب، وبيضلوا يسألوا: شو هي السعادة عنجد؟ أجمل قصة خيال باليابان، ونهايتها ما بتنتسى.\n\nالنسخة: النص الأصلي ملك عام (انطبع سنة 1934 بعد وفاة الكاتب)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ja-ginga-tetsudou-no-yoru.webp",
    "file_path": "/starter-books/ja-ginga-tetsudou-no-yoru.pdf"
  },
  {
    "slug": "ja-koe-wo-azukaru-mise",
    "title": "声を預かる店",
    "alt_title": "دكان بيحفظ الأصوات",
    "author": "Uzywa",
    "year": 2026,
    "pages": 15,
    "level": "B2",
    "category": "fantasy",
    "description": "هاروكا أمها توفت وهي ما بكت، وبيوم صحيت بدون صوت. بحارة قديمة بطوكيو بتلاقي دكان على شبّاكه: «بنحفظ الأصوات عنا أمانة»، ورفوفه آلاف القناني الملوّنة، وبوحدة منهم صوت أمها. بتقدر تسمعه مرة وحدة بس. قصة خيال هادية عن الحزن والكلام اللي ما انحكى.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بياباني مبسّط بمستوى B2.",
    "cover_path": "/book-covers/ja-koe-wo-azukaru-mise.webp",
    "file_path": "/starter-books/ja-koe-wo-azukaru-mise.pdf"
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
    raise exception 'japanese_library_needs_library_updates'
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
      'ja',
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

  raise notice 'japanese library: % books added, % already there', v_added, v_kept;
end
$japanese$;
