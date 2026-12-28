set -f
set -u
if [ "$1" = pack ]; then sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1; shift; pip install -q numpy soundfile; python experiments/japanese-voice/pack.py "$@"; exit; fi
sudo apt-get update -qq; sudo apt-get install -y -qq ffmpeg >/dev/null 2>&1
if [ "$1" = one ]; then pip install -q faster-whisper "pyopenjtalk-plus" praat-parselmouth soundfile numpy 2>&1 | tail -1
else pip install -q torch==2.6.0 torchaudio==2.6.0 --index-url https://download.pytorch.org/whl/cpu; pip install -q "nemo_toolkit[asr]" pyopenjtalk-plus praat-parselmouth soundfile 2>&1 | tail -1; fi
python experiments/japanese-voice/judge.py "$@"
