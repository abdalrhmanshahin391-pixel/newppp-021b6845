-- Library: a shelf of German medical books («كتب طبية ألمانية»), for learning medical German.
--
-- 37 books from German Wikibooks, the free library (de.wikibooks.org), under Creative
-- Commons BY-SA 4.0, which allows sharing them, also on a site with paid plans. Each PDF opens
-- with a page on its source, licence and changes, and ends with the exact version of every
-- chapter; each description names the source and licence. The PDFs and covers are files of the
-- site itself (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book
-- opens from «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and the category is reused when its Arabic or English name exists.
-- Needs the library updates (status, import key) from before. Nothing runs on a timer.

do $germanmed$
declare
  v_cats  jsonb := $json$[
  {
    "key": "medical",
    "name_ar": "كتب طبية ألمانية",
    "name_en": "German Medical Books",
    "color": "teal",
    "icon": "flask"
  }
]$json$::jsonb;
  v_books jsonb := $json$[
  {
    "slug": "de-med-wikijunior-medizin",
    "title": "Wikijunior Medizin",
    "alt_title": "ويكي جونيور: الطب للصغار",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 157,
    "level": "B1",
    "category": "medical",
    "description": "كتاب طب مكتوب للأولاد بلغة سهلة: كيف بيشتغل جسمنا، القلب والدم والعظام والأسنان، ليش بنمرض وكيف بنصير أحسن. أحلى بداية لكلمات الجسم والصحة بالألماني، لأن الجمل قصيرة والشرح بسيط.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-wikijunior-medizin.webp",
    "file_path": "/starter-books/de-med-wikijunior-medizin.pdf"
  },
  {
    "slug": "de-med-medizinische-abkuerzungen",
    "title": "Medizinische Abkürzungen",
    "alt_title": "الاختصارات الطبية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 38,
    "level": "B2",
    "category": "medical",
    "description": "قاموس للاختصارات اللي بتشوفها بالمستشفى وبالتقارير الطبية الألمانية، مرتّب حسب الحروف من A لـ Z، وكل اختصار جنبه معناه الكامل بالألماني. مرجع سريع بتحتاجه وانت بتقرا ملف مريض أو بتحضّر للامتحان.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-medizinische-abkuerzungen.webp",
    "file_path": "/starter-books/de-med-medizinische-abkuerzungen.pdf"
  },
  {
    "slug": "de-med-anamnese-und-klinische-untersuchung",
    "title": "Anamnese und klinische Untersuchung",
    "alt_title": "أخذ السيرة المرضية والفحص السريري",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 26,
    "level": "B2",
    "category": "medical",
    "description": "كيف بتسأل المريض عن شكواه وتاريخه المرضي، وكيف بتفحصه من الراس لأصابع الرجلين: القلب والرئة والبطن والأعصاب. فيه الأسئلة نفسها اللي بيستعملها الدكتور بالألماني، فبيفيدك كثير للمحادثة مع المرضى.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-anamnese-und-klinische-untersuchung.webp",
    "file_path": "/starter-books/de-med-anamnese-und-klinische-untersuchung.pdf"
  },
  {
    "slug": "de-med-erste-hilfe",
    "title": "Erste Hilfe",
    "alt_title": "الإسعافات الأولية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 129,
    "level": "B2",
    "category": "medical",
    "description": "كتاب شامل عن الإسعاف الأولي: كيف تتصرف بحالة طوارئ، الإنعاش، النزيف، الحروق، الجلطة، الكسور، وكيف تطلب الإسعاف. لغته واضحة وكلماته بتلزم كل حدا عايش بألمانيا، مش بس الكادر الطبي.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-erste-hilfe.webp",
    "file_path": "/starter-books/de-med-erste-hilfe.pdf"
  },
  {
    "slug": "de-med-erste-hilfe-im-gelaende",
    "title": "Erste Hilfe im Gelände",
    "alt_title": "الإسعاف الأولي بالبرّية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 32,
    "level": "B2",
    "category": "medical",
    "description": "الإسعاف الأولي لما تكون بعيد عن المستشفى: بالجبل أو بالرحلات. انخفاض حرارة الجسم، الجروح، لدغات الحشرات، وكيف تدبّر حالك لحد ما توصل المساعدة. كتاب قصير وعملي.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-erste-hilfe-im-gelaende.webp",
    "file_path": "/starter-books/de-med-erste-hilfe-im-gelaende.pdf"
  },
  {
    "slug": "de-med-first-responder",
    "title": "First Responder",
    "alt_title": "المستجيب الأول",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 69,
    "level": "B2",
    "category": "medical",
    "description": "دليل للمتطوعين اللي بيوصلوا لمكان الحادث قبل الإسعاف: الاستدعاء، الوصول، تقييم المريض، الإنعاش، والتعامل مع الأطفال. فيه لغة الطوارئ والتواصل مع فريق الإسعاف بالألماني.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-first-responder.webp",
    "file_path": "/starter-books/de-med-first-responder.pdf"
  },
  {
    "slug": "de-med-der-medicus-ein-ratgeber-fuer-die-hausapotheke",
    "title": "Der Medicus - Ein Ratgeber für die Hausapotheke",
    "alt_title": "دليل صيدلية البيت",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 82,
    "level": "B2",
    "category": "medical",
    "description": "دليل لصيدلية البيت والأمراض اليومية: الرشح، الصداع، مشاكل الهضم، الجلد وغيرها، وكيف بيتعامل معها الناس بالبيت. كلماته من الحياة اليومية فبيفيد للكلام مع الصيدلي. (فيه آراء بالطب البديل، اقراه للغة مش للعلاج.)\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-der-medicus-ein-ratgeber-fuer-die-hausapotheke.webp",
    "file_path": "/starter-books/de-med-der-medicus-ein-ratgeber-fuer-die-hausapotheke.pdf"
  },
  {
    "slug": "de-med-babybuch",
    "title": "Babybuch",
    "alt_title": "كتاب البيبي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 106,
    "level": "B2",
    "category": "medical",
    "description": "عن الحمل والولادة وأول سنة مع البيبي: فحوصات الحمل، الولادة، فحوصات الطفل U1 وما بعدها، الرضاعة والنوم. كلماته بتلزم الأهل وبتلزم كل حدا بيشتغل بالتوليد أو طب الأطفال.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-babybuch.webp",
    "file_path": "/starter-books/de-med-babybuch.pdf"
  },
  {
    "slug": "de-med-medizinische-fragensammlung",
    "title": "Medizinische Fragensammlung",
    "alt_title": "مجموعة أسئلة طبية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 67,
    "level": "C1",
    "category": "medical",
    "description": "مجموعة أسئلة طبية مرتّبة حسب أعضاء الجسم: العين، الأنف والأذن، القلب، الهضم وغيرها. كل سؤال بالألماني الطبي، فهو تمرين ممتاز تجاوب عليه بصوت عالي وتحضّر حالك لامتحان اللغة الطبية.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-medizinische-fragensammlung.webp",
    "file_path": "/starter-books/de-med-medizinische-fragensammlung.pdf"
  },
  {
    "slug": "de-med-pathologie",
    "title": "Pathologie",
    "alt_title": "علم الأمراض",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 552,
    "level": "C1",
    "category": "medical",
    "description": "كتاب كبير بيغطي علم الأمراض كامل: التشريح بعد الوفاة، الالتهاب، الأورام، وأمراض كل أعضاء الجسم، مع الصلة بالعيادة. مرجع ضخم للمصطلحات الطبية الدقيقة بالألماني لطلاب الطب والأطباء.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-pathologie.webp",
    "file_path": "/starter-books/de-med-pathologie.pdf"
  },
  {
    "slug": "de-med-elementarwissen-medizinische-psychologie-und-medizinische-soziologie",
    "title": "Elementarwissen medizinische Psychologie und medizinische Soziologie",
    "alt_title": "أساسيات علم النفس والاجتماع الطبي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 281,
    "level": "C1",
    "category": "medical",
    "description": "علم النفس الطبي وعلم الاجتماع الطبي: الصحة والمرض، التعلّم، التواصل بين الدكتور والمريض، الضغط النفسي ونظام الصحة. مكتوب للتحضير للامتحان الأول بكلية الطب بألمانيا، وفيه أسئلة وملخصات.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-elementarwissen-medizinische-psychologie-und-medizinische-soziologie.webp",
    "file_path": "/starter-books/de-med-elementarwissen-medizinische-psychologie-und-medizinische-soziologie.pdf"
  },
  {
    "slug": "de-med-biochemie-und-pathobiochemie",
    "title": "Biochemie und Pathobiochemie",
    "alt_title": "الكيمياء الحيوية والمرضية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 562,
    "level": "C1",
    "category": "medical",
    "description": "كتاب كبير بالكيمياء الحيوية: الإنزيمات، الفيتامينات، العناصر النادرة، الأيض، وأمراض الأيض الوراثية. كثير من المصطلحات العلمية الألمانية اللي بتلزم طلاب الطب والصيدلة والمختبرات.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-biochemie-und-pathobiochemie.webp",
    "file_path": "/starter-books/de-med-biochemie-und-pathobiochemie.pdf"
  },
  {
    "slug": "de-med-physikalische-grundlagen-der-nuklearmedizin",
    "title": "Physikalische Grundlagen der Nuklearmedizin",
    "alt_title": "الأسس الفيزيائية للطب النووي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 188,
    "level": "C1",
    "category": "medical",
    "description": "فيزياء الطب النووي من البداية: بنية الذرة والنواة، الإشعاع، الكشف عنه، وكيف بتطلع الصور. مفيد لفنيي الأشعة والطب النووي اللي بدهم يشتغلوا بألمانيا.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-physikalische-grundlagen-der-nuklearmedizin.webp",
    "file_path": "/starter-books/de-med-physikalische-grundlagen-der-nuklearmedizin.pdf"
  },
  {
    "slug": "de-med-neuroanatomie",
    "title": "Neuroanatomie",
    "alt_title": "تشريح الجهاز العصبي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 70,
    "level": "C1",
    "category": "medical",
    "description": "تشريح الجهاز العصبي: كيف بيتكوّن عند الجنين، الدماغ والنخاع الشوكي، والأعصاب القحفية. مصطلحات لاتينية وألمانية مع بعض، بتلزم لطب الأعصاب وللامتحان.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-neuroanatomie.webp",
    "file_path": "/starter-books/de-med-neuroanatomie.pdf"
  },
  {
    "slug": "de-med-topographische-anatomie",
    "title": "Topographische Anatomie",
    "alt_title": "التشريح الطبوغرافي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 293,
    "level": "C1",
    "category": "medical",
    "description": "التشريح حسب مناطق الجسم: الراس والرقبة، الصدر، البطن، الحوض، الإيدين والرجلين، وشو موجود بكل منطقة وكيف بيرتبط ببعض. مرجع كبير لأسماء أجزاء الجسم بالألماني.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-topographische-anatomie.webp",
    "file_path": "/starter-books/de-med-topographische-anatomie.pdf"
  },
  {
    "slug": "de-med-histologie",
    "title": "Histologie",
    "alt_title": "علم الأنسجة",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 76,
    "level": "C1",
    "category": "medical",
    "description": "علم الأنسجة: أنواع الظهارة، النسيج الضام، العضلات، الأعصاب، الدم، وأنسجة الأعضاء. شرح مختصر ومرتّب، منيح لحفظ المصطلحات قبل الامتحان.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-histologie.webp",
    "file_path": "/starter-books/de-med-histologie.pdf"
  },
  {
    "slug": "de-med-medizinische-biologie",
    "title": "Medizinische Biologie",
    "alt_title": "علم الأحياء الطبي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 67,
    "level": "C1",
    "category": "medical",
    "description": "علم الأحياء للطب: الخلية وأجزاؤها، الأغشية، النواة، الميتوكوندريا، الهيكل الخلوي والوراثة. أساسيات بتحتاجها قبل أي مادة طبية، بلغة علمية واضحة.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-medizinische-biologie.webp",
    "file_path": "/starter-books/de-med-medizinische-biologie.pdf"
  },
  {
    "slug": "de-med-schilddruese",
    "title": "Schilddrüse",
    "alt_title": "الغدة الدرقية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 180,
    "level": "C1",
    "category": "medical",
    "description": "كل شي عن الغدة الدرقية: كيف بتشتغل، الفحوصات والتحاليل، فرط النشاط وقلّته، العقد، والعلاج. كتاب مفصّل ومفيد للمرضى والأطباء على حد سواء.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-schilddruese.webp",
    "file_path": "/starter-books/de-med-schilddruese.pdf"
  },
  {
    "slug": "de-med-medizinische-mikrobiologie",
    "title": "Medizinische Mikrobiologie",
    "alt_title": "علم الأحياء الدقيقة الطبي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 175,
    "level": "C1",
    "category": "medical",
    "description": "البكتيريا والفيروسات والفطريات والطفيليات: تاريخ علم الجراثيم، المضادات الحيوية، طرق الفحص بالمختبر، والأمراض المعدية. كلمات أساسية لأي حدا بيشتغل بالمختبر أو بالمستشفى.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-medizinische-mikrobiologie.webp",
    "file_path": "/starter-books/de-med-medizinische-mikrobiologie.pdf"
  },
  {
    "slug": "de-med-klinische-humangenetik",
    "title": "Klinische Humangenetik",
    "alt_title": "علم الوراثة البشرية السريري",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 36,
    "level": "C1",
    "category": "medical",
    "description": "المتلازمات الوراثية المعروفة، مثل متلازمة داون وتيرنر وغيرها: كيف بتنتقل، شو أعراضها، وكيف بتتشخّص. كل مرض بفقرة مرتّبة، فبيسهل تتعلّم طريقة كتابة الوصف الطبي.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-klinische-humangenetik.webp",
    "file_path": "/starter-books/de-med-klinische-humangenetik.pdf"
  },
  {
    "slug": "de-med-pharmakologie-und-toxikologie",
    "title": "Pharmakologie und Toxikologie",
    "alt_title": "علم الأدوية والسموم",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 209,
    "level": "C1",
    "category": "medical",
    "description": "علم الأدوية: كيف بيشتغل الدوا بالجسم، الأعراض الجانبية والتداخلات، وأدوية القلب والأعصاب والغدد وغيرها، مع السموم. مرجع كبير لأسماء الأدوية ومجموعاتها بالألماني.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-pharmakologie-und-toxikologie.webp",
    "file_path": "/starter-books/de-med-pharmakologie-und-toxikologie.pdf"
  },
  {
    "slug": "de-med-paediatrie",
    "title": "Pädiatrie",
    "alt_title": "طب الأطفال",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 68,
    "level": "C1",
    "category": "medical",
    "description": "طب الأطفال: حديثي الولادة، التغذية، النمو، والأمراض اللي بتصيب الأطفال من الولادة لحد الكبر. فيه نصايح عملية كمان، مثل تغذية الرضّع.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-paediatrie.webp",
    "file_path": "/starter-books/de-med-paediatrie.pdf"
  },
  {
    "slug": "de-med-augenheilkunde",
    "title": "Augenheilkunde",
    "alt_title": "طب العيون",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 61,
    "level": "C1",
    "category": "medical",
    "description": "طب العيون: تشريح العين، فحوصات النظر، وأمراض العين مثل الساد (الماء الأبيض) والزرق والتهابات العين. مختصر ومرتّب كقوائم، سهل للمراجعة.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-augenheilkunde.webp",
    "file_path": "/starter-books/de-med-augenheilkunde.pdf"
  },
  {
    "slug": "de-med-hno-heilkunde",
    "title": "HNO-Heilkunde",
    "alt_title": "الأنف والأذن والحنجرة",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 65,
    "level": "C1",
    "category": "medical",
    "description": "طب الأنف والأذن والحنجرة: فحص السمع والتوازن، أمراض الأذن، الأنف والجيوب، والحنجرة. شرح على شكل نقاط، منيح لحفظ المصطلحات.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-hno-heilkunde.webp",
    "file_path": "/starter-books/de-med-hno-heilkunde.pdf"
  },
  {
    "slug": "de-med-elektrokardiographie",
    "title": "Elektrokardiographie",
    "alt_title": "تخطيط القلب",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 61,
    "level": "C1",
    "category": "medical",
    "description": "كيف تقرا تخطيط القلب (EKG) خطوة بخطوة: المعايرة، المحاور، الموجات P وQRS وT، اضطرابات النبض، والجلطة. كتاب عملي بيلزم الأطباء والممرضين.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-elektrokardiographie.webp",
    "file_path": "/starter-books/de-med-elektrokardiographie.pdf"
  },
  {
    "slug": "de-med-radioonkologie-port",
    "title": "Radioonkologie (PORT)",
    "alt_title": "العلاج الإشعاعي للأورام",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 439,
    "level": "C1",
    "category": "medical",
    "description": "العلاج الإشعاعي للأورام: الأسس الفيزيائية والبيولوجية، التخطيط للعلاج، والعلاج حسب نوع الورم. كتاب متخصص وكبير لمين بيشتغل بالأورام أو الأشعة.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-radioonkologie-port.webp",
    "file_path": "/starter-books/de-med-radioonkologie-port.pdf"
  },
  {
    "slug": "de-med-dermatologie",
    "title": "Dermatologie",
    "alt_title": "الأمراض الجلدية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 51,
    "level": "C1",
    "category": "medical",
    "description": "الأمراض الجلدية: تشريح الجلد، طرق التشخيص والعلاج، الحساسية، الصدفية، الإكزيما وغيرها. فيه كلمات وصف الجلد اللي بيستعملها الدكتور بالألماني.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-dermatologie.webp",
    "file_path": "/starter-books/de-med-dermatologie.pdf"
  },
  {
    "slug": "de-med-chirurgie",
    "title": "Chirurgie",
    "alt_title": "الجراحة",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 121,
    "level": "C1",
    "category": "medical",
    "description": "الجراحة العامة وجراحة الحوادث: الجروح والتئامها، الكسور، الإصابات المتعددة، وأمراض بتحتاج عمليات. مكتوب كملخصات بتساعدك تفهم لغة غرفة العمليات.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-chirurgie.webp",
    "file_path": "/starter-books/de-med-chirurgie.pdf"
  },
  {
    "slug": "de-med-differentialdiagnose",
    "title": "Differentialdiagnose",
    "alt_title": "التشخيص التفريقي",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 64,
    "level": "C1",
    "category": "medical",
    "description": "من العَرَض للتشخيص: شو ممكن يكون سبب ألم البطن أو الصدر أو الحرارة وغيرها، مع قوائم بالأسباب المحتملة. منيح لتتعلّم كيف تفكّر وتحكي عن الحالة بالألماني.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-differentialdiagnose.webp",
    "file_path": "/starter-books/de-med-differentialdiagnose.pdf"
  },
  {
    "slug": "de-med-innere-medizin",
    "title": "Innere Medizin",
    "alt_title": "الطب الباطني",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 50,
    "level": "C1",
    "category": "medical",
    "description": "الطب الباطني: ضغط الدم، أمراض القلب، الكلى والغدد وغيرها، كل مرض مع أسبابه وأعراضه وفحوصه وعلاجه. مكتوب بالاختصارات اللي بيستعملها الأطباء فعلاً.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-innere-medizin.webp",
    "file_path": "/starter-books/de-med-innere-medizin.pdf"
  },
  {
    "slug": "de-med-radiologie",
    "title": "Radiologie",
    "alt_title": "الأشعة",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 81,
    "level": "C1",
    "category": "medical",
    "description": "الأشعة: الحماية من الإشعاع، الجرعات، والطرق المختلفة مثل الأشعة العادية والطبقي والرنين، وكيف تقرا الصورة. بيفيد الأطباء وفنيي الأشعة.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-radiologie.webp",
    "file_path": "/starter-books/de-med-radiologie.pdf"
  },
  {
    "slug": "de-med-sonographie",
    "title": "Sonographie",
    "alt_title": "التصوير بالأمواج فوق الصوتية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 144,
    "level": "C1",
    "category": "medical",
    "description": "الألتراساوند خطوة بخطوة: الجهاز والأسس، وكيف تفحص الكبد والكلى والقلب والأوعية وغيرها. كتاب عملي كبير بلغة الفحص اليومي.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-sonographie.webp",
    "file_path": "/starter-books/de-med-sonographie.pdf"
  },
  {
    "slug": "de-med-medikamente-in-der-praeklinischen-notfallmedizin",
    "title": "Medikamente in der präklinischen Notfallmedizin",
    "alt_title": "أدوية الإسعاف",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 52,
    "level": "C1",
    "category": "medical",
    "description": "الأدوية اللي بيستعملها الإسعاف قبل المستشفى: كل دوا مع شو بيعمل، متى بيستعمل، وأشكاله. مرتّب حسب الاسم، فبيشتغل كقاموس أدوية للطوارئ.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-medikamente-in-der-praeklinischen-notfallmedizin.webp",
    "file_path": "/starter-books/de-med-medikamente-in-der-praeklinischen-notfallmedizin.pdf"
  },
  {
    "slug": "de-med-labormedizin",
    "title": "Labormedizin",
    "alt_title": "الطب المخبري",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 125,
    "level": "C1",
    "category": "medical",
    "description": "التحاليل المخبرية: شو بيعني كل تحليل، القيم الطبيعية، وشو معنى الارتفاع أو الانخفاض. مثالي لتفهم نتائج التحاليل بالألماني وتشرحها للمريض.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-labormedizin.webp",
    "file_path": "/starter-books/de-med-labormedizin.pdf"
  },
  {
    "slug": "de-med-lunge",
    "title": "Lunge",
    "alt_title": "الرئة",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 110,
    "level": "C1",
    "category": "medical",
    "description": "عن الرئة وأمراضها: الربو، الانسداد الرئوي المزمن، الالتهابات وغيرها، مع الفحوصات ومراحل المرض والعلاج. لغة واضحة بتناسب المرضى والطلاب.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-lunge.webp",
    "file_path": "/starter-books/de-med-lunge.pdf"
  },
  {
    "slug": "de-med-leber",
    "title": "Leber",
    "alt_title": "الكبد",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 78,
    "level": "C1",
    "category": "medical",
    "description": "عن الكبد وأمراضها: التهابات الكبد الفيروسية، التليّف، الكبد الدهني، والتحاليل. فيه أسئلة امتحان وأجوبة كمان، فبتتمرّن وانت بتقرا.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-leber.webp",
    "file_path": "/starter-books/de-med-leber.pdf"
  },
  {
    "slug": "de-med-niere",
    "title": "Niere",
    "alt_title": "الكلية",
    "author": "Wikibooks-Autorinnen und -Autoren",
    "year": null,
    "pages": 56,
    "level": "C1",
    "category": "medical",
    "description": "عن الكلى وأمراضها: الحصى، القصور الكلوي الحاد والمزمن، الأورام، والغسيل. كتاب واضح بيشرح المصطلحات اللي بتسمعها بقسم الكلى.\n\nالنسخة: كتاب من ويكي بوكس الألماني (Wikibooks)، كتبه متطوعين، برخصة CC BY-SA 4.0. أسماء الكتّاب ورابط المصدر بأول صفحات الكتاب. للتعلّم بس، مش نصيحة طبية.",
    "cover_path": "/book-covers/de-med-niere.webp",
    "file_path": "/starter-books/de-med-niere.pdf"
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
    raise exception 'german_medical_library_needs_library_updates'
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
      'de',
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

  raise notice 'german medical library: % books added, % already there', v_added, v_kept;
end
$germanmed$;
