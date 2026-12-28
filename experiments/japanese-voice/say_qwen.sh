set -eu
pip install -q torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu
sudo apt-get update -qq; sudo apt-get install -y -qq sox >/dev/null 2>&1; pip install -q qwen-tts==0.1.1 soundfile 2>&1 | tail -1
python experiments/japanese-voice/say_qwen.py
