-- Library: a shelf of German vocabulary books («كتب للمعاني»), German words with Arabic meanings.
--
-- 3 new books written for Uzywa (daily life, work, meeting people and dating), each
-- about seventy pages: every word with its article and plural, its Arabic meaning and an example
-- sentence with its translation, useful sentences and a short dialogue per chapter, and a word
-- list from A to Z. The PDFs and covers are files of the site itself
-- (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book opens from
-- «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and the category is reused when its Arabic or English name exists.
-- Needs the library updates (status, import key) from before. Nothing runs on a timer.

do $germanvocab$
declare
  v_cats  jsonb := $json$[
  {
    "key": "vocab",
    "name_ar": "كتب للمعاني",
    "name_en": "Vocabulary Books",
    "color": "amber",
    "icon": "book"
  }
]$json$::jsonb;
  v_books jsonb := $json$[
  {
    "slug": "de-woerter-alltag",
    "title": "Wörter für jeden Tag",
    "alt_title": "معاني الحياة اليومية بالألماني",
    "author": "Uzywa",
    "year": 2026,
    "pages": 71,
    "level": "A2",
    "category": "vocab",
    "description": "كتاب كلمات ومعاني للحياة اليومية بالألماني: البيت والأكل والتسوق والمواصلات والدكتور والطقس والوقت والهوايات وغيرها. كل كلمة مكتوبة مع أداة التعريف والجمع، ومعناها بالعربي، وجملة مثال مع ترجمتها. وبكل فصل جمل مهمة وحوار قصير ومعلومة مفيدة، وبآخر الكتاب قائمة بكل الكلمات مرتبة من A لـ Z.\n\nكتاب جديد كتبناه لمكتبة Uzywa، للمبتدئين واللي صار عندهم أساس.",
    "cover_path": "/book-covers/de-woerter-alltag.webp",
    "file_path": "/starter-books/de-woerter-alltag.pdf"
  },
  {
    "slug": "de-woerter-arbeit",
    "title": "Wörter für die Arbeit",
    "alt_title": "معاني الشغل والعمل بالألماني",
    "author": "Uzywa",
    "year": 2026,
    "pages": 71,
    "level": "B1",
    "category": "vocab",
    "description": "كتاب كلمات ومعاني لعالم الشغل بالألماني: البحث عن عمل، السيرة الذاتية والمقابلة، العقد والراتب والإجازات، المكتب والاجتماعات والإيميلات والتلفون، الزبائن والمشاريع، والشغل بالمستشفى والمطعم والمخزن. كل كلمة مع أداة التعريف والجمع، ومعناها بالعربي، وجملة مثال مع ترجمتها. وبكل فصل جمل جاهزة للشغل وحوار قصير ومعلومة مفيدة عن الشغل بألمانيا، وبآخر الكتاب قائمة بكل الكلمات من A لـ Z.\n\nكتاب جديد كتبناه لمكتبة Uzywa، لمستوى B1 وللي بدوّروا على شغل بألمانيا.",
    "cover_path": "/book-covers/de-woerter-arbeit.webp",
    "file_path": "/starter-books/de-woerter-arbeit.pdf"
  },
  {
    "slug": "de-woerter-kennenlernen",
    "title": "Wörter fürs Kennenlernen und Daten",
    "alt_title": "معاني التعارف والمواعدة بالألماني",
    "author": "Uzywa",
    "year": 2026,
    "pages": 71,
    "level": "B1",
    "category": "vocab",
    "description": "كتاب كلمات ومعاني للتعارف والمواعدة بالألماني: كيف تبدأ حديث، كيف توصف الشكل والشخصية، المجاملات، تطبيقات التعارف والرسائل، أول موعد، المشاعر، الخلاف والاعتذار، التعرّف على الأهل، والاحترام والأمان. كل كلمة مع أداة التعريف والجمع، ومعناها بالعربي، وجملة مثال مع ترجمتها، وبكل فصل جمل مهمة وحوار قصير، وبآخر الكتاب قائمة بكل الكلمات من A لـ Z.\n\nكتاب جديد كتبناه لمكتبة Uzywa، بأسلوب محترم ومناسب للجميع.",
    "cover_path": "/book-covers/de-woerter-kennenlernen.webp",
    "file_path": "/starter-books/de-woerter-kennenlernen.pdf"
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
    raise exception 'german_vocab_library_needs_library_updates'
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

  raise notice 'german vocabulary library: % books added, % already there', v_added, v_kept;
end
$germanvocab$;
