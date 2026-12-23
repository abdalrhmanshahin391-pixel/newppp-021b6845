# The free voice on the learner's device

Loaded by `src/lib/voice/maker.worker.ts` only, and only when a card has no recorded clip.

- `ort.wasm.min.mjs`, `ort-wasm-simd-threaded.mjs`, `ort-wasm-simd-threaded.wasm`: ONNX Runtime Web
  1.31.1, unmodified, from the npm package `onnxruntime-web` (MIT, © Microsoft Corporation).
- `espeak-ng.js`, `espeak-ng.data`: eSpeak NG, from the npm package
  `@echogarden/espeak-ng-emscripten` 0.3.5 (GPL-3.0-or-later, see `espeak-ng-COPYING.txt`).
  Source: https://github.com/espeak-ng/espeak-ng and
  https://github.com/echogarden-project/espeak-ng (branch `fork`). Changed here: the data file was
  cut down to German and English; the program itself is the package's.

The voice itself (Thorsten for German, Heart for English, both Apache 2.0) is not here: it is built
by `scripts/voice-engine` and copied to the word-audio storage from `/admin/shadowing-voice`.
