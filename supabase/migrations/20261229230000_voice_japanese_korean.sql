-- Uzywa's voice for learners of Japanese and Korean.
--
-- The voice was off for both languages because the voice worker did not know them. Apply this only
-- after the worker with Japanese and Korean is deployed ("Deploy Rita voice worker to Modal" on main),
-- and after the site is published. Changes one column of two rows, nothing else; safe to run again.
-- To turn the voice off again: Admin > Languages, or the same line with false.
--
-- Armenian stays off: neither the recogniser nor the voice of a call knows Armenian.
update public.learning_languages
set voice_enabled = true
where code in ('ja', 'ko') and voice_enabled is distinct from true;
