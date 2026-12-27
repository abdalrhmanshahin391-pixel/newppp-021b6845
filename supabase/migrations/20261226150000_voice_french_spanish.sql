-- Uzywa's voice for learners of French and Spanish.
--
-- The voice was off for both languages because the voice worker knew only Arabic, English and German.
-- Apply this only after the worker with French and Spanish is deployed ("Deploy Rita voice worker to
-- Modal" on main), and after the site is published. Changes one column of two rows, nothing else;
-- safe to run again. To turn the voice off again: Admin > Languages, or the same line with false.
update public.learning_languages
set voice_enabled = true
where code in ('fr', 'es') and voice_enabled is distinct from true;
