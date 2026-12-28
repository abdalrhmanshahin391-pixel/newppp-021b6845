set -u
sudo docker run --rm voicevox/voicevox_engine:cpu-latest ls -la /opt/voicevox_engine /opt/voicevox_core 2>/dev/null | head -60 || true
sudo docker run --rm --entrypoint bash voicevox/voicevox_engine:cpu-latest -c 'find / -name "*.vvm" -not -path "/proc/*" | head -40; find / -maxdepth 3 -name "*onnxruntime*" -not -path "/proc/*" | head; cat /opt/voicevox_engine/run 2>/dev/null | head -5; ls /opt' 
sudo docker image inspect voicevox/voicevox_engine:cpu-latest | jq -c '.[0].Config.Entrypoint,.[0].Config.Cmd,.[0].Config.Env,.[0].Config.Labels'
curl -s https://api.github.com/repos/VOICEVOX/voicevox_nemo_engine/releases/latest | jq -r '.tag_name, (.assets[]|"\(.name) \(.size)")' | head -30
