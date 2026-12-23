-- French as a language to learn. voice_enabled stays off: Uzywa's voice speaks English and German only.
insert into public.learning_languages
  (code, name_en, name_native, name_ar, direction, speech_code, flag_country, voice_enabled, enabled, sort)
values
  ('fr', 'French', 'Français', 'الفرنسية', 'ltr', 'fr', 'fr', false, true, 30)
on conflict (code) do nothing;
