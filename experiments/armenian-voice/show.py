"""Prints the clips to listen to in the log, as small MP3s in base64 (the job may write nothing else)."""
import base64, json, subprocess, sys
who = sys.argv[1]
rows = [r for r in json.load(open(f"{sys.argv[2]}/rows.json", encoding="utf-8")) if r["listen"]]
pack = []
for r in rows:
    mp3 = subprocess.run(["ffmpeg", "-v", "error", "-i", f"{sys.argv[2]}/{r['n']:03d}.wav", "-af", "loudnorm=I=-18:TP=-2", "-ar", "24000", "-ac", "1", "-b:a", "48k", "-f", "mp3", "-"], capture_output=True, check=True).stdout
    pack.append(dict(text=r["text"], ar=r["ar"], kind=r["kind"], level=r["level"], take=r["best"]["take"], heard=r["best"]["heard"], second=r.get("second"), mp3=base64.b64encode(mp3).decode()))
data = base64.b64encode(json.dumps(pack).encode()).decode()
for i in range(0, len(data), 6000):
    print(f"PACK {who} {i // 6000:05d} {data[i:i + 6000]}")
