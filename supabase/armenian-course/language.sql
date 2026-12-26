-- Armenian as a language to learn. voice_enabled stays off: Uzywa's voice calls do not speak Armenian.
insert into public.learning_languages
  (code, name_en, name_native, name_ar, direction, speech_code, flag_country, voice_enabled, enabled, sort)
values
  ('hy', 'Armenian', 'Հայերեն', 'الأرمنية', 'ltr', 'hy', 'am', false, true, 50)
on conflict (code) do nothing;
