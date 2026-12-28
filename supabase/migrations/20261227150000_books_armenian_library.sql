-- Library: an Armenian shelf of 30 graded story books (A1 to B2), for learners of Armenian.
--
-- Every text was written for Uzywa, in Eastern Armenian: 18 original stories, and 12 retellings or
-- shortened versions of old tales and public-domain classics (Vardan Aygektsi, Movses Khorenatsi,
-- Tumanyan, Aghayan, Paronyan, Shirvanzade, and a folk tale). The PDFs and covers are
-- files of the site itself (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so
-- a book opens from «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (all seven
-- are there since the German shelf). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $armenian$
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
    "slug": "hy-katun-shukayum",
    "title": "Կատուն շուկայում",
    "alt_title": "القطة بالسوق",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "بسوق بيريفان في سمكة ناقصة، وتحت الطاولة قاعدة قطة صفرا كبيرة ومبسوطة كتير. لمين هالقطة؟ الكل بيقول: مش إلي! وبعدين ناره بتشتري أكل عيد ميلاد أمها، والشنطة بتصير ثقيلة بشكل غريب، وإلها ذنب كمان. قصة مضحكة فيها كلمات الأكل والأسعار والشراء والأرقام، بجمل قصيرة وبالمضارع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-katun-shukayum.webp",
    "file_path": "/starter-books/hy-katun-shukayum.pdf"
  },
  {
    "slug": "hy-nor-harevany",
    "title": "Նոր հարևանը",
    "alt_title": "الجار الجديد",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "نور من عمّان، عمره عشرين سنة، وهاد أول يوم إله ببيريفان يدرس طب. بيعرف ثلاث كلمات أرمنية بس. حدا بيدق الباب: ست أرپينه، جارته، وبإيدها رمّانة، لأنه «نور» بالأرمني يعني رمّان! قصة دافية عن أول يوم بالغربة، فيها التعارف والعيلة وأغراض البيت، وضيافة بتشبه ضيافتنا تماماً.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-nor-harevany.webp",
    "file_path": "/starter-books/hy-nor-harevany.pdf"
  },
  {
    "slug": "hy-karmir-hetsanivy",
    "title": "Կարմիր հեծանիվը",
    "alt_title": "البسكليت الأحمر",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "أرين صار عمره عشر سنين وأجاه بسكليت أحمر. بيوقع سبع مرات لحد ما يتعلم، وثاني يوم بعد المدرسة البسكليت مش موجود! في خط على الأرض المبلولة، والأولاد بيلحقوه لحد حوش قديم فيه رجّال كبير إيديه سودا. مين هو وشو بده؟ قصة حلوة فيها المدرسة والاتجاهات وأيام الأسبوع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-karmir-hetsanivy.webp",
    "file_path": "/starter-books/hy-karmir-hetsanivy.pdf"
  },
  {
    "slug": "hy-tolma-ut-hogu-hamar",
    "title": "Տոլմա ութ հոգու համար",
    "alt_title": "دوالي لثمن أشخاص",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "ليليت مهندسة شاطرة، بس ما بتعرف تطبخ إلا بيض. بيوم الجمعة خالتها بتتصل: جايين بكرا سبع أشخاص، وبنحب الدوالي! مية ورقة عنب، وكل لفّة بتفتح لحالها، والساعة بتمشي. لما تفتح الباب وتنادي «ساعدوني»، البناية كلها بتنزل عالمطبخ. قصة مضحكة فيها كلمات الطبخ والأرقام والساعة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-tolma-ut-hogu-hamar.webp",
    "file_path": "/starter-books/hy-tolma-ut-hogu-hamar.pdf"
  },
  {
    "slug": "hy-papiki-nardin",
    "title": "Պապիկի նարդին",
    "alt_title": "طاولة سيدي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "سيدي فازكين كل مسا بيقعد عالبلكونة ويفتح طاولة الزهر ويقول: مين بده يخسر اليوم؟ وكل مسا حفيدته ماني بتخسر. ليوم بيجي أعز أصحابه من أيام المدرسة، وسيدي بيضطر يقوم، وبيقول لماني: كمّلي مكاني. قصة قصيرة عن الصبر واللعب والعيلة، فيها الأرقام والألوان وروتين المسا.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-papiki-nardin.webp",
    "file_path": "/starter-books/hy-papiki-nardin.pdf"
  },
  {
    "slug": "hy-korats-banalin",
    "title": "Կորած բանալին",
    "alt_title": "المفتاح الضايع",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "الدنيا بتشتي، والمصعد خربان، ودافيد واقف عباب بيته بالطابق الخامس بدون مفتاح. جارته مارگاريتا عمرها ثمانين سنة، وعندها ببغاء بيعطي أوامر وشوربة سخنة. بيدوروا تحت السجادة وبالحوش وعند الأولاد، وبالآخر بيلاقوا إشي أهم من المفتاح. قصة لطيفة فيها أغراض البيت والأماكن وأسئلة «وين».\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-korats-banalin.webp",
    "file_path": "/starter-books/hy-korats-banalin.pdf"
  },
  {
    "slug": "hy-dzyuny-yerevanum",
    "title": "Ձյունը Երևանում",
    "alt_title": "الثلج ببيريفان",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "ساتين بتصحى والدنيا كلها بيضا، وما في مدرسة! أخوها گور مفكّر حاله كبير وما بده يلبس طاقية. بالحديقة بتبلّش معركة ثلج، وبينضم إلها رجّال جدّي معه شنطة، طلع مهندس وعنده رأي بكيف لازم ينبني رجل الثلج. قصة شتوية خفيفة فيها الطقس والأواعي وأعضاء الجسم والألوان.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-dzyuny-yerevanum.webp",
    "file_path": "/starter-books/hy-dzyuny-yerevanum.pdf"
  },
  {
    "slug": "hy-lavash-tatiki-hamar",
    "title": "Լավաշ տատիկի համար",
    "alt_title": "خبز لاڤاش لستّي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "ستّي سيروش ما بتحب التلفون، بتكتب رسايل. وهالمرة كتبت إنها ما عادت تخبز لاڤاش لأن إيدها بتوجعها. آني وصاحبتها ماريام بيركبوا الباص الأصفر لقرية گارني، مع خمس طعش راكب وجاجتين وبطيخة، عشان يخبزوا هم. والعجين؟ واحد طار عالشجرة، والكلب صار أبيض. قصة مضحكة عن القرية والخبز والستات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/hy-lavash-tatiki-hamar.webp",
    "file_path": "/starter-books/hy-lavash-tatiki-hamar.pdf"
  },
  {
    "slug": "hy-arajin-shabaty",
    "title": "Առաջին շաբաթը",
    "alt_title": "أول أسبوع",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "easy",
    "description": "هايك طالب جامعة وجيبته فاضية، فبيشتغل گرسون بكافيه قريب من الكاسكاد ببيريفان. القميص أكبر منه بكتير، والطلبات بتتخربط، والصينية بتوقع، والشيف بيهرب من السيّاح. كل فصل يوم من أيام الأسبوع. قصة مضحكة عن أول شغل بحياتك، فيها كلمات المطعم والطلب والاعتذار.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/hy-arajin-shabaty.webp",
    "file_path": "/starter-books/hy-arajin-shabaty.pdf"
  },
  {
    "slug": "hy-anhetatsats-tsirannery",
    "title": "Անհետացած ծիրանները",
    "alt_title": "المشمش المختفي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "mystery",
    "description": "كل ليلة حدا بيقطف غصن كامل من أحلى مشمشة بالقرية، وبدون ما يكسر ولا عود. ليا عمرها ثلاث عشر سنة وقرأت روايات بوليسية كتير، وأخوها الصغير فاهيه عنده سيف خشب. دفتر، وطحين حوالين الشجرة، وسهرة ورا خم الجاج. لغز صيفي لطيف، وحلّه رح يخليك تبتسم.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/hy-anhetatsats-tsirannery.webp",
    "file_path": "/starter-books/hy-anhetatsats-tsirannery.pdf"
  },
  {
    "slug": "hy-chanaparh-depi-aragats",
    "title": "Ճանապարհ դեպի Արագած",
    "alt_title": "الطريق لجبل أراگاتس",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "ثلاث أصحاب بيطلعوا على أعلى جبل بأرمينيا. ناريك معه قنينة مي وتلفون وبس، وسونا حاملة البيت كله بشنطتها، وتارون ما بيحكي. وعند القمة بتيجي غيمة صغيرة، وبعد عشرين دقيقة ما حدا شايف إشي. كيف بتنزل من جبل وإنت مش شايف إجريك؟ مغامرة واقعية فيها الطقس والطبيعة والقرارات الصح.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/hy-chanaparh-depi-aragats.webp",
    "file_path": "/starter-books/hy-chanaparh-depi-aragats.pdf"
  },
  {
    "slug": "hy-lchi-taki-zangy",
    "title": "Լճի տակի զանգը",
    "alt_title": "الجرس اللي تحت البحيرة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "ستّ أستغيك بتحكي إن في جرس كبير غرق ببحيرة سيڤان من زمان، ولسا بيدق لما تعلى الموج. أستغيك عمرها أربعة عشر سنة وما عادت تصدق الحكايات، لحد ما توصل عالمة معها جهاز بيشوف بالصوت. قارب أخضر قديم، وغوصة عشرين دقيقة، وعاصفة بتقرب. مغامرة حلوة آخرها بيوجع القلب من حلاوته.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/hy-lchi-taki-zangy.webp",
    "file_path": "/starter-books/hy-lchi-taki-zangy.pdf"
  },
  {
    "slug": "hy-kare-trchuny",
    "title": "Քարե թռչունը",
    "alt_title": "العصفور الحجر",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "ليڤون بيتعلم نحت الحجر، بس عصافيره بتطلع مثل البطاطا. فوق القرية في حجر منحوت عمره ثمن مية سنة، عليه عصفور واحد، والثاني «طار» مثل ما بيحكوا. وبليلة قمر كامل بيحط ليڤون إيده عالجناح، وبيلاقيه دافي. حكاية خيالية رقيقة عن الصنعة والصبر والأخوّة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/hy-kare-trchuny.webp",
    "file_path": "/starter-books/hy-kare-trchuny.pdf"
  },
  {
    "slug": "hy-aghvesagirk",
    "title": "Աղվեսագիրք",
    "alt_title": "كتاب الثعلب",
    "author": "ըստ Վարդան Այգեկցու",
    "year": 1668,
    "pages": 11,
    "level": "A2",
    "category": "wisdom",
    "description": "سبع حكايات قصيرة على لسان الحيوانات، بيحكوها الأرمن من ثمن مية سنة: الأسد اللي بده قسمة «عادلة»، البغل اللي عمره مكتوب تحت رجله، الكنز المدفون بالكرم، الحرامي اللي نزل على ضو القمر. رح تلاقي فيها ريحة «كليلة ودمنة». كل حكاية صفحة وبآخرها حكمة، فبتقدر تقرأ وحدة كل يوم.\n\nالنسخة: النص الأصلي ملك عام (القرن 13، وانطبعت سنة 1668)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-aghvesagirk.webp",
    "file_path": "/starter-books/hy-aghvesagirk.pdf"
  },
  {
    "slug": "hy-shunn-u-katun",
    "title": "Շունն ու կատուն և այլ հեքիաթներ",
    "alt_title": "الكلب والقطة وحكايات ثانية",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1886,
    "pages": 11,
    "level": "A2",
    "category": "fantasy",
    "description": "ليش الكلب بيكره القطة؟ لأنه عطاها فروة تعمله طاقية، ولليوم بتقول له: تعال يوم الجمعة! أربع حكايات مضحكة لهوڤانيس تومانيان، أشهر شاعر أرمني وصاحب حكايات الأطفال: الكلب والقطة، وموت كيكوس اللي لسا ما انولد، والكذّاب اللي غلب الملك، وهوري الكسلانة. جمل قصيرة ومواقف بتضحّك.\n\nالنسخة: النص الأصلي ملك عام (هوڤانيس تومانيان)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-shunn-u-katun.webp",
    "file_path": "/starter-books/hy-shunn-u-katun.pdf"
  },
  {
    "slug": "hy-anahit",
    "title": "Անահիտ",
    "alt_title": "أناهيت",
    "author": "ըստ Ղազարոս Աղայանի",
    "year": 1881,
    "pages": 11,
    "level": "A2",
    "category": "fantasy",
    "description": "ابن الملك بدّه يتجوز أناهيت، بنت الراعي، وهي بتسأل سؤال واحد: «وشو الصنعة اللي بيعرفها؟». الكل بيضحك، إلا هو. بيتعلم يحيك قماش الذهب، وبعد سنين هالصنعة هي اللي بتنقذ حياته من مدينة تحت الأرض. من أحب الحكايات الأرمنية، عن ملكة ذكية وشجاعة وعن قيمة الشغل.\n\nالنسخة: النص الأصلي ملك عام (1881)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-anahit.webp",
    "file_path": "/starter-books/hy-anahit.pdf"
  },
  {
    "slug": "hy-hazaran-blbul",
    "title": "Հազարան Բլբուլ",
    "alt_title": "البلبل اللي بألف صوت",
    "author": "ըստ հայ ժողովրդական հեքիաթի",
    "year": null,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "جنينة الملك يبست، وما بيرجّعها إلا غنوة «هازاران بلبل»، العصفور اللي بيخلي الخشب الناشف يزهّر. ثلاث إخوة بيطلعوا يدوروا عليه، والصغير معه حصان ختيار وأعرج وبياخد أصعب طريق. عفريت بينام وعيونه مفتوحة، وباب بيتذكر المعروف، وإخوة بيغاروا. حكاية شعبية أرمنية كلاسيكية من اللي بينحكوا قبل النوم.\n\nالنسخة: النص الأصلي ملك عام (حكاية شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-hazaran-blbul.webp",
    "file_path": "/starter-books/hy-hazaran-blbul.pdf"
  },
  {
    "slug": "hy-yoterord-harki-luysy",
    "title": "Յոթերորդ հարկի լույսը",
    "alt_title": "ضو الطابق السابع",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "mystery",
    "description": "كل ليلة، الساعة ثلاثة وربع بالضبط، بيولع ضو بشقة فاضية من ثلاث سنين، دقيقة وحدة وبينطفي. مهير صحفي، والصحفي ما بيقدر يترك سؤال زي هاد. مين اللي بيولّعه، ولمين؟ لغز هادي ببناية قديمة ببيريفان، وحلّه عن الجيرة والوفا أكثر من الخوف.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/hy-yoterord-harki-luysy.webp",
    "file_path": "/starter-books/hy-yoterord-harki-luysy.pdf"
  },
  {
    "slug": "hy-hin-hyuranotsy",
    "title": "Հին հյուրանոցը",
    "alt_title": "الفندق القديم",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "gothic",
    "description": "سيارة دانيال بتوقف بنص الضباب بغابات ديليجان، وبيلاقي فندق ما عمره سمع عنه. ست طويلة بتقول له: «كنا نستنّاك». العشا سخن وما حدا بياكل، والساعة بتتك وعقاربها ما بتتحرك، وبعد نص الليل ممنوع تفتح الباب مهما صار. قصة أشباح كلاسيكية، بتخوّف بهدوء.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/hy-hin-hyuranotsy.webp",
    "file_path": "/starter-books/hy-hin-hyuranotsy.pdf"
  },
  {
    "slug": "hy-namak-antsanotin",
    "title": "Նամակ անծանոթին",
    "alt_title": "رسالة لحدا ما بعرفه",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "easy",
    "description": "لوسينه اشترت شقة قديمة، والبريد كل أسبوع بيجيب رسالة لصاحبها القديم، بخط راجف وحلو كتير، ومن بعيد. ما بتفتحها، بس بترد عليها. وهيك بتبلّش صداقة بينها وبين رجّال كبير بيدوّر على رفيق مدرسته. قصة عن الرسايل والوحدة والأصحاب، كلها لغة يومية دافية.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/hy-namak-antsanotin.webp",
    "file_path": "/starter-books/hy-namak-antsanotin.pdf"
  },
  {
    "slug": "hy-karandzavi-kartezy",
    "title": "Քարանձավի քարտեզը",
    "alt_title": "خريطة المغارة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "adventure",
    "description": "تيگران ورث من سيده كلب ختيار وثلاث مية كتاب وصندوق حديد بدون مفتاح. جوّا الصندوق خريطة عالجلد، بتوصل لمغارة ما حدا بيعرفها قريب من قرية أريني. هو وإيلين بيزحفوا ثلاث لفّات تحت الأرض، والكلب بيسبقهم كأنه حافظ الطريق. مغامرة عن الآثار، وعن الفرق بين اللي بيلاقي واللي بيسرق.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/hy-karandzavi-kartezy.webp",
    "file_path": "/starter-books/hy-karandzavi-kartezy.pdf"
  },
  {
    "slug": "hy-kaj-nazary",
    "title": "Քաջ Նազարը",
    "alt_title": "نزار الشجاع",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1912,
    "pages": 10,
    "level": "B1",
    "category": "wisdom",
    "description": "نزار أجبن وأكسل رجّال بالقرية، ومرته طردته من البيت. بضربة وحدة بيقتل كومة دبّان، فبيكتب على علم: «بضربة بيكسر ألف»! ومن هون الناس بيصدقوا، والعمالقة بيصدقوا، والنمر كمان، وكل ما يخاف أكثر بيفكروه أشجع. حكاية ساخرة وذكية عن الحظ والسمعة، لسا كل أرمني بيستشهد فيها.\n\nالنسخة: النص الأصلي ملك عام (1912)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-kaj-nazary.webp",
    "file_path": "/starter-books/hy-kaj-nazary.pdf"
  },
  {
    "slug": "hy-mi-katil-meghr",
    "title": "Մի կաթիլ մեղր և այլ պատմություններ",
    "alt_title": "نقطة عسل وحكايات ثانية",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1909,
    "pages": 13,
    "level": "B1",
    "category": "wisdom",
    "description": "نقطة عسل وحدة بتوقع عالأرض بدكان، وبتيجي ذبانة، وبعدها قط، وبعده كلب، وبالآخر حرب بين مملكتين. ومعها ثلاث حكايات: الشغّيل اللي لازم ما يعصّب، وجرة الذهب اللي ما حدا بده ياخدها، والسمكة اللي بتحكي وبترد المعروف. أربع قصص لتومانيان، بسيطة وبتضل بالراس.\n\nالنسخة: النص الأصلي ملك عام (1909)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-mi-katil-meghr.webp",
    "file_path": "/starter-books/hy-mi-katil-meghr.pdf"
  },
  {
    "slug": "hy-sasuntsi-davit",
    "title": "Սասունցի Դավիթ",
    "alt_title": "دافيد الساسوني",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1902,
    "pages": 11,
    "level": "B1",
    "category": "adventure",
    "description": "بطل الملحمة الأرمنية: ولد يتيم أقوى من إنه يعيش عادي، بيرعى الغنم فبيرجّع معها ذياب ودببة، وبيلبس درع أبوه وبيركب حصانه الناري، وبيوقف لحاله قدام جيش. وبنص المعركة ختيار بيقول له جملة بتغيّر كل إشي. قوة وضحك ورحمة بحكاية وحدة، بلغة أسهل.\n\nالنسخة: النص الأصلي ملك عام (1902)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-sasuntsi-davit.webp",
    "file_path": "/starter-books/hy-sasuntsi-davit.pdf"
  },
  {
    "slug": "hy-hin-hayots-legendner",
    "title": "Հին Հայաստանի լեգենդներ",
    "alt_title": "أساطير أرمينيا القديمة",
    "author": "ըստ Մովսես Խորենացու",
    "year": 1695,
    "pages": 9,
    "level": "B1",
    "category": "fantasy",
    "description": "خمس أساطير من أقدم كتاب تاريخ أرمني: هايك الرامي اللي على اسمه البلد، والملك الجميل آرا والملكة شميرام، وحلم الملك أجداهاك، والملك أرتاشيس اللي خطف قلبه صوت من الضفة الثانية، وأرتاڤازد المربوط جوّا الجبل. كل أسطورة قصيرة لحالها، وبتعرّفك من وين إجت أسماء الأماكن.\n\nالنسخة: النص الأصلي ملك عام (مؤرخ قديم، وانطبع سنة 1695)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-hin-hayots-legendner.webp",
    "file_path": "/starter-books/hy-hin-hayots-legendner.pdf"
  },
  {
    "slug": "hy-gikory",
    "title": "Գիքորը",
    "alt_title": "گيكور (نسخة سهلة)",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1907,
    "pages": 12,
    "level": "B2",
    "category": "classics",
    "description": "أبو گيكور بياخد ابنه، اللي عمره اثنا عشر سنة، من القرية عالمدينة «عشان يصير زلمة»، وبيتركه خدّام عند تاجر قماش. گيكور بيوقف عباب الدكان بالبرد وبينادي عالزباين، وبيجمع بجيبته زرار وورق ملوّن لأخته الصغيرة. من أشهر القصص بالأدب الأرمني وأكثرها وجع، وما في طالب أرمني ما بيعرفها.\n\nالنسخة: النص الأصلي ملك عام (1907)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-gikory.webp",
    "file_path": "/starter-books/hy-gikory.pdf"
  },
  {
    "slug": "hy-anush",
    "title": "Անուշ",
    "alt_title": "أنوش (نسخة سهلة)",
    "author": "ըստ Հովհաննես Թումանյանի",
    "year": 1904,
    "pages": 12,
    "level": "B2",
    "category": "classics",
    "description": "أنوش بتحب سارو الراعي، وأخوها موسي أعز أصحابه. بعرس بالشتا بيتصارعوا قدام الناس كلها، وفي عادة قديمة بتقول إن الصاحب ما بيوقّع صاحبه. سارو بيشوف أنوش عم تتفرج، وبينسى العادة. قصة حب وكرامة بجبال لوري، ومنها أشهر أوبرا أرمنية. حزينة وجميلة، بنثر أسهل من الشعر.\n\nالنسخة: النص الأصلي ملك عام (1904)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-anush.webp",
    "file_path": "/starter-books/hy-anush.pdf"
  },
  {
    "slug": "hy-metsapativ-muratskanner",
    "title": "Մեծապատիվ մուրացկաններ",
    "alt_title": "الشحّادين المحترمين (نسخة سهلة)",
    "author": "ըստ Հակոբ Պարոնյանի",
    "year": 1887,
    "pages": 10,
    "level": "B2",
    "category": "classics",
    "description": "أبيسوغوم آغا تاجر غني جاي من طرابزون لاسطنبول لسبب واحد: يلاقي عروس. بس من أول ما نزل من الباخرة، كل واحد بيقابله بده منه «ليرة ذهب وحدة بس»: صاحب جريدة، خوري، شاعر، مصوّر، دكتور، وحتى الحلاق وهو حالق له نص وجهه. كوميديا من أشهر ما كتب هاگوب بارونيان، وبتضحّك لليوم.\n\nالنسخة: النص الأصلي ملك عام (1887)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-metsapativ-muratskanner.webp",
    "file_path": "/starter-books/hy-metsapativ-muratskanner.pdf"
  },
  {
    "slug": "hy-kaos",
    "title": "Քաոս",
    "alt_title": "فوضى (نسخة سهلة)",
    "author": "ըստ Ալեքսանդր Շիրվանզադեի",
    "year": 1898,
    "pages": 10,
    "level": "B2",
    "category": "classics",
    "description": "باكو بآخر القرن التاسع عشر، مدينة النفط: الواحد بينام فقير وبيصحى غني. صاحب آبار بيموت وبيترك كل إشي لابنه الكبير بشرط قاسي، والأخ الثاني عايش للقمار والسهر، ونسيبهم معه «وصية ثانية». لحد ما تولّع الآبار بليلة وحدة. رواية عن المصاري والعيلة، وعن واحد بيتغيّر عنجد.\n\nالنسخة: النص الأصلي ملك عام (1898)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/hy-kaos.webp",
    "file_path": "/starter-books/hy-kaos.pdf"
  },
  {
    "slug": "hy-matyany-vor-lrum-er",
    "title": "Մատյանը, որ լռում էր",
    "alt_title": "المخطوطة اللي كانت ساكتة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B2",
    "category": "fantasy",
    "description": "بقبو دار المخطوطات ببيريفان، مارگاريتا بترمّم كتاب انغرق بنهر قبل مية سنة، وكل صفحاته فاضية. وبليلة من الليالي الكتاب بيكح، وبيقول لها: «الضو قوي». مين الست اللي كتبته؟ وليش الحبر مخبّي حاله؟ وشو مكتوب بالصفحة الأخيرة؟ قصة خيالية هادية عن الكلام اللي بينسوه الناس، وعن مين بيسمع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بأرميني مبسّط بمستوى B2.",
    "cover_path": "/book-covers/hy-matyany-vor-lrum-er.webp",
    "file_path": "/starter-books/hy-matyany-vor-lrum-er.pdf"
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
    raise exception 'armenian_library_needs_library_updates'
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
      'hy',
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

  raise notice 'armenian library: % books added, % already there', v_added, v_kept;
end
$armenian$;
