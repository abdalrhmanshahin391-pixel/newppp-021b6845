"""The French and Spanish voices for a learner's device: what public/voice-engine/<lang>.json says of them.

    python export_style.py public/voice-engine

Both speak with the English model (en.onnx, see export_engine.py), so nothing but their style is new: a
device that has the English voice has theirs, too.
"""
import json
import pathlib
import sys

import numpy as np
import torch
from huggingface_hub import hf_hub_download

folder = pathlib.Path(sys.argv[1])
english = json.loads((folder / "en.json").read_text())
for lang, voice in (("fr", "ff_siwis"), ("es", "ef_dora")):
    style = torch.load(hf_hub_download("hexgrad/Kokoro-82M", f"voices/{voice}.pt"), map_location="cpu", weights_only=True)
    kept = style[: len(english["style"])].squeeze(1).numpy()
    rows = np.round(kept * english["scale"]).astype(int).tolist()
    (folder / f"{lang}.json").write_text(json.dumps({**english, "style": rows}))
    print(lang, kept.shape)
