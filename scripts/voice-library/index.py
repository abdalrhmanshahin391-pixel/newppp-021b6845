"""Checks the recorded packs and writes index.json (what each pack holds) and doubts.json."""
import glob
import json
import os
import sys

out = sys.argv[1]
packs, doubts, total = [], [], {"clips": 0, "seconds": 0.0, "timed": 0, "failed": 0, "doubts": 0}
for path in sorted(glob.glob(f"{out}/voice-*.json")):
    names = json.load(open(path))
    packs.append({"file": os.path.basename(path), "clips": len(names), "bytes": sum(len(v) * 3 // 4 for v in names.values())})
for path in glob.glob(f"{out}/doubts-*.json"):
    doubts += json.load(open(path))
for path in glob.glob(f"{out}/sum-*.json"):
    for key, value in json.load(open(path)).items():
        total[key] += value
json.dump({"packs": packs, **total}, open(f"{out}/index.json", "w"))
json.dump(doubts, open(f"{out}/doubts.json", "w"), ensure_ascii=False, indent=0)
print(total, round(sum(p["bytes"] for p in packs) / 1e6), "MB")
print("failed:", [d for d in doubts if "failed" in d][:40])
print("unknown symbols:", sorted({s for d in doubts for s in d.get("unknown", [])}))
