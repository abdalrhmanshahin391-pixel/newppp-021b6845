"""The Armenian voice for a learner's device: hy.onnx (eight-bit) and hy.json for public/voice-engine.

    python export_armenian.py <output folder> <voice+voice+...>

Kokoro (Apache 2.0) was never taught Armenian, but it knows nearly all of its sounds; a mix of its own
voices says them best. It garbles a word that stands alone, so the page has it say a few words first
(LEAD in src/lib/voice/phonemes.ts). This model takes one more input for that, `from`: the symbol to
start the sound at. Everything before it is only thought through, not turned into sound, which is
where nearly all the time goes.

The part that draws the sound evens each of its layers over the whole line (instance normalisation), so a
line begun later came out different, and worse. Here each layer keeps the mean and spread it had, on
average, over the lines below: then a word sounds the same whether its lead is drawn or not.
"""
import json
import pathlib
import sys

import numpy as np
import onnx
import torch
from huggingface_hub import hf_hub_download
from kokoro import KModel
from onnx import numpy_helper
from onnxruntime.quantization import QuantType, quantize_dynamic

sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / "voice-library"))
from kokoro_weights import BASE

# The direction of a silent point is 0/0 in the exported model (see export_engine.py).
_atan2 = torch.atan2
torch.atan2 = lambda y, x: _atan2(y, torch.where((x == 0) & (y == 0), torch.ones_like(x), x))


# Lesson words and sentences as phonemesOf() writes them, to take the average over.
LEAD = "himˈa mˌiasˈin asˈum enkʰ hˌajeɾˈen bˈarə, "
WORDS = """
mˌiasˈin.
kitʰˈar.
jeʁbˈajr.
aʃˈun.
arxxˈiv.
hˌiʃoʁutʰjˈun.
seʁmˈel.
jˌerkɾaʃˈarʒ.
əzbosˈankʰ.
əndhˌanɾaʦʰnˈel.
xxnamˈoʁ.
xxˌavaɾˈum.
aʁvˈor.
haʃvˈiʧʰ.
vˌerʦanˈel.
""".split("\n")[1:-1]
LINES = """
baɾˈi lˈujs, tikˈin mˌaɾiˈam.
nəɾˌankʰ mˈeʦ tˈun unˈen.
ənkeɾˈoʤs tˈunə kˌajaɾanˈi mˈot ˈe.
təveʦʰˈi, talˈis ˈem, kətˈam.
na ajsˈor ʧʰˈi ˌaʃxxatˈum.
nˌeɾeʦʰˈekʰ, jes ʃˈat ˈem əʃtapˈum.
tˌatikˈi tˈortʰə ʃˈat hamˈeʁ ˈer.
na ɡanɡˈur mazˈer jˈev kanˈaʧʰ aʧʰkʰˈeɾ unˈi.
mˈer dəpɾoʦʰˈum hˌamazɡˈest ʧʰəkˈar.
fˈilmə jerkˈaɾ eɾ ˈu ʣˌanʣɾalˈi.
ˈinʣ mi əspitˈak ʦəɾˈar təvˈekʰ.
jes kəmnajˈi, bˈajʦʰ ɡˈorʦ unˈem.
ʧʰəɡitˈem, tʰˈe ˈinʧʰ asˈel.
ʧˌanaparhˈi jerkˈu koʁmˈum ˌaɾevˌaʦaʁiknˈeɾ eˈin aʧˈum.
ajsˈor jes ɡˌerhoɡnˈaʦ ˈem.
kʰamˈin vˌeɾakanɡnvˈoʁ resˈurs ˈe.
""".split("\n")[1:-1]


class Steady(torch.nn.Module):
    """An instance normalisation that uses the mean and spread it was shown before."""

    def __init__(self, seen):
        super().__init__()
        mean, spread = (torch.stack(part).mean(0) for part in zip(*seen))
        self.register_buffer("mean", mean)
        self.register_buffer("spread", spread)

    def forward(self, x):
        return (x - self.mean) / self.spread


def steady(model, voice):
    """Shows the sound-drawing part the lines, and fixes what each of its layers saw."""
    seen = {}

    def look(name):
        def hook(layer, given):
            x = given[0]
            seen.setdefault(name, []).append((x.mean(2, keepdim=True), torch.sqrt(x.var(2, keepdim=True, unbiased=False) + layer.eps)))
        return hook

    layers = {name: layer for name, layer in model.decoder.named_modules() if isinstance(layer, torch.nn.InstanceNorm1d)}
    hooks = [layer.register_forward_pre_hook(look(name)) for name, layer in layers.items()]
    for line in [*(LEAD + word for word in WORDS), *LINES]:
        symbols = [model.vocab[s] for s in line if s in model.vocab]
        with torch.no_grad():
            model.forward_with_tokens(torch.LongTensor([[0, *symbols, 0]]), voice[len(symbols) - 1], 1.0)
    for hook in hooks:
        hook.remove()
    for name, layer in layers.items():
        assert torch.all(layer.weight == 1) and torch.all(layer.bias == 0), name
        parent, _, last = name.rpartition(".")
        setattr(model.decoder.get_submodule(parent), last, Steady(seen[name]))
    print("steady layers:", len(layers))


class FromHere(torch.nn.Module):
    """KModel.forward_with_tokens of kokoro 0.9.4, with the sound begun at the symbol `start`."""

    def __init__(self, model):
        super().__init__()
        self.m = model

    def forward(self, ids, style, start):
        m, n = self.m, ids.shape[1]
        lengths = torch.full((1,), n, dtype=torch.long)
        mask = torch.gt(torch.arange(n).unsqueeze(0) + 1, lengths.unsqueeze(1))
        thought = m.bert_encoder(m.bert(ids, attention_mask=(~mask).int())).transpose(-1, -2)
        tone, timbre = style[:, 128:], style[:, :128]
        d = m.predictor.text_encoder(thought, tone, lengths, mask)
        x, _ = m.predictor.lstm(d)
        frames = torch.round(torch.sigmoid(m.predictor.duration_proj(x)).sum(axis=-1)).clamp(min=1).long().squeeze(0)
        steps = torch.repeat_interleave(torch.arange(n), frames)
        placed = torch.zeros((n, steps.shape[0]))
        placed[steps, torch.arange(steps.shape[0])] = 1
        placed = placed.unsqueeze(0)
        pitch, energy = m.predictor.F0Ntrain(d.transpose(-1, -2) @ placed, tone)
        said = m.text_encoder(ids, lengths, mask) @ placed
        # Pitch and energy come twice as fine as the sounds.
        cut = torch.cat([torch.zeros(1, dtype=torch.long), torch.cumsum(frames, 0)]).index_select(0, start)
        at = torch.arange(said.shape[2])
        here = at[at >= cut]
        fine = torch.stack([here * 2, here * 2 + 1], 1).reshape(-1)
        wave = m.decoder(said.index_select(2, here), pitch.index_select(1, fine), energy.index_select(1, fine), timbre)
        return wave.squeeze(), frames


def shrink(path):
    """The large tables quantize_dynamic leaves in full are stored in eight bits too, and unpacked when the model opens."""
    model = onnx.load(path)
    kept, nodes = [], []
    for table in model.graph.initializer:
        value = numpy_helper.to_array(table)
        if value.dtype != np.float32 or value.size < 20000 or value.ndim < 2:
            kept.append(table)
            continue
        scale = np.maximum(np.abs(value).reshape(value.shape[0], -1).max(1), 1e-9).astype(np.float32) / 127
        small = np.round(value / scale.reshape(-1, *[1] * (value.ndim - 1))).astype(np.int8)
        kept += [numpy_helper.from_array(small, f"{table.name}_small"), numpy_helper.from_array(scale.reshape(-1, *[1] * (value.ndim - 1)), f"{table.name}_by")]
        nodes.append(onnx.helper.make_node("Cast", [f"{table.name}_small"], [f"{table.name}_wide"], to=onnx.TensorProto.FLOAT))
        nodes.append(onnx.helper.make_node("Mul", [f"{table.name}_wide", f"{table.name}_by"], [table.name]))
    del model.graph.initializer[:]
    model.graph.initializer.extend(kept)
    old = list(model.graph.node)
    del model.graph.node[:]
    model.graph.node.extend(nodes + old)
    onnx.save(model, path)


if __name__ == "__main__":
    out, names = pathlib.Path(sys.argv[1]), sys.argv[2].split("+")
    out.mkdir(parents=True, exist_ok=True)
    plain = KModel(repo_id=BASE)
    # The browser's version draws the sound without complex numbers; everything else is the same.
    model = KModel(repo_id=BASE, disable_complex=True)
    missing, extra = model.load_state_dict(plain.state_dict(), strict=False)
    assert all(".stft." in k for k in [*missing, *extra]), (missing, extra)
    model.eval()
    voices = [torch.load(hf_hub_download(BASE, f"voices/{name}.pt"), map_location="cpu", weights_only=True) for name in names]
    style = sum(voices) / len(voices)
    wrapped = FromHere(model).eval()
    if "as-it-was" not in sys.argv:
        steady(model, style)
    ids = torch.LongTensor([[0, *range(1, 40), 0]])
    full, small = out / "hy-full.onnx", out / "hy.onnx"
    torch.onnx.export(
        wrapped, (ids, style[38], torch.tensor([5])), str(full), opset_version=17,
        input_names=["input_ids", "style", "from"], output_names=["waveform", "duration"],
        dynamic_axes={"input_ids": {1: "n"}, "waveform": {0: "t"}, "duration": {0: "n"}}, do_constant_folding=True, dynamo=False,
    )
    mode = next((a[5:] for a in sys.argv if a.startswith("mode=")), "all")
    kinds = {"all": None, "noconv": ["MatMul", "Gemm", "LSTM", "Gather"], "lstm": ["LSTM"]}
    if mode == "none":
        small.write_bytes(full.read_bytes())
    else:
        quantize_dynamic(str(full), str(small), weight_type=QuantType.QUInt8, op_types_to_quantize=kinds[mode], per_channel=mode != "all")
    print("eight-bit:", round(small.stat().st_size / 1e6, 1), "MB")
    shrink(str(small))
    print("smaller tables:", round(small.stat().st_size / 1e6, 1), "MB")
    kept = style[:130].squeeze(1).numpy()
    (out / "hy.json").write_text(json.dumps({"vocab": model.vocab, "style": np.round(kept * 4096).astype(int).tolist(), "scale": 4096, "bytes": small.stat().st_size}))
