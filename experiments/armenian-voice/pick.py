"""Picks the texts of the listening test from the published Armenian lessons (drizzle/migrations 0072-0076):
LISTEN is what a person hears, the rest only measures. Every text must stand in the lessons as it is."""
import glob, json, random, re, sys

LISTEN = """w|բարև ձեզ
w|շնորհակալություն
w|ցտեսություն
w|խնդրեմ
w|ջուր
w|ճաշ
w|չորս
w|ծիրան
w|ցուրտ
w|ձյուն
w|թեյ
w|տուն
w|դուռ
w|քույր
w|կին
w|գիրք
w|փոքր
w|պապիկ
w|ղեկավար
w|խաղող
s|Ժամը քանի՞սն է։
s|Քանի՞ տարեկան է քո եղբայրը։
s|Ներեցեք, վերելակը չի աշխատում։
s|Պապիկը իր թոռներին հեքիաթ է պատմում։
s|Այս տարի շատ հնարավորություններ կունենանք։
s|Արեգակի շուրջը պտտվում է ութ մոլորակ։
s|Հին դուռը ճռռոցով բացվեց։
s|Տարիներ անց ոխը մոռացվեց, իսկ ընկերությունը մնաց։"""

known = {}
for path in sorted(glob.glob("drizzle/migrations/007[2-6]_armenian_*.sql")):
    level = re.search(r"armenian_(..)", path)[1]
    for body in re.findall(r"\$json\$(.*?)\$json\$", open(path, encoding="utf-8").read(), re.S):
        try:
            rows = json.loads(body)
        except ValueError:
            continue
        for row in rows if isinstance(rows, list) else []:
            if not isinstance(row, dict):
                continue
            for word in row.get("words") or []:
                known.setdefault(word["word"], ("w", level, word["meaning"]))
                known.setdefault(word["example"], ("s", level, word["example_ar"]))
            for line in row.get("sentences") or []:
                known.setdefault(line["text"], ("s", level, line.get("ar") or line.get("meaning") or ""))
listen = [line.split("|")[1] for line in LISTEN.split("\n")]
missing = [t for t in listen if t not in known]
if missing:
    sys.exit(f"not in the lessons: {missing}")
random.seed(7)
rest = [t for t in known if t not in listen and not re.search(r"\d|…", t)]
words = random.sample([t for t in rest if known[t][0] == "w"], 40)
lines = random.sample([t for t in rest if known[t][0] == "s"], 32)
out = [dict(text=t, kind=known[t][0], level=known[t][1], ar=known[t][2], listen=t in listen) for t in listen + words + lines]
# A second hundred that nothing was tuned on.
random.seed(11)
used = {x["text"] for x in out}
rest = [t for t in rest if t not in used]
fresh = random.sample([t for t in rest if known[t][0] == "w"], 60) + random.sample([t for t in rest if known[t][0] == "s"], 40)
json.dump([dict(text=t, kind=known[t][0], level=known[t][1], ar=known[t][2], listen=False) for t in fresh], open("fresh.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump(out, open("texts.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print(len(out), "texts;", sum(x["listen"] for x in out), "to listen to")
