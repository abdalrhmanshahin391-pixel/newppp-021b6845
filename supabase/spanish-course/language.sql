-- Spanish as a language to learn. voice_enabled stays off: Uzywa's voice speaks English and German only.
insert into public.learning_languages
  (code, name_en, name_native, name_ar, direction, speech_code, flag_country, voice_enabled, enabled, sort)
values
  ('es', 'Spanish', 'Español', 'الإسبانية', 'ltr', 'es', 'es', false, true, 40)
on conflict (code) do nothing;
