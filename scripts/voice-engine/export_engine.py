"""Turns the two voices into small models a browser can run, for flashcards nobody recorded.

    python export_engine.py <output folder>

Writes <lang>.onnx (eight-bit) and <lang>.json (its size, the symbols it knows and the voice's style;
copy it to public/voice-engine),
then says a few sentences with both the full and the small model, to compare them.
"""
import json
import pathlib
import sys
import time

import numpy as np
import onnxruntime as ort
import soundfile as sf
import torch
from huggingface_hub import hf_hub_download
from kokoro import KModel
from kokoro.model import KModelForONNX
from misaki.espeak import EspeakG2P
from onnxruntime.quantization import QuantType, quantize_dynamic

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "voice-library"))
from kokoro_weights import BASE, load_strictly

# The direction of a silent point is 0/0 in the exported model. The desktop runtime skips such a
# value, but a browser's spreads it through the whole sound, which then comes out silent.
_atan2 = torch.atan2
torch.atan2 = lambda y, x: _atan2(y, torch.where((x == 0) & (y == 0), torch.ones_like(x), x))

out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
TRY = {
    "de": ["Die Straße ist schön.", "Nach der Brücke ist die Kirche.", "Der Zug hat zehn Minuten Verspätung.", "Ich habe morgen eine Prüfung in Anatomie.", "die Hütte", "Können Sie das bitte wiederholen?"],
    "en": ["The weather is nice today.", "I would like to make an appointment.", "Could you say that again, please?"],
}
for lang, repo, voice in (("de", "Thorsten-Voice/Kokoro", "voices/thorsten.pt"), ("en", BASE, "voices/af_heart.pt")):
    plain = KModel(repo_id=BASE)
    if lang == "de":
        load_strictly(plain, hf_hub_download(repo, "model.pth"))
    # The browser's version draws the sound without complex numbers; everything else is the same.
    model = KModel(repo_id=BASE, disable_complex=True)
    missing, extra = model.load_state_dict(plain.state_dict(), strict=False)
    assert all(".stft." in k for k in [*missing, *extra]), (missing, extra)
    model.eval()
    style = torch.load(hf_hub_download(repo, voice), map_location="cpu", weights_only=True)
    if lang == "de":
        tables = [model.bert.embeddings.word_embeddings.weight, model.text_encoder.embedding.weight]
        spare = next(i for i in range(1, tables[1].shape[0]) if i not in model.vocab.values())
        with torch.no_grad():
            for table in tables:
                table[spare] = 0.5 * table[model.vocab["y"]] + 0.5 * table[model.vocab["œ"]]
        model.vocab["ʏ"] = spare
    wrapped = KModelForONNX(model).eval()
    ids = torch.LongTensor([[0, *range(1, 40), 0]])
    full = out / f"{lang}-full.onnx"
    torch.onnx.export(
        wrapped, (ids, style[38], torch.tensor([1.0])), str(full), opset_version=17,
        input_names=["input_ids", "style", "speed"], output_names=["waveform", "duration"],
        dynamic_axes={"input_ids": {1: "n"}, "waveform": {0: "t"}, "duration": {0: "n"}}, do_constant_folding=True, dynamo=False,
    )
    small = out / f"{lang}.onnx"
    quantize_dynamic(str(full), str(small), weight_type=QuantType.QUInt8)
    # The voice's style for every length up to 130 symbols, as whole numbers of a 1/4096.
    kept = style[:130].squeeze(1).numpy()
    (out / f"{lang}.json").write_text(json.dumps({"vocab": model.vocab, "style": np.round(kept * 4096).astype(int).tolist(), "scale": 4096, "bytes": small.stat().st_size}))
    sessions = {name: ort.InferenceSession(str(path), providers=["CPUExecutionProvider"]) for name, path in (("full", full), ("small", small))}
    print(lang, {name: round(path.stat().st_size / 1e6, 1) for name, path in (("full", full), ("small", small))}, flush=True)
    g2p = EspeakG2P(language="de" if lang == "de" else "en-us")
    for i, text in enumerate(TRY[lang]):
        phonemes = g2p(text if text[-1] in ".!?" else text + ".")[0]
        tokens = np.array([[0, *[model.vocab[p] for p in phonemes if p in model.vocab], 0]], dtype=np.int64)
        for name, session in sessions.items():
            began = time.time()
            wave, _ = session.run(None, {"input_ids": tokens, "style": style[len(phonemes) - 1].numpy(), "speed": np.array([1.0], dtype=np.float32)})
            took = time.time() - began
            sf.write(out / f"{lang}-{i}-{name}.flac", wave.squeeze(), 24000)
            print(lang, name, text, f"{wave.size / 24000:.2f}s of sound in {took:.2f}s", flush=True)
    (out / f"{lang}-try.json").write_text(json.dumps([[t, [int(x) for x in [0, *[model.vocab[p] for p in g2p(t if t[-1] in ".!?" else t + ".")[0] if p in model.vocab], 0]]] for t in TRY[lang]]))
    full.unlink()
