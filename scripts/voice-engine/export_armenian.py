"""The Armenian voice for a learner's device: hy.onnx (eight-bit) and hy.json for public/voice-engine.

    python export_armenian.py <output folder> <voice+voice+...>

Kokoro (Apache 2.0) was never taught Armenian, but it knows nearly all of its sounds; a mix of its own
voices says them best. It garbles a word that stands alone, so the page has it say a few words first
(LEAD in src/lib/voice/phonemes.ts). This model takes one more input for that, `from`: the symbol to
start the sound at. Everything before it is only thought through, not turned into sound, which is
where nearly all the time goes.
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
        kept += [numpy_helper.from_array(small, f"{table.name}_s8"), numpy_helper.from_array(scale, f"{table.name}_scale"), numpy_helper.from_array(np.zeros_like(scale, dtype=np.int8), f"{table.name}_zero")]
        nodes.append(onnx.helper.make_node("DequantizeLinear", [f"{table.name}_s8", f"{table.name}_scale", f"{table.name}_zero"], [table.name], axis=0))
        print("smaller:", table.name[:60], value.shape)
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
    ids = torch.LongTensor([[0, *range(1, 40), 0]])
    # Begun at the first symbol, it must say exactly what the original does.
    torch.manual_seed(0)
    before = plain.forward_with_tokens(ids, style[38], 1.0)
    torch.manual_seed(0)
    after = wrapped(ids, style[38], torch.tensor([0]))
    assert torch.equal(before[1], after[1]) and before[0].shape == after[0].shape, (before[0].shape, after[0].shape)
    print("from the start: same timing; loudest difference", float((before[0] - after[0]).abs().max()))
    full, small = out / "hy-full.onnx", out / "hy.onnx"
    torch.onnx.export(
        wrapped, (ids, style[38], torch.tensor([5])), str(full), opset_version=17,
        input_names=["input_ids", "style", "from"], output_names=["waveform", "duration"],
        dynamic_axes={"input_ids": {1: "n"}, "waveform": {0: "t"}, "duration": {0: "n"}}, do_constant_folding=True, dynamo=False,
    )
    quantize_dynamic(str(full), str(small), weight_type=QuantType.QUInt8)
    print("eight-bit:", round(small.stat().st_size / 1e6, 1), "MB")
    small.with_name("hy-plain.onnx").write_bytes(small.read_bytes())
    shrink(str(small))
    print("smaller tables:", round(small.stat().st_size / 1e6, 1), "MB")
    kept = style[:130].squeeze(1).numpy()
    (out / "hy.json").write_text(json.dumps({"vocab": model.vocab, "style": np.round(kept * 4096).astype(int).tolist(), "scale": 4096, "bytes": small.stat().st_size}))
