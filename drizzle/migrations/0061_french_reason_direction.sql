-- French: a reason that is only French ("tu: -ras.") keeps reading left to right on the Arabic page.
-- Same words, only invisible direction marks are added. Touches French exercises only. Safe to run twice.
update public.rita_path_quizzes q
   set questions = fixed.questions
  from (
    select quiz.item_id,
           jsonb_agg(
             case
               when one.value->>'explanation' ~ '[\u0600-\u06ff]'
                 or one.value->>'explanation' like U&'\2066%'
                 or coalesce(one.value->>'explanation', '') = ''
               then one.value
               else jsonb_set(one.value, '{explanation}',
                              to_jsonb(U&'\2066' || (one.value->>'explanation') || U&'\2069'))
             end
             order by one.ordinality
           ) as questions
      from public.rita_path_quizzes quiz
      join public.rita_path_items item on item.id = quiz.item_id and item.language = 'fr'
     cross join lateral jsonb_array_elements(quiz.questions) with ordinality as one
     where jsonb_typeof(quiz.questions) = 'array'
     group by quiz.item_id
  ) fixed
 where q.item_id = fixed.item_id
   and q.questions is distinct from fixed.questions;
