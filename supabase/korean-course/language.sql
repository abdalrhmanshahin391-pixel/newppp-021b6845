-- Korean as a language to learn. voice_enabled stays off: Uzywa's voice calls do not speak Korean.
insert into public.learning_languages
  (code, name_en, name_native, name_ar, direction, speech_code, flag_country, voice_enabled, enabled, sort)
values
  ('ko', 'Korean', '한국어', 'الكورية', 'ltr', 'ko', 'kr', false, true, 70)
on conflict (code) do nothing;
