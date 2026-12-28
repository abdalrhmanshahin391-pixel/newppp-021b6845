# piper-plus: a very small voice (40 MB) that takes the accents of OpenJTalk; css10 (public domain, base CC BY 4.0) and Tsukuyomi-chan (credit).
set -u
pip install -q "piper-plus" soundfile huggingface_hub onnxruntime 2>&1 | tail -2
python - <<'P'
from huggingface_hub import HfApi, hf_hub_download
import onnxruntime as ort, json
for r in ["ayousanz/piper-plus-css10-ja-6lang","ayousanz/piper-plus-tsukuyomi-chan"]:
    fs=[(s.rfilename,s.size) for s in HfApi().model_info(r,files_metadata=True).siblings]; print(r,fs)
    f=[a for a,_ in fs if a.endswith('.onnx')][0]; s=ort.InferenceSession(hf_hub_download(r,f)); print(f,[(i.name,i.shape,i.type) for i in s.get_inputs()],[(o.name,o.shape) for o in s.get_outputs()])
    c=json.load(open(hf_hub_download(r,'config.json'))); print({k:v for k,v in c.items() if k!='phoneme_id_map'}); print(c.get('phoneme_id_map'))
P
pip show -f piper-plus | grep -i "\.py" | head -60
D=$(python -c "import piper,os;print(os.path.dirname(piper.__file__))" 2>/dev/null || python -c "import piper_plus,os;print(os.path.dirname(piper_plus.__file__))"); ls -R $D | head -60; for f in $(grep -rl "pyopenjtalk" $D --include=*.py); do echo "== FILE $f"; cat $f | head -420; done
