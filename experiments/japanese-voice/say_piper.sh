set -eu
pip install -q "piper-plus" soundfile huggingface_hub onnxruntime 2>&1 | tail -1
python experiments/japanese-voice/say_piper.py
