# Kokoro (Apache 2.0): the very model that already runs on the learner's device, with its pitch led by the accents.
set -eu
curl -sL -o en.onnx https://github.com/abdalrhmanshahin391-pixel/newppp-021b6845/releases/download/shadowing-voice-v1/en.onnx
pip install -q numpy soundfile onnx onnxruntime
python experiments/japanese-voice/say_kokoro.py
