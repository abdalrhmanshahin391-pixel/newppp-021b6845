-- Library: a Spanish shelf of 30 graded story books (A1 to B2), for learners of Spanish.
--
-- Every text was written for Uzywa: 18 original stories, and 12 retellings or shortened versions of
-- old tales and public-domain classics (Calila e Dimna, don Juan Manuel, Lazarillo de Tormes,
-- Cervantes, Calderon, Samaniego and Iriarte, Irving, Alarcon, Becquer, Galdos, Coloma, and folk
-- tales). The PDFs and covers are files of the site itself
-- (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book opens from
-- «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (all seven
-- are there since the German shelf). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $spanish$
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
    "slug": "es-un-gato-en-la-maleta",
    "title": "Un gato en la maleta",
    "alt_title": "قطة بالشنطة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "لوسيا رايحة بالقطار من مدريد لقادس تزور أختها. شنطتها ثقيلة كتير، وفجأة الشنطة بتحكي: مياو! القطة «كابيتان» نايمة جوّا فوق الفستان الأزرق، وموظفة القطار بدها تذكرة للقطة كمان. قصة خفيفة ومضحكة، فيها كلمات السفر والمحطة والساعة والأواعي، بجمل قصيرة وبالمضارع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-un-gato-en-la-maleta.webp",
    "file_path": "/starter-books/es-un-gato-en-la-maleta.pdf"
  },
  {
    "slug": "es-el-piso-numero-6",
    "title": "El piso número 6",
    "alt_title": "الشقة رقم 6",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "سمير طالب من إربد، وهاد أول يوم إله بإسبانيا. بيطلع عالشقة رقم 9، الباب مفتوح، والسفرة جاهزة، واثنا عشر شخص بيرحبوا فيه. بياكل ثلاث صحون باييا قبل ما يكتشف إنه مش بالشقة الصح! قصة دافية عن أول يوم بالغربة، فيها التعارف والعيلة والأرقام والأسئلة اللي رح تنسألها إنت كمان.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-el-piso-numero-6.webp",
    "file_path": "/starter-books/es-el-piso-numero-6.pdf"
  },
  {
    "slug": "es-la-tortilla-de-marcos",
    "title": "La tortilla de Marcos",
    "alt_title": "عجّة ماركوس",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "ماركوس ما بيعرف يطبخ إلا البيتزا الجاهزة، والليلة جاية تتعشى عنده أم خطيبته، وهي طبّاخة! بدها عجّة بطاطا إسبانية. بس بالبصل ولا بدون بصل؟ هاد السؤال بيقسم الحارة كلها. قصة مضحكة من المطبخ الإسباني، فيها كلمات الأكل والتسوق والأرقام.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-la-tortilla-de-marcos.webp",
    "file_path": "/starter-books/es-la-tortilla-de-marcos.pdf"
  },
  {
    "slug": "es-el-paraguas-amarillo",
    "title": "El paraguas amarillo",
    "alt_title": "الشمسية الصفرا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "بمدينة بلباو الدنيا بتشتي كل يوم. إيريني بتنسى شمسيتها الصفرا بالمقهى، والشمسية بتبلّش رحلة: كل يوم مع حدا جديد، وكل يوم بتعمل إشي حلو. مين رح يرجّعها لصاحبتها؟ قصة لطيفة مرتبة على أيام الأسبوع، فيها الطقس والألوان والأواعي.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-el-paraguas-amarillo.webp",
    "file_path": "/starter-books/es-el-paraguas-amarillo.pdf"
  },
  {
    "slug": "es-dona-rosa-y-el-robot",
    "title": "Doña Rosa y el robot",
    "alt_title": "ستّي روسا والروبوت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "دونيا روسا عمرها تسعة وسبعين سنة وعايشة لحالها بغرناطة. حفيدها بيجيب إلها روبوت بينظف الأرض، وهي بتسميه «مانولو» وبتحكي معه وبتغطيه بالليل. ليوم بيلاقي الباب مفتوح وبيطلع عالشارع! قصة مضحكة وبتدفي القلب، فيها غرف البيت والأثاث والاتجاهات.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-dona-rosa-y-el-robot.webp",
    "file_path": "/starter-books/es-dona-rosa-y-el-robot.pdf"
  },
  {
    "slug": "es-la-guitarra-del-abuelo",
    "title": "La guitarra del abuelo",
    "alt_title": "جيتار سيدي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "هوغو بيساعد أبوه بالراسترو، أشهر سوق شعبي بمدريد. بعشر دقايق بس بيبيع بالغلط جيتار جدّه بعشرين يورو! ولازم يلاقي البنت اللي اشترته بين آلاف الناس. قصة سريعة وحلوة، فيها البيع والشرا والأسعار والأرقام ووصف الناس.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-la-guitarra-del-abuelo.webp",
    "file_path": "/starter-books/es-la-guitarra-del-abuelo.pdf"
  },
  {
    "slug": "es-tomas-no-sabe-bailar",
    "title": "Tomás no sabe bailar",
    "alt_title": "توماس ما بيعرف يرقص",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "توماس موظف بنك ألماني جدّي كتير وعايش بإشبيلية. بيسجل بدورة طبخ، بس بيفتح الباب الغلط، وبيلاقي حاله بنص صف فلامنكو! ومن أدبه ما بيعرف يقول لأ. قصة مضحكة عن غلطة حلوة، فيها أعضاء الجسم واليمين والشمال وأيام الأسبوع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-tomas-no-sabe-bailar.webp",
    "file_path": "/starter-books/es-tomas-no-sabe-bailar.pdf"
  },
  {
    "slug": "es-quien-come-el-queso",
    "title": "¿Quién come el queso?",
    "alt_title": "مين بياكل الجبنة؟",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A1",
    "category": "easy",
    "description": "كل ليلة الجبنة بتنقص من ثلاجة عيلة رويس، وما حدا بيعترف. مارتينا عمرها اثنا عشر سنة وبتفتح تحقيق: دفتر، وطحين عالأرض، وكمين تحت الطاولة مع أخوها ليو. والحرامي؟ ما رح تتوقعه. أول قصة بوليسية إلك بالإسباني، فيها الساعة والروتين اليومي والعيلة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/es-quien-come-el-queso.webp",
    "file_path": "/starter-books/es-quien-come-el-queso.pdf"
  },
  {
    "slug": "es-el-cuaderno-de-viaje-de-nadia",
    "title": "El cuaderno de viaje de Nadia",
    "alt_title": "دفتر سفر ناديا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "easy",
    "description": "ناديا إسبانية ومفكّرة إنها بتعرف الإسباني منيح، لحد ما توصل المكسيك ويحكولها «اركبي الكاميون»! من المكسيك لغواتيمالا وكولومبيا والبيرو وتشيلي والأرجنتين، بكل بلد كلمات جديدة ومواقف مضحكة. أحسن طريقة تعرف فيها الفرق بين إسباني إسبانيا وإسباني أمريكا اللاتينية.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/es-el-cuaderno-de-viaje-de-nadia.webp",
    "file_path": "/starter-books/es-el-cuaderno-de-viaje-de-nadia.pdf"
  },
  {
    "slug": "es-el-perro-azul",
    "title": "El perro azul",
    "alt_title": "الكلب الأزرق",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "mystery",
    "description": "ببلدة صغيرة على البحر، كلب الخباز الأبيض بيصحى يوم الثلاثا لونه أزرق! بيحمّموه، وثاني يوم بيرجع أزرق. فيغا عمرها ثلاثة عشر سنة ودفترها أحمر، وبتقرر تلحقه بالليل. لغز لطيف، وحلّه أجمل من اللغز نفسه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/es-el-perro-azul.webp",
    "file_path": "/starter-books/es-el-perro-azul.pdf"
  },
  {
    "slug": "es-el-barco-de-los-libros",
    "title": "El barco de los libros",
    "alt_title": "مركب الكتب",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "adventure",
    "description": "«لا تورتوغا» مركب قديم وبطيء بيحمل ثلاث آلاف كتاب على نهر بغابات البيرو. بتيجي رسالة عالراديو: القرية الأخيرة غرقت وفي أولاد مرضى. الكابتن إينيس وحفيدها ماتيو لازم يوصلوا، وبدهم مساعدة رجّال ما رجّع كتاب بحياته. مغامرة عن النهر والقراءة والناس اللي بيرجعوا.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/es-el-barco-de-los-libros.webp",
    "file_path": "/starter-books/es-el-barco-de-los-libros.pdf"
  },
  {
    "slug": "es-la-noche-de-las-estatuas",
    "title": "La noche de las estatuas",
    "alt_title": "ليلة التماثيل",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "بليلة وحدة بالسنة تماثيل برشلونة بتقدر تمشي. أبريل بنت بتساعد أبوها بتنظيف التماثيل، وبتلاقي مفتاح من حجر وقع من إيد سيدة الشمسية. قبل طلوع الشمس لازم توصل عند التنين الملوّن وتقنعه، وإلا التماثيل رح تنام للأبد. حكاية خيالية مليانة ضحك وحنان.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/es-la-noche-de-las-estatuas.webp",
    "file_path": "/starter-books/es-la-noche-de-las-estatuas.pdf"
  },
  {
    "slug": "es-una-voz-desde-marte",
    "title": "Una voz desde Marte",
    "alt_title": "صوت من المريخ",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "كانديلا عمرها خمسة عشر سنة، وعندها على السطح أنتين صنعته مع سيدها من أنابيب ومقلاة باييا قديمة. وبليلة من الليالي بتسمع صوت رائدة فضاء ضايعة على المريخ، وما حدا غيرها سامعها. كل جواب بدّه أربعة وعشرين دقيقة ليوصل. خيال علمي مشوّق وبسيط من جزر الكناري.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/es-una-voz-desde-marte.webp",
    "file_path": "/starter-books/es-una-voz-desde-marte.pdf"
  },
  {
    "slug": "es-calila-y-dimna",
    "title": "Calila y Dimna",
    "alt_title": "كليلة ودمنة",
    "author": "según Ibn al-Muqaffa",
    "year": 1251,
    "pages": 12,
    "level": "A2",
    "category": "wisdom",
    "description": "الكتاب اللي بتعرفه من زمان، بس بالإسباني! حكايات «كليلة ودمنة» لابن المقفع ترجموها من العربي للإسباني بطليطلة سنة 1251، وكانت من أوائل كتب القصص بهاي اللغة. ست حكايات قصيرة: الأسد والأرنب، السلحفاة والبطتين، الحمامة المطوّقة، الناسك وجرّة العسل، القرد والسلحفاة. بتعرف القصة، فبتركّز على اللغة.\n\nالنسخة: النص الأصلي ملك عام (1251)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-calila-y-dimna.webp",
    "file_path": "/starter-books/es-calila-y-dimna.pdf"
  },
  {
    "slug": "es-la-ratita-presumida-y-otros-cuentos",
    "title": "La ratita presumida y otros cuentos",
    "alt_title": "الفارة المغرورة وحكايات ثانية",
    "author": "según la tradición popular",
    "year": null,
    "pages": 11,
    "level": "A2",
    "category": "fantasy",
    "description": "أربع حكايات شعبية بيعرفها كل ولد إسباني: الفارة اللي حطت شبرة حمرا على ذنبها وصار الكل بده يتجوزها، ونص الصوص المغرور اللي راح يشوف الملك، وغاربانثيتو اللي قد حبة الحمص، والديك كيريكو اللي وسّخ منقاره قبل العرس. فيها جمل بتتكرر وبتعلّق بالراس لحالها.\n\nالنسخة: النص الأصلي ملك عام (حكايات شعبية)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-la-ratita-presumida-y-otros-cuentos.webp",
    "file_path": "/starter-books/es-la-ratita-presumida-y-otros-cuentos.pdf"
  },
  {
    "slug": "es-fabulas-de-samaniego-e-iriarte",
    "title": "Fábulas de Samaniego e Iriarte",
    "alt_title": "حكايات سامانييغو وإيريارتي",
    "author": "según Samaniego e Iriarte",
    "year": 1781,
    "pages": 12,
    "level": "A2",
    "category": "wisdom",
    "description": "تسع حكايات قصيرة على لسان الحيوانات، بيحفظوها أولاد إسبانيا بالمدرسة: بياعة الحليب، الثعلب والعنب، مين بيعلّق الجرس للقط، الحمار عازف الناي، الأرنبين اللي ضلوا يتجادلوا لحد ما وصلوا الكلاب، والشاي والميرمية. كل حكاية صفحة وحدة وبآخرها حكمة، فبتقدر تقرأ وحدة كل يوم.\n\nالنسخة: النص الأصلي ملك عام (1781–1782)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-fabulas-de-samaniego-e-iriarte.webp",
    "file_path": "/starter-books/es-fabulas-de-samaniego-e-iriarte.pdf"
  },
  {
    "slug": "es-el-raton-perez",
    "title": "El Ratón Pérez",
    "alt_title": "الفار بيريث",
    "author": "según Luis Coloma",
    "year": 1894,
    "pages": 9,
    "level": "A2",
    "category": "fantasy",
    "description": "بإسبانيا ما في جنّية أسنان، في فار اسمه بيريث! الملك الصغير بوبي وقع سنّه، وبالليل بييجي عنده الفار بطاقيته ونظاراته الذهب، وبيحوّله لفار صغير وبياخده برحلة تحت مدريد. وهناك بيشوف الملك إشي بيغيّره للأبد. الحكاية اللي بلّشت منها عادة كل ولد إسباني.\n\nالنسخة: النص الأصلي ملك عام (1894)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-el-raton-perez.webp",
    "file_path": "/starter-books/es-el-raton-perez.pdf"
  },
  {
    "slug": "es-el-conde-lucanor",
    "title": "El conde Lucanor",
    "alt_title": "الكونت لوكانور",
    "author": "según don Juan Manuel",
    "year": 1335,
    "pages": 12,
    "level": "B1",
    "category": "wisdom",
    "description": "كل ما الكونت لوكانور يحتار، مستشاره باترونيو بيجاوبه بحكاية. خمس حكايات من كتاب عمره سبع مية سنة: الملك اللي لبس قماش ما حدا شايفه، الأب والابن والحمار، ساحر طليطلة، وقصة المعتمد بن عبّاد ملك إشبيلية مع اعتماد ويوم الطين. كتير منها أصلها عربي، ورح تحس إنك بتعرفها.\n\nالنسخة: النص الأصلي ملك عام (1335)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-el-conde-lucanor.webp",
    "file_path": "/starter-books/es-el-conde-lucanor.pdf"
  },
  {
    "slug": "es-lazarillo-de-tormes",
    "title": "Lazarillo de Tormes (versión fácil)",
    "alt_title": "لاثاريو دي تورميس (نسخة سهلة)",
    "author": "según el autor anónimo de 1554",
    "year": 1554,
    "pages": 11,
    "level": "B1",
    "category": "classics",
    "description": "لاثارو ولد فقير بيشتغل عند أعمى أذكى من الشيطان، وبعده عند خوري بخيل قافل عالخبز، وبعده عند نبيل جوعان أكثر منه. ومع كل واحد بيتعلم كيف يعيش. أول رواية شطّار بالعالم، مكتوبة سنة 1554، ساخرة وموجعة ومضحكة، وكاتبها لحد اليوم ما حدا بيعرف مين هو.\n\nالنسخة: النص الأصلي ملك عام (1554)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-lazarillo-de-tormes.webp",
    "file_path": "/starter-books/es-lazarillo-de-tormes.pdf"
  },
  {
    "slug": "es-cuentos-de-la-alhambra",
    "title": "Cuentos de la Alhambra",
    "alt_title": "حكايات قصر الحمراء",
    "author": "según Washington Irving",
    "year": 1832,
    "pages": 13,
    "level": "B1",
    "category": "fantasy",
    "description": "سنة 1829 سكن كاتب أمريكي جوّا قصر الحمراء بغرناطة، وسمع حكايات أهله. هون اثنتين من أجملها: المنجّم العربي اللي عمل للملك فارس من برونز بيدلّه على أعدائه، والسقّا الفقير اللي ورث علبة فيها شمعة وورقة بالعربي بتفتح باب الكنز. سحر الأندلس بإسباني سهل.\n\nالنسخة: النص الأصلي ملك عام (1832)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-cuentos-de-la-alhambra.webp",
    "file_path": "/starter-books/es-cuentos-de-la-alhambra.pdf"
  },
  {
    "slug": "es-el-clavo",
    "title": "El clavo (versión fácil)",
    "alt_title": "المسمار (نسخة سهلة)",
    "author": "según Pedro Antonio de Alarcón",
    "year": 1853,
    "pages": 11,
    "level": "B1",
    "category": "mystery",
    "description": "قاضي بيلاقي بمقبرة جمجمة فيها مسمار. مين القاتل؟ وبنفس الوقت هو بيدوّر من سنتين على مرا حبّها واختفت بدون أثر. الخيطين بيلتقوا بقاعة المحكمة بلحظة ما بتنتسى. من أوائل القصص البوليسية بالإسباني، وفيها حب وعدالة وسؤال صعب.\n\nالنسخة: النص الأصلي ملك عام (1853)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-el-clavo.webp",
    "file_path": "/starter-books/es-el-clavo.pdf"
  },
  {
    "slug": "es-el-teatro-vacio",
    "title": "El teatro vacío",
    "alt_title": "المسرح الفاضي",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "gothic",
    "description": "برونو بيشتغل حارس ليلي بمسرح مسكّر من أربعين سنة بمدينة قادس. وكل ليلة، الساعة اثنا عشر بالضبط، حدا بيزقّف بالعتمة. مين اللي قاعد بالمقصورة رقم خمسة؟ وليش صاحبة المسرح ما بتقدر تطلع عليها؟ قصة أشباح هادية، بتخوّف شوي وبتبكّي أكثر.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/es-el-teatro-vacio.webp",
    "file_path": "/starter-books/es-el-teatro-vacio.pdf"
  },
  {
    "slug": "es-el-mapa-de-nudos",
    "title": "El mapa de nudos",
    "alt_title": "خريطة العُقَد",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "adventure",
    "description": "كل اللي ورثته كييا من ستّها حبال قديمة مليانة عُقَد. بس هاي مش حبال عادية: هاي «كيبو»، كتابة الإنكا، وهي خريطة طريق بجبال البيرو. كييا بتعد الخطوات، ورفيقها تيو بيخاف من المرتفعات ومن الكلاب، وفي حدا لاحقهم. مغامرة ذكية آخرها كنز مش ذهب.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/es-el-mapa-de-nudos.webp",
    "file_path": "/starter-books/es-el-mapa-de-nudos.pdf"
  },
  {
    "slug": "es-numero-equivocado",
    "title": "Número equivocado",
    "alt_title": "رقم غلط",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "easy",
    "description": "رجّال كبير بيتصل ببنته بعد ست سنين زعل عشان يخبّرها إن شجرة الليمون زهّرت، بس بيغلط برقم واحد، وبترد عليه كلارا. وثاني ليلة بيتصل كمان، وهالمرة مش بالغلط. قصة عن الوحدة والصلح وصداقة بلّشت بالصدفة، وكلها حوارات من الحياة اليومية.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/es-numero-equivocado.webp",
    "file_path": "/starter-books/es-numero-equivocado.pdf"
  },
  {
    "slug": "es-la-jugada-numero-doce",
    "title": "La jugada número doce",
    "alt_title": "النقلة رقم 12",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "mystery",
    "description": "المفتشة ريميديوس تقاعدت من ثلاث شهور وزهقت. ساعي البريد بيجيب إلها بطاقة ما فيها إلا نقلة شطرنج، ومستحيلة كمان! صاحبها بيلعب بالبريد من عشرين سنة، وصارله أسبوع مختفي. لغز بوليسي نظيف وذكي، وبتقدر تحلّه قبل المفتشة إذا ركّزت.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى B1.",
    "cover_path": "/book-covers/es-la-jugada-numero-doce.webp",
    "file_path": "/starter-books/es-la-jugada-numero-doce.pdf"
  },
  {
    "slug": "es-don-quijote-de-la-mancha",
    "title": "Don Quijote de la Mancha (versión fácil)",
    "alt_title": "دون كيشوت (نسخة سهلة)",
    "author": "según Miguel de Cervantes",
    "year": 1605,
    "pages": 16,
    "level": "B2",
    "category": "classics",
    "description": "أشهر رواية بالإسباني وأول رواية حديثة بالعالم: رجّال قرأ كتب فرسان لحد ما طار عقله، فلبس درع جدوده وطلع يصلّح الدنيا، ومعه سانشو على حماره. طواحين الهوا، الأسود، حُكم سانشو للجزيرة، وآخر معركة على شط برشلونة. الحكاية كاملة من أول صفحة لآخرها، بلغة أسهل وبجمل ثيربانتس المشهورة.\n\nالنسخة: النص الأصلي ملك عام (1605 و1615)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-don-quijote-de-la-mancha.webp",
    "file_path": "/starter-books/es-don-quijote-de-la-mancha.pdf"
  },
  {
    "slug": "es-leyendas-de-becquer",
    "title": "Leyendas de Bécquer",
    "alt_title": "أساطير بيكير",
    "author": "según Gustavo Adolfo Bécquer",
    "year": 1861,
    "pages": 12,
    "level": "B2",
    "category": "gothic",
    "description": "ثلاث أساطير من أشهر ما كتب شاعر الرومانسية الإسباني: «جبل الأرواح» وشبرة زرقا ضاعت بليلة الأموات، «العيون الخضر» والمرا اللي ساكنة بقاع النبع، و«شعاع القمر» والشب اللي قضى عمره يركض ورا خيال. نص قريب من الأصل ومختصر، بيخوّف وبيسحر، لمستوى B2.\n\nالنسخة: النص الأصلي ملك عام (1861–1862)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-leyendas-de-becquer.webp",
    "file_path": "/starter-books/es-leyendas-de-becquer.pdf"
  },
  {
    "slug": "es-la-vida-es-sueno",
    "title": "La vida es sueño (contada en prosa)",
    "alt_title": "الحياة حلم (محكية نثراً)",
    "author": "según Pedro Calderón de la Barca",
    "year": 1635,
    "pages": 14,
    "level": "B2",
    "category": "classics",
    "description": "أمير انحبس ببرج من يوم ما انولد، لأن النجوم حكت إنه رح يصير طاغية. بيوم بيصحى بقصر وتاج على راسه، وبعده بيصحى بالسجن مرة ثانية. شو كان حلم وشو كان حقيقة؟ أشهر مسرحية بالإسباني، محكية كقصة، مع المونولوج المعروف: «ما الحياة؟».\n\nالنسخة: النص الأصلي ملك عام (1635)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-la-vida-es-sueno.webp",
    "file_path": "/starter-books/es-la-vida-es-sueno.pdf"
  },
  {
    "slug": "es-marianela",
    "title": "Marianela (versión fácil)",
    "alt_title": "ماريانيلا (نسخة سهلة)",
    "author": "según Benito Pérez Galdós",
    "year": 1878,
    "pages": 13,
    "level": "B2",
    "category": "classics",
    "description": "ماريانيلا بنت فقيرة ويتيمة، وهي عيون بابلو الأعمى: كل يوم بتوصفله السما والورد، وهو متأكد إنها أجمل بنت بالدنيا. لحد ما بييجي دكتور بيقدر يرجّعله نظره. رواية غالدوس عن الجمال والحب وشو يعني إنك تشوف، من أكثر القصص اللي بتوجّع القلب بالأدب الإسباني.\n\nالنسخة: النص الأصلي ملك عام (1878)، وهاي إعادة سرد جديدة وأسهل مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/es-marianela.webp",
    "file_path": "/starter-books/es-marianela.pdf"
  },
  {
    "slug": "es-la-traductora-de-silencios",
    "title": "La traductora de silencios",
    "alt_title": "مترجمة الصمت",
    "author": "Uzywa",
    "year": 2026,
    "pages": 13,
    "level": "B2",
    "category": "fantasy",
    "description": "أمبارو مترجمة بمدينة مونتيفيديو، بس مش بتترجم الكلام: بتترجم اللي الناس بيسكتوا عنه. بيوم بييجي عندها فنّي صوت قديم بالراديو ومعه إحدى عشر ساعة تسجيل كلها ناس ساكتة، وبينهم رقم مية وثلاثة وأربعين. حكاية خيالية هادية عن اللي ما انحكى بوقته، وعن كلمة بتوصل متأخرة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بإسباني مبسّط بمستوى B2.",
    "cover_path": "/book-covers/es-la-traductora-de-silencios.webp",
    "file_path": "/starter-books/es-la-traductora-de-silencios.pdf"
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
    raise exception 'spanish_library_needs_library_updates'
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
      'es',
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

  raise notice 'spanish library: % books added, % already there', v_added, v_kept;
end
$spanish$;
