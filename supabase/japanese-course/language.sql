-- Japanese as a language to learn. voice_enabled stays off: Uzywa's voice calls do not speak Japanese.
insert into public.learning_languages
  (code, name_en, name_native, name_ar, direction, speech_code, flag_country, voice_enabled, enabled, sort)
values
  ('ja', 'Japanese', '日本語', 'اليابانية', 'ltr', 'ja', 'jp', false, true, 60)
on conflict (code) do nothing;
