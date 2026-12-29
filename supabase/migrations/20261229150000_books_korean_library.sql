-- Library: a Korean shelf of 30 graded story books (A1 to B2), for learners of Korean.
--
-- Every text was prepared for Uzywa, in standard Korean: 18 original stories, and 12 retellings or
-- shortened versions of old tales and public-domain classics (folk tales, pansori tales, Heo Gyun,
-- Park Jiwon, Bang Jeonghwan, Hyeon Jingeon, Kim Yujeong, Yi Hyoseok). The PDFs and covers are
-- files of the site itself (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so
-- a book opens from «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (all seven
-- are there since the German shelf). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $korean$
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
    "slug": "ko-tteokbokki",
    "title": "하나도 안 매워요!",
    "alt_title": "مش حرّة أبداً!",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "عمر طالب أردني بسيول، وبيدخل دكانة صغيرة كل شي فيها أحمر. الختيارة صاحبة المحل بتحلف إنو الأكل «مش حرّ أبداً»، وبعد ثلاث ثواني بيصير وجهه أحمر من الكراسي! والأغرب إنو بعد أسبوع بيشتاق للحرّ. قصة بتضحّك فيها كلمات الأكل والألوان والأيام، وكيف تطلب بمطعم كوري.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-tteokbokki.webp",
    "file_path": "/starter-books/ko-tteokbokki.pdf"
  },
  {
    "slug": "ko-halmeoni-gimjang",
    "title": "할머니의 김장",
    "alt_title": "يوم الكيمتشي عند تيتا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "A1",
    "category": "easy",
    "description": "مية ملفوفة بالحوش، والعيلة كلها عند تيتا عشان يعملوا كيمتشي الشتا. جيوو عمره تسع سنين وشغلته أهم شغلة: يذوق! بس لعبة بنت خالته، دمية من ورق الملفوف، بتختفي جوّا واحد من عشرين مرطبان. قصة عيلة دافية فيها الأعداد وكلمات المطبخ وأفراد العيلة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-halmeoni-gimjang.webp",
    "file_path": "/starter-books/ko-halmeoni-gimjang.pdf"
  },
  {
    "slug": "ko-jihacheol-2hoseon",
    "title": "지하철 2호선",
    "alt_title": "مترو الخط الثاني",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "سارة بتغفى خمس دقايق بالمترو، وبتصحى بعد ساعة ونص بنفس المحطة، لأنه الخط الثاني بسيول دائرة! جنبها ختيار بيلف نفس اللفة كل يوم الصبح بدون ما ينزل بأي محطة. ليش؟ الجواب عند النهر، وبيخليك تشوف الطريق اليومي بعين جديدة. فيها كلمات المواصلات والساعة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-jihacheol-2hoseon.webp",
    "file_path": "/starter-books/ko-jihacheol-2hoseon.pdf"
  },
  {
    "slug": "ko-cheotnun-bungeoppang",
    "title": "첫눈과 붕어빵",
    "alt_title": "أول ثلجة وخبز السمكة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "أول ثلجة بالسنة، ومع جونهو ألف وون بس، بتجيب ثلاث حبات من خبز محشي على شكل سمكة. بتاكله من الراس ولا من الذنب؟ حبة لأخته، وحبة لختيارة بردانة على موقف الباص، ومن هون بتبلش الحكاية. قصة حلوة عن اللطف الصغير، فيها كلمات الفصول والطقس والشراء.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-cheotnun-bungeoppang.webp",
    "file_path": "/starter-books/ko-cheotnun-bungeoppang.pdf"
  },
  {
    "slug": "ko-jeju-dolhareubang",
    "title": "제주도 돌 할아버지",
    "alt_title": "الجد الحجري بجزيرة جيجو",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "يونا عمرها سبع سنين، وأول مرة بتزور جزيرة جيجو. قدام الفندق تمثال حجر كبير بعيون مدورة، بتسلّم عليه كأنه جدها. الهوا بيخطف طاقيتها الصفرا، والجد الحجري «بيتطلع» على الشمال. مين اللي لابس الطاقية هلأ؟ قصة خفيفة فيها كلمات الأماكن والاتجاهات والطبيعة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-jeju-dolhareubang.webp",
    "file_path": "/starter-books/ko-jeju-dolhareubang.pdf"
  },
  {
    "slug": "ko-cheot-pyeonji",
    "title": "첫 번째 편지",
    "alt_title": "أول رسالة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "كريم طباخ مغربي ساكن عند ختيارة بمدينة بوسان، وكل يوم الصبح بتعطيه شوربة. بدّه يشكرها، فبيتعلم الحروف الكورية من بنت الجيران وبيكتب أول رسالة بحياته. حرف واحد غلط، وفجأة صار بدّه «ياكل الغرفة» وبيحب «دبّها»! قصة مضحكة وحنونة بتورجيك كيف الحرف بيغيّر المعنى.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-cheot-pyeonji.webp",
    "file_path": "/starter-books/ko-cheot-pyeonji.pdf"
  },
  {
    "slug": "ko-gangaji-dubu",
    "title": "강아지 두부",
    "alt_title": "جرو اسمه توفو",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "مينهو سمّى جروه الأبيض «دوبو»، يعني توفو. الاسم حلو، لحد ما ضاع الجرو بالسوق وصار مينهو يصرخ: «دوبو! وين دوبو؟» والبياعين كلهم بيدلّوه على دكانة التوفو! قصة بتضحّك من أول صفحة، فيها كلمات السوق والحيوانات والحياة اليومية.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-gangaji-dubu.webp",
    "file_path": "/starter-books/ko-gangaji-dubu.pdf"
  },
  {
    "slug": "ko-chuseok-boreumdal",
    "title": "추석 보름달",
    "alt_title": "قمر عيد تشوسوك",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "عيد تشوسوك قرّب، والعيلة كلها بتجتمع، بس ماما سويون ممرضة بألمانيا وما بتقدر تيجي. سويون بتعمل ثلاث كعكات مدورة بدل نص القمر، وبتطلب من القمر طلب. وبعد أسبوع بتوصل رسالة. قصة رقيقة عن العيد والشوق، فيها كلمات التواريخ والعيلة والأكل.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A1.",
    "cover_path": "/book-covers/ko-chuseok-boreumdal.webp",
    "file_path": "/starter-books/ko-chuseok-boreumdal.pdf"
  },
  {
    "slug": "ko-902ho-taekbae",
    "title": "902호의 택배",
    "alt_title": "طرد للشقة 902",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "mystery",
    "description": "كل يوم جمعة بيوصل طرد للشقة 902، بس العمارة ثمن طوابق وبس! سورا عمرها 12 سنة ومعها دفتر تحرّي، وصاحبها هيونو معه شيبس صوته عالي. الطرد خفيف، وبيخشخش، وريحته تراب. وين بيروح بالليل؟ لغز لطيف وراه سر أخضر، بيمرّنك على السؤال والوصف والماضي.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A2.",
    "cover_path": "/book-covers/ko-902ho-taekbae.webp",
    "file_path": "/starter-books/ko-902ho-taekbae.pdf"
  },
  {
    "slug": "ko-haenyeo-halmeoni",
    "title": "해녀 할머니와 바다",
    "alt_title": "تيتا الغوّاصة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "بجزيرة جيجو ستّات كبار بيغوصوا بالبحر بدون أكسجين، وتيتا ميري وحدة منهم وعمرها 72 سنة. بس ميري نفسها بتخاف من المي! بتبلش بطشت غسيل، ثانية ورا ثانية، لحد اليوم اللي بيعلق فيه دلفين صغير بشبكة. مغامرة حلوة عن الخوف والنَّفَس، مبنية على تقليد حقيقي.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A2.",
    "cover_path": "/book-covers/ko-haenyeo-halmeoni.webp",
    "file_path": "/starter-books/ko-haenyeo-halmeoni.pdf"
  },
  {
    "slug": "ko-dokkaebi-sijang",
    "title": "도깨비 시장",
    "alt_title": "سوق العفاريت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "أونهو نقل على مدرسة جديدة ونسي كيف يضحك. بليلة مطر بيدخل زقاق غلط، وبيلاقي سوق بينوّر أزرق وبياعينه عفاريت بقرون. وهون ما حدا بياخد مصاري: كل شي سعره ضحكة، بشرط تكون من القلب! خيال كوري مليان نكت، عن الوحدة وكيف بتبلش الصداقة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A2.",
    "cover_path": "/book-covers/ko-dokkaebi-sijang.webp",
    "file_path": "/starter-books/ko-dokkaebi-sijang.pdf"
  },
  {
    "slug": "ko-busan-gicha",
    "title": "부산행 기차",
    "alt_title": "قطار بوسان",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "easy",
    "description": "لينا طالبة لبنانية رايحة على بوسان لأول مرة، وبمحلها جنب الشباك قاعدة ختيارة بمعطف أحمر، حاضنة صندوق أبيض وبتحكي معه! «شايف؟ هاد نهر الهان.» شو في بالصندوق؟ رحلة قطار كاملة من سيول للبحر، مع بيض مسلوق وقصة حب من سنة 1972. فيها كلمات السفر والذكريات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A2.",
    "cover_path": "/book-covers/ko-busan-gicha.webp",
    "file_path": "/starter-books/ko-busan-gicha.pdf"
  },
  {
    "slug": "ko-halabeoji-huin-tti",
    "title": "할아버지의 흰 띠",
    "alt_title": "حزام جدّو الأبيض",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "easy",
    "description": "طالب التايكواندو الجديد شعره أبيض وحزامه أبيض وعمره 68 سنة! يوجين عمرها عشر سنين وحزامها أحمر، وشايفة الموضوع بيضحّك، لحد ما يصير يناديها «أستاذتي» ويجي كل يوم قبل الكل. قصة بتشجعك تبلش أي شي متأخر، لأنه الثلاث سنين رايحة رايحة. فيها كلمات الرياضة والجسم.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى A2.",
    "cover_path": "/book-covers/ko-halabeoji-huin-tti.webp",
    "file_path": "/starter-books/ko-halabeoji-huin-tti.pdf"
  },
  {
    "slug": "ko-hae-wa-dal",
    "title": "해와 달이 된 오누이",
    "alt_title": "الأخوين اللي صاروا شمس وقمر",
    "author": "한국 옛이야기",
    "year": null,
    "pages": 9,
    "level": "A2",
    "category": "fantasy",
    "description": "«أعطيني كعكة وما باكلك!» أشهر جملة بالحكايات الكورية، بيقولها نمر واقف على كل تلة. النمر بيلبس أواعي الأم وبيدق باب الأولاد، وهمّ بيهربوا على الشجرة، وبعدين على السما. حكاية بتخوّف شوي وبتضحّك، وبتشرحلك ليش ما بتقدر تتطلع بالشمس.\n\nالنسخة: النص الأصلي ملك عام (حكاية شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-hae-wa-dal.webp",
    "file_path": "/starter-books/ko-hae-wa-dal.pdf"
  },
  {
    "slug": "ko-horangi-wa-gotgam",
    "title": "호랑이와 곶감",
    "alt_title": "النمر وحبة الكاكا",
    "author": "한국 옛이야기 모음",
    "year": null,
    "pages": 12,
    "level": "A2",
    "category": "wisdom",
    "description": "نمر جوعان بيسمع إم بتسكّت ابنها: لا الدب بيخوّفه ولا النمر، بس لما قالت «كاكا مجففة!» سكت فوراً. فالنمر قرر إنو الكاكا أرعب وحش بالدنيا! ومعها أرنب بيعمل حاله غبي عشان ينقذ مسافر، وفأس وقع بالمي. ثلاث حكايات قصيرة عن الذكاء والصدق.\n\nالنسخة: النص الأصلي ملك عام (حكايات شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-horangi-wa-gotgam.webp",
    "file_path": "/starter-books/ko-horangi-wa-gotgam.pdf"
  },
  {
    "slug": "ko-heungbu-nolbu",
    "title": "흥부와 놀부",
    "alt_title": "هونغبو ونولبو",
    "author": "판소리 「흥부가」 원작",
    "year": null,
    "pages": 10,
    "level": "A2",
    "category": "wisdom",
    "description": "أخين: واحد طمّاع بيرقص قدام البيوت المحروقة، وواحد طيب عنده 25 ولد لابسين بطانية وحدة. الطيب بيجبّر رجل سنونوة، فبترجعله ببزرة قرع جواتها كنوز. والطمّاع بيكسر رجل سنونوة بإيده عشان يصير غني زيه! أشهر حكاية كورية عن الطمع، ونهايتها ريحتها مش حلوة.\n\nالنسخة: النص الأصلي ملك عام (حكاية بانسوري من القرن الـ18 تقريباً)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-heungbu-nolbu.webp",
    "file_path": "/starter-books/ko-heungbu-nolbu.pdf"
  },
  {
    "slug": "ko-tokki-wa-jara",
    "title": "토끼와 자라",
    "alt_title": "الأرنب والسلحفاة بقصر البحر",
    "author": "판소리 「수궁가」 원작",
    "year": null,
    "pages": 12,
    "level": "A2",
    "category": "adventure",
    "description": "ملك البحر مريض ودواه كبد أرنب، والسلحفاة البطيئة هي الوحيدة اللي بتتطوع تطلع على البر. بتضحك على الأرنب وبتجيبه على القصر، والأرنب لازم ينقذ حاله بكذبة ما خطرت على بال حدا: «كبدي؟ تركته بالبيت!» حكاية ذكية ومضحكة، ونهايتها هون ألطف من الأصل.\n\nالنسخة: النص الأصلي ملك عام (حكاية بانسوري قديمة)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-tokki-wa-jara.webp",
    "file_path": "/starter-books/ko-tokki-wa-jara.pdf"
  },
  {
    "slug": "ko-setakso-paran-koteu",
    "title": "세탁소의 파란 코트",
    "alt_title": "المعطف الأزرق بالمصبغة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "mystery",
    "description": "بآخر المصبغة معطف أزرق صار له عشر سنين مستني صاحبته، وجدّ يونجي بيغسله كل سنة من جديد. بجيبته ورقة: «إذا ثلّجت بكرا بيجي، وإذا ما ثلّجت انساني». حفيده يونجي بيلحق القصة زر ورا زر. لغز رومنسي هادي، بكوري طبيعي قريب من الروايات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ko-setakso-paran-koteu.webp",
    "file_path": "/starter-books/ko-setakso-paran-koteu.pdf"
  },
  {
    "slug": "ko-pyegyo-piano",
    "title": "폐교의 피아노",
    "alt_title": "بيانو المدرسة المهجورة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "gothic",
    "description": "مينسو شغلها تسجّل أصوات الأماكن المهجورة. بمدرسة مسكّرة من 12 سنة، الساعة ثنتين بالليل، بيانو بيعزف لحاله أغنية أطفال وبيغلط كل مرة بنفس النوتة. على المفاتيح ما في غبار، وعلى الأرض ما في ولا أثر رجل. قصة أشباح بتخوّف بالأول، وبتبكّيك بآخرها.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ko-pyegyo-piano.webp",
    "file_path": "/starter-books/ko-pyegyo-piano.pdf"
  },
  {
    "slug": "ko-hasukjip-saramdeul",
    "title": "하숙집 사람들",
    "alt_title": "أهل السكن",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "easy",
    "description": "خالد طالب ماجستير من عمّان، ساكن بسيول ببيت فيه خمس غرف وخمس غربا بياكلوا على نفس الطاولة وما بيحكوا مع بعض. صاحبة البيت بتدخل المستشفى، والثلاجة بتفضى، وبعدين خالد بيلاقي دفترها السري عن كل واحد فيهم. قصة عن الغربة والأكل، وعن سؤال كوري واحد: أكلت؟\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ko-hasukjip-saramdeul.webp",
    "file_path": "/starter-books/ko-hasukjip-saramdeul.pdf"
  },
  {
    "slug": "ko-nun-sok-baljaguk",
    "title": "눈 속의 발자국",
    "alt_title": "آثار بالثلج",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "B1",
    "category": "adventure",
    "description": "على جبل مثلج، هانول وأبوها حارس الغابة بيلاقوا أثر رجل أكبر من كف الإيد. نمر؟ بس النمور اختفت من هون من مية سنة! بيلحقوا الأثر، وبتيجي عاصفة ثلج بتمحي كل شي، إلا أثر جديد قدامهم. مغامرة بتحبس النَّفَس عن الطبيعة وعن الأسرار اللي لازم تنحفظ.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى B1.",
    "cover_path": "/book-covers/ko-nun-sok-baljaguk.webp",
    "file_path": "/starter-books/ko-nun-sok-baljaguk.pdf"
  },
  {
    "slug": "ko-simcheong",
    "title": "심청 이야기",
    "alt_title": "حكاية شيم تشونغ",
    "author": "판소리 「심청가」 원작",
    "year": null,
    "pages": 10,
    "level": "B1",
    "category": "fantasy",
    "description": "أب أعمى ربّى بنته لحاله، ووعد بثلاثمية كيس رز ما معه منهم ولا حبة، بس عشان يشوف وجهها مرة. شيم تشونغ بتبيع حالها لبحّارة بدهم يرضوا ملك البحر. وتحت الموج، القصة ما بتخلص. من أكثر الحكايات اللي بيبكوا عليها الكوريين، عن الوفا بين البنت وأبوها.\n\nالنسخة: النص الأصلي ملك عام (حكاية بانسوري قديمة)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-simcheong.webp",
    "file_path": "/starter-books/ko-simcheong.pdf"
  },
  {
    "slug": "ko-janghwa-hongnyeon",
    "title": "장화와 홍련",
    "alt_title": "جانغهوا وهونغريون",
    "author": "고전 소설 「장화홍련전」 원작",
    "year": null,
    "pages": 9,
    "level": "B1",
    "category": "gothic",
    "description": "كل حاكم جديد بيوصل على البلدة بيموت من أول ليلة، وما على جسمه ولا جرح. لحد ما يجي واحد ما بيهرب من الشبح، وبيقله: «اقعدي، سامعك». وراه أختين وظلم وبحيرة سودا. أشهر قصة رعب كورية قديمة، والمخيف فيها الناس مش الأشباح.\n\nالنسخة: النص الأصلي ملك عام (رواية كورية قديمة)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-janghwa-hongnyeon.webp",
    "file_path": "/starter-books/ko-janghwa-hongnyeon.pdf"
  },
  {
    "slug": "ko-hong-gildong",
    "title": "홍길동 이야기",
    "alt_title": "هونغ غيلدونغ",
    "author": "허균 원작",
    "year": null,
    "pages": 11,
    "level": "B1",
    "category": "adventure",
    "description": "ممنوع ينادي أبوه «يابا» لأنه إمه خادمة، مع إنه أذكى ولد بالبيت. بيترك البيت، وبيصير زعيم حرامية بيسرقوا من الظالمين وبيرجّعوا للفقرا، وبيعمل من القش سبع نسخ منه! روبن هود الكوري، بأول رواية مشهورة انكتبت بالحروف الكورية، عن العدل والكرامة.\n\nالنسخة: النص الأصلي ملك عام (رواية من عهد جوسون)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-hong-gildong.webp",
    "file_path": "/starter-books/ko-hong-gildong.pdf"
  },
  {
    "slug": "ko-mannyeon-syeocheu",
    "title": "만년 셔츠",
    "alt_title": "القميص الأبدي",
    "author": "방정환 원작",
    "year": 1927,
    "pages": 10,
    "level": "B1",
    "category": "classics",
    "description": "تشانغنام أفقر ولد بالصف وأكثر واحد بيضحّكهم. بحصة الرياضة، بعز البرد، الأستاذ بيأمر الكل يشلحوا الجاكيتات، فبيسأل: «بيصير بالقميص الأبدي؟» يعني جلده! ورا النكتة قصة إم وحريق وكذبة بيضا. من أحلى قصص أبو أدب الأطفال بكوريا، وبتمسك القلب.\n\nالنسخة: النص الأصلي ملك عام (1927)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-mannyeon-syeocheu.webp",
    "file_path": "/starter-books/ko-mannyeon-syeocheu.pdf"
  },
  {
    "slug": "ko-unsu-joeun-nal",
    "title": "운수 좋은 날",
    "alt_title": "يوم الحظ",
    "author": "현진건 원작",
    "year": 1924,
    "pages": 12,
    "level": "B2",
    "category": "classics",
    "description": "سيول، عشرينات القرن الماضي. كيم بيجرّ عربة ركّاب، وصار له عشر أيام بدون ولا قرش، واليوم الزباين ورا بعض! بس مرته المريضة قالتله الصبح: «لا تطلع اليوم». وكل ما زاد الحظ، زاد خوفه يرجع على البيت. من أقوى القصص القصيرة بالأدب الكوري، وعنوانها أمرّ سخرية فيها.\n\nالنسخة: النص الأصلي ملك عام (1924)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-unsu-joeun-nal.webp",
    "file_path": "/starter-books/ko-unsu-joeun-nal.pdf"
  },
  {
    "slug": "ko-geum-ttaneun-kongbat",
    "title": "금 따는 콩밭",
    "alt_title": "حقل الدهب",
    "author": "김유정 원작",
    "year": 1935,
    "pages": 11,
    "level": "B2",
    "category": "classics",
    "description": "يونغشيك أشطر فلاح بالقرية، وحقل الفول عنده أحلى موسم. بيجي واحد لسانه حلو وبيقنعه إنو تحت الفول في عرق دهب. فبيحفر، وبيحفر، والحقل بيصير قبور. كوميديا سودا عن الفقر والأمل، وآخر جملة فيها بتغيّر كل شي. لكاتب كوري مات شاب وترك قصص ما بتموت.\n\nالنسخة: النص الأصلي ملك عام (1935)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-geum-ttaneun-kongbat.webp",
    "file_path": "/starter-books/ko-geum-ttaneun-kongbat.pdf"
  },
  {
    "slug": "ko-memilkkot-pil-muryeop",
    "title": "메밀꽃 필 무렵",
    "alt_title": "لما يزهّر الحنطة السودا",
    "author": "이효석 원작",
    "year": 1936,
    "pages": 13,
    "level": "B2",
    "category": "classics",
    "description": "ثلاث بياعين متجولين بيمشوا بالليل من سوق لسوق، والقمر مكمّل، وزهر الحنطة السودا على الجبل «زي ملح مرشوش». الكبير فيهم بيعيد قصة ليلة وحدة صارت قبل عشرين سنة، والشاب بيحكي عن أبوه اللي ما بيعرفه. من أجمل ما انكتب بالكوري، وسرّه مخبّى بإيد شمال.\n\nالنسخة: النص الأصلي ملك عام (1936)، وهاي نسخة مختصرة ومبسّطة مجهّزة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-memilkkot-pil-muryeop.webp",
    "file_path": "/starter-books/ko-memilkkot-pil-muryeop.pdf"
  },
  {
    "slug": "ko-heosaengjeon",
    "title": "허생 이야기",
    "alt_title": "حكاية هوسينغ",
    "author": "박지원 원작",
    "year": 1780,
    "pages": 13,
    "level": "B2",
    "category": "wisdom",
    "description": "مرته قالتله: «سبع سنين كتب، وما تعلمت إلا جملة: كيف بدي أعمل؟» فسكّر الكتاب وطلع. استدان مبلغ خيالي من أغنى زلمة بسيول بدون ما يحكيله اسمه، واشترى كل فواكه البلد! قصة ذكية من القرن الـ18 عن المصاري والسلطة، وكأنها مكتوبة عن اليوم.\n\nالنسخة: النص الأصلي ملك عام (حوالي 1780)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/ko-heosaengjeon.webp",
    "file_path": "/starter-books/ko-heosaengjeon.pdf"
  },
  {
    "slug": "ko-4cheung-beoteun",
    "title": "4층 버튼",
    "alt_title": "زر الطابق الرابع",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B2",
    "category": "fantasy",
    "description": "بكثير عمارات كورية ما في طابق رابع: مكتوب بداله F، لأنه لفظ رقم 4 بيشبه كلمة الموت. دويون حارس ليلي، وبليلة بيلاقي الزر رجع 4. الباب بيفتح على دائرة قديمة بتحفظ الكلام اللي ما انحكى، والمكالمات اللي ما حدا رد عليها. خيال هادي وعميق عن الفقد وعن كلمة بتأجلها.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بكوري مبسّط بمستوى B2.",
    "cover_path": "/book-covers/ko-4cheung-beoteun.webp",
    "file_path": "/starter-books/ko-4cheung-beoteun.pdf"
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
    raise exception 'korean_library_needs_library_updates'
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
      'ko',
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

  raise notice 'korean library: % books added, % already there', v_added, v_kept;
end
$korean$;
