-- Japanese {{LV}} (units {{UNITS}}): lessons, words stops, exercise stops and study pages, explained in
-- Arabic and in English. Written by scripts/build-japanese-course-sql.mjs from supabase/japanese-course;
-- edit the source and run the script, never this file. It only adds Japanese rows (language 'ja'):
-- nothing of the German or English courses is read or changed. Safe to run twice.

{{LANGUAGE}}
do $guard$
begin
  if not exists (select 1 from public.learning_languages where code = 'ja') then
    raise exception 'اللغة اليابانية (ja) غير موجودة في learning_languages: شغّل ملف A1 أولًا.';
  end if;
end
$guard$;

-- ===== {{LV}}: الدروس في كتاب «{{BOOK}}» (الوحدات {{UNITS}}) =====
do $batch$
declare
  v_lessons jsonb := {{LESSONS}}::jsonb;
  v_book uuid;
  v_base integer;
  v_no integer;
  v_row jsonb;
  v_id uuid;
  v_added integer := 0;
begin
  select id into v_book from public.rita_curricula
   where title = '{{BOOK}}' and target_language = 'ja' and status <> 'archived'
   order by created_at limit 1;
  if v_book is null then
    insert into public.rita_curricula
      (kind, title, title_ar, target_language, level, page_count, read_cursor, taught_cursor, status)
    values
      ('grammar', '{{BOOK}}', 'مسار الياباني {{LV}}', 'ja', '{{LV}}', {{PAGES}}, {{PAGES}}, 0, 'published')
    returning id into v_book;
  else
    update public.rita_curricula set status = 'published' where id = v_book and status = 'draft';
  end if;

  -- After every lesson already on a path, and after every Japanese path stop.
  select coalesce(max(path_order), 0) into v_base from public.rita_lessons;
  select greatest(v_base, coalesce(ceil(max(path_order))::integer, 0)) into v_base
    from public.rita_path_items where language = 'ja';
  select coalesce(max(lesson_no), 0) into v_no from public.rita_lessons where curriculum_id = v_book;

  for v_row in select value from jsonb_array_elements(v_lessons) loop
    -- Skip a lesson that is already in the book (safe to run twice).
    continue when exists (
      select 1 from public.rita_lessons
       where curriculum_id = v_book and status <> 'archived' and title = v_row->'lesson'->>'title');
    v_no := v_no + 1;
    insert into public.rita_lessons
      (curriculum_id, lesson_no, path_order, title, title_ar, topic, source_from_page, source_to_page,
       objectives, plan, vocabulary, image_prompt, status, source, published_at)
    values
      (v_book, v_no, v_base + (v_row->>'seq')::integer,
       v_row->'lesson'->>'title', v_row->'lesson'->>'title_ar', v_row->'lesson'->>'topic',
       (v_row->'lesson'->>'source_from_page')::integer, (v_row->'lesson'->>'source_to_page')::integer,
       v_row->'lesson'->'objectives',
       (v_row->'lesson'->'plan') || jsonb_build_object('summary', v_row->'lesson'->>'summary'),
       v_row->'lesson'->'vocabulary', null, 'published', 'manual', now())
    returning id into v_id;
    insert into public.rita_lesson_contents (lesson_id, content_schema, content, version, status, warnings)
    values (v_id, 2, v_row->'content', 1, 'published', '[]'::jsonb);
    v_added := v_added + 1;
  end loop;

  update public.rita_curricula c
     set taught_cursor = least(c.read_cursor, greatest(c.taught_cursor, x.to_page))
    from (select max(source_to_page) to_page from public.rita_lessons
           where curriculum_id = v_book and status = 'published') x
   where c.id = v_book and x.to_page is not null;

  raise notice 'الدروس: أُضيف % درس في «{{BOOK}}».', v_added;
end
$batch$;

-- ===== {{LV}}: عناوين الوحدات ومحطات الكلمات على مسار الياباني =====
do $stops$
declare
  v_layout jsonb := {{LAYOUT}}::jsonb;
  v_book uuid;
  v_row jsonb;
  v_rows jsonb[];
  v_orders numeric[];
  v_prev numeric;
  v_next numeric;
  v_run integer[];
  v_i integer;
  v_j integer;
  v_n integer;
  v_order numeric;
  v_item uuid;
  v_added integer := 0;
begin
  select id into v_book from public.rita_curricula
   where title = '{{BOOK}}' and target_language = 'ja' and status <> 'archived'
   order by created_at limit 1;

  -- Lessons keep their order; headings and stops go evenly between two lessons.
  v_rows := array(select value from jsonb_array_elements(v_layout));
  v_orders := array_fill(null::numeric, array[array_length(v_rows, 1)]);
  for v_i in 1 .. array_length(v_rows, 1) loop
    if v_rows[v_i]->>'type' = 'lesson' then
      v_order := null;
      select path_order into v_order from public.rita_lessons
       where curriculum_id = v_book and status <> 'archived' and title = v_rows[v_i]->>'title';
      if v_order is null then
        raise exception 'الدرس «%» غير موجود أو بلا ترتيب.', v_rows[v_i]->>'title';
      end if;
      v_orders[v_i] := v_order;
    end if;
  end loop;
  v_prev := null;
  v_run := '{}';
  for v_i in 1 .. array_length(v_rows, 1) loop
    if v_orders[v_i] is null then
      v_run := v_run || v_i;
    else
      v_next := v_orders[v_i];
      if v_prev is null then v_prev := v_next - 1; end if;
      v_n := coalesce(array_length(v_run, 1), 0);
      for v_j in 1 .. v_n loop
        v_orders[v_run[v_j]] := round(v_prev + (v_next - v_prev) * v_j / (v_n + 1), 4);
      end loop;
      v_run := '{}';
      v_prev := v_next;
    end if;
  end loop;
  -- The stops after the last lesson.
  v_n := coalesce(array_length(v_run, 1), 0);
  for v_j in 1 .. v_n loop
    v_orders[v_run[v_j]] := round(v_prev + v_j::numeric / (v_n + 1), 4);
  end loop;

  for v_i in 1 .. array_length(v_rows, 1) loop
    v_row := v_rows[v_i];
    continue when v_row->>'type' = 'lesson';
    continue when exists (select 1 from public.rita_path_items where language = 'ja' and title = v_row->>'title');
    if v_row->>'type' = 'unit' then
      insert into public.rita_path_items (language, kind, title, path_order, map_level)
      values ('ja', 'unit', v_row->>'title', v_orders[v_i], '{{LV}}');
    elsif v_row->>'type' = 'quiz' then
      insert into public.rita_path_items (language, kind, title, path_order, map_level, exercise_mode, quiz_count)
      values ('ja', 'exercises', v_row->>'title', v_orders[v_i], '{{LV}}', 'quiz',
              jsonb_array_length(v_row->'questions'))
      returning id into v_item;
      insert into public.rita_path_quizzes (item_id, questions) values (v_item, v_row->'questions');
    else
      insert into public.rita_path_items (language, kind, title, path_order, map_level, exercise_mode, word_count)
      values ('ja', 'exercises', v_row->>'title', v_orders[v_i], '{{LV}}', 'words',
              jsonb_array_length(v_row->'words'))
      returning id into v_item;
      insert into public.rita_path_words (item_id, words, sentences, exercises)
      values (v_item, v_row->'words', v_row->'sentences',
              array(select jsonb_array_elements_text(v_row->'exercises')));
    end if;
    v_added := v_added + 1;
  end loop;
  raise notice 'أُضيفت % محطة ({{LV}}) على مسار الياباني.', v_added;
end
$stops$;

-- ===== {{LV}}: صفحة «الدراسة» لكل درس: الشرح على جهة، ويوزيوا وEmith على الجهة الثانية =====
do $study$
declare
  v_guides jsonb := {{GUIDES}}::jsonb;
  v_book uuid;
  v_row jsonb;
  v_lesson uuid;
  v_guide uuid;
begin
  select id into v_book from public.rita_curricula
   where title = '{{BOOK}}' and target_language = 'ja' and status <> 'archived'
   order by created_at limit 1;
  for v_row in select * from jsonb_array_elements(v_guides) loop
    v_lesson := null;
    select id into v_lesson from public.rita_lessons
     where curriculum_id = v_book and title = v_row->>'title' and status <> 'archived'
     order by created_at limit 1;
    if v_lesson is null then
      raise exception 'الدرس «%» مش موجود بكتاب «{{BOOK}}».', v_row->>'title';
    end if;
    v_guide := null;
    select id into v_guide from public.rita_lesson_guides
     where curriculum_id = v_book and lesson_id = v_lesson
     order by created_at limit 1;
    -- A page that is already there (perhaps edited by an admin) stays as it is.
    if v_guide is null then
      insert into public.rita_lesson_guides
        (curriculum_id, lesson_id, title, from_page, to_page, status, content, learner_path, allow_download)
      values
        (v_book, v_lesson, v_row->>'title', (v_row->>'from_page')::int, (v_row->>'to_page')::int,
         'ready', v_row->'content', 'japanese/' || (v_row->>'code') || '.pdf', false)
      returning id into v_guide;
    end if;
    update public.rita_lessons set experience = 'study', study_guide_id = v_guide where id = v_lesson;
  end loop;
end
$study$;
