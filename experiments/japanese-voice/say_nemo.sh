# VOICEVOX Nemo (credit "VOICEVOX Nemo"): the official engine release, its own voices.
set -eu
curl -sL -o e.7z https://github.com/VOICEVOX/voicevox_nemo_engine/releases/download/0.26.0/voicevox_engine-linux-cpu-x64-0.26.0.7z.001
mkdir engine && 7z x -y -oengine e.7z >/dev/null; RUN=$(find engine -name run -type f | head -1); chmod +x "$RUN"
("$RUN" --host 127.0.0.1 --port 50121 > engine.log 2>&1 &)
for i in $(seq 60); do curl -s localhost:50121/version && break; sleep 2; done
curl -s localhost:50121/speakers | jq -c '.[]|[.name,(.styles|map(.id))]'
pip install -q numpy soundfile requests
python experiments/japanese-voice/say_nemo.py
