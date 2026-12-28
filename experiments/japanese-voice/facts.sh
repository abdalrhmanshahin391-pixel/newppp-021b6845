# Prints the terms of the free voices, and Kokoro's Japanese voice tables (Apache 2.0) for the log.
set -u
pip install -q huggingface_hub numpy >/dev/null
pip install -q torch==2.6.0 --index-url https://download.pytorch.org/whl/cpu >/dev/null
echo "== voicevox releases"
curl -s https://api.github.com/repos/VOICEVOX/voicevox_vvm/releases/latest | jq -r '.tag_name, (.assets[]|"\(.name) \(.size)")'
curl -s https://api.github.com/repos/VOICEVOX/voicevox_core/releases/latest | jq -r '.tag_name, (.assets[].name)' | head -60
echo "== TERMS"; curl -sL https://raw.githubusercontent.com/VOICEVOX/voicevox_vvm/main/TERMS.txt
echo "== README"; curl -sL https://raw.githubusercontent.com/VOICEVOX/voicevox_vvm/main/README.md
python - <<'P'
import base64, gzip
from huggingface_hub import hf_hub_download, HfApi, ModelCard
import torch, numpy as np
api = HfApi()
for repo in ["ayousanz/piper-plus-css10-ja-6lang","ayousanz/piper-plus-tsukuyomi-chan","ayousanz/piper-plus-base","Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice","litagin/sbv2_koharune_ami","litagin/sbv2_amitaro","litagin/style_bert_vits2_jvnv","kaunista/kaunista-style-bert-vits2-models","RinneAi/Rinne_Style-Bert-VITS2","Aratako/Irodori-TTS-500M-v3","Supertone/supertonic-3"]:
    print("== CARD", repo)
    try:
        print(ModelCard.load(repo).content[:3500])
        print("FILES", [(s.rfilename, s.size) for s in api.model_info(repo, files_metadata=True).siblings][:40])
    except Exception as e: print("ERR", repr(e)[:200])
v = open(hf_hub_download("hexgrad/Kokoro-82M","VOICES.md")).read(); print(v[v.find("### Japanese"):][:2500])
for n in ["jf_alpha","jf_gongitsune","jf_nezumi","jf_tebukuro","jm_kumo"]:
    s = torch.load(hf_hub_download("hexgrad/Kokoro-82M",f"voices/{n}.pt"), weights_only=True).squeeze(1).numpy().astype(np.float16)
    b = base64.b64encode(gzip.compress(s.tobytes())).decode()
    print("STYLE", n, s.shape)
    for i in range(0,len(b),4000): print("STYLE_"+n, b[i:i+4000])
P
