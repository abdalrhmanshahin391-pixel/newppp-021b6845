"""Look inside: how the voice reads Armenian letters, and which open recognisers know Armenian."""
import re, zipfile, urllib.request
import torch
from huggingface_hub import HfApi, dataset_info, list_repo_files

URL = "https://models.silero.ai/models/tts/ru/v5_cis_base_nostress.pt"
urllib.request.urlretrieve(URL, "voice.pt")
z = zipfile.ZipFile("voice.pt")
for n in z.namelist():
    if n.endswith(".py"):
        s = z.read(n).decode("utf-8", "replace")
        print("FILE", n, len(s))
        for i, line in enumerate(s.split("\n")):
            if re.search(r"[\u0531-\u0587]|hye|armen", line):
                print(f"  {i}: {line[:1500]}")
model = torch.package.PackageImporter("voice.pt").load_pickle("tts_models", "model")
print([s for s in model.speakers if "hye" in s])
print({k: (v if len(str(v)) < 1500 else str(v)[:1500]) for k, v in vars(model).items() if not k.startswith("_") and k not in ("speakers",)})
api = HfApi()
for m in list(api.list_models(filter=["hy", "automatic-speech-recognition"], sort="downloads", limit=30, cardData=True)):
    print(m.id, m.downloads, (m.card_data or {}).get("license") if m.card_data else None)
for m in list(api.list_models(filter=["hy", "text-to-speech"], sort="downloads", limit=30, cardData=True)):
    print("TTS", m.id, m.downloads, (m.card_data or {}).get("license") if m.card_data else None)
print([f for f in list_repo_files("google/fleurs", repo_type="dataset") if "hy_am" in f])
