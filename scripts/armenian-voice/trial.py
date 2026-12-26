"""Two open voices read the same Armenian texts; an open recogniser that knows Armenian writes down
what it hears. Also: real people's recordings through the same recogniser, as the yardstick."""
import io, json, re, subprocess, sys, time, unicodedata, urllib.request, zipfile
import numpy as np, soundfile as sf, torch
from huggingface_hub import hf_hub_download, snapshot_download

torch.set_num_threads(4)
engine = sys.argv[1]
HARD = """գրել|մարդ|ընկեր|երեք|որտեղ|ուզում եմ|մարդիկ գրքեր են գրում։|Երբ եմ գրում, լույս է պետք։
ոսկի|եղբայր|Ո՞ւր ես գնում, եղբայր։|տասը թաս|դուր, տուր, թուր|կող, քող, գող|պար, փառք, բառ|ջուր, ճուտ, չոր
տասը|թափանցիկ|կին|քույր|քիթ|պապիկ|փոքր|ծառ|ցավ|ճանապարհ|չորս|թեյ|տուն|կատու|քաղաք|աղջիկ|լեռ|առավոտ|հաց|հինգ|ձեռք|ղեկ|դուռ|թերթ|փող|պատ|ծաղիկ|ցանց
ճաշ|չափ|ջերմ|ծով|ցուրտ|ձյուն|ծեր ձին ցորեն է ուտում։|սառը սարեր|քար և քառասուն|ռուսերեն|ղեկավար խաղաղ քաղաքում|ժամը երեքն է։
Ինչո՞ւ չես գալիս։|Արի՛ այստեղ։|Ի՜նչ գեղեցիկ օր է։|Այսօր շաբաթ է, և ես տանը չեմ աշխատում։|մկրտություն|խնձոր|ընդունել|օդանավակայան""".replace("\n", "|").split("|")
texts = [t for _, t in json.load(open("texts.json"))] + HARD


def letters(t):
    t = unicodedata.normalize("NFC", t).lower().replace("և", "եվ").replace("եւ", "եվ")
    return re.sub(r"[^\u0561-\u0587 ]", "", re.sub(r"[՛՜՞]", "", t)).split()


def distance(a, b):
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


from transformers import AutoModel
ears = AutoModel.from_pretrained("ai-sage/GigaAM-Multilingual-v2", revision="rnnt", trust_remote_code=True).eval()


def hear(audio, rate):
    quiet = np.zeros(int(rate * 0.4), dtype=np.float32)
    sf.write("a.wav", np.concatenate([quiet, audio, quiet]), rate)
    subprocess.run("ffmpeg -v error -y -i a.wav -ar 16000 -ac 1 b.wav", shell=True, check=True)
    for tag in ("hy", "auto"):
        try:
            with torch.no_grad():
                return ears.transcribe("b.wav", language=tag)["raw"].text
        except Exception as e:
            print("tag", tag, repr(e)[:300])


def report(name, pairs, show=True):
    ce = cn = we = wn = 0
    for text, heard in pairs:
        a, b = letters(text), letters(heard or "")
        c = distance("".join(a), "".join(b)); ce += c; cn += len("".join(a))
        we += distance(a, b); wn += len(a)
        if show and c: print(f"   {c:2d}  {text}  →  {heard}")
    print(f"== {name}: letters wrong {100*ce/cn:.1f}%  words wrong {100*we/wn:.1f}%  of {len(pairs)} texts", flush=True)


if engine == "people":
    import pyarrow.parquet as pq
    t = pq.read_table(hf_hub_download("google/fleurs", "parquet-data/hy_am/test-00000-of-00001.parquet", repo_type="dataset")).slice(0, 40).to_pylist()
    print([k for k in t[0]])
    pairs = []
    for r in t:
        a, sr = sf.read(io.BytesIO(r["audio"]["bytes"]), dtype="float32")
        if len(a) / sr < 20: pairs.append((r["transcription"], hear(a, sr)))
    report("people (FLEURS)", pairs)

if engine == "silero":
    urllib.request.urlretrieve("https://models.silero.ai/models/tts/ru/v5_cis_base_nostress.pt", "voice.pt")
    model = torch.package.PackageImporter("voice.pt").load_pickle("tts_models", "model")
    p = model.packages[0]
    for k, v in vars(p).items():
        if re.search(r"[\u0531-\u0587]", str(v)): print("ATTR", k, str(v)[:3000])
    base = lambda t: re.sub(r"[՛՜՞]", "", t.lower()).replace("։", "?" if "՞" in t else ".").replace("՝", ",")
    def by_sound(t, first_e="յէ", first_o="վօ"):
        def one(m):
            w = m[0]
            w = w.replace("ու", "\1")
            if w in ("եմ", "ենք", "եք", "են", "ես"): w = "է" + w[1:]
            if w[0] == "ե": w = first_e + w[1:]
            if w[0] == "ո" and w not in ("ով", "ովքեր"): w = first_o + w[1:]
            if w[0] == "և": w = "յէվ" + w[1:]
            return w.replace("և", "էվ").replace("ե", "է").replace("ո", "օ").replace("\1", "ու")
        return re.sub(r"[ա-և]+", one, base(t))
    CYR = dict(p.ext_alph["hye"], ե="э", և="эв")
    I = re.compile(r"(եմ|ամ|ցի|ցա|էի)(?![ա-և])")
    def cyr(t, over):
        plain = base(t)
        def one(m):
            w = m[0]
            pronoun = w == "ես" and (not re.search("[ա-և]", plain[:m.start()]) or (I.search(plain) and "դու" not in plain))
            out = ""
            if w in ("եմ", "ենք", "եք", "են") or (w == "ես" and not pronoun): out, w = "э", w[1:]
            elif w[0] in "եև": out, w = "йэ" + ("в" if w[0] == "և" else ""), w[1:]
            elif w[0] == "ո" and w[:2] != "ու" and w not in ("ով", "ովքեր"): out, w = "во", w[1:]
            w = w.replace("ու", "у")
            return out + "".join(over.get(c, CYR.get(c, c)) for c in w)
        return re.sub(r"[ա-և]+", one, plain)
    puff = {"թ": "тh", "ք": "кh", "փ": "пh", "ց": "цh", "չ": "чh"}
    hard = {"տ": "т'", "կ": "к'", "պ": "п'", "ծ": "ц'", "ճ": "ч'"}
    ways = {
        "plain": lambda t: cyr(t, {}),
        "puff": lambda t: cyr(t, puff),
        "hard": lambda t: cyr(t, hard),
        "gh and rr": lambda t: cyr(t, {"ղ": "ғ", "ռ": "рр"}),
        "gh g": lambda t: cyr(t, {"ղ": "г", "ծ": "ць", "հ": "һ"}),
        "all": lambda t: cyr(t, {**puff, **hard, "ղ": "ғ", "ռ": "рр", "հ": "һ"}),
    }
    for name, way in ways.items():
        pairs, failed, start = [], 0, time.time()
        for n, t in enumerate(texts):
            try:
                if n < 2 or t == HARD[-1]: print("SAID", way(t))
                a = model.apply_tts(text=way(t), speaker="hye_zara", sample_rate=24000).numpy()
                pairs.append((t, hear(a, 24000)))
            except Exception as e:
                failed += 1; print("failed", t, repr(e)[:200])
        report(f"silero, {name} (failed {failed}, {time.time()-start:.0f}s)", pairs)
    a = model.apply_tts(text="բարև ձեզ. ես ամեն առավոտ քայլում եմ այգում. այնտեղ ծառեր կան, թռչուններ ու շատ ծաղիկներ. հետո տուն եմ գնում և թեյ եմ խմում.", speaker="hye_zara", sample_rate=48000).numpy()
    sf.write("ref.wav", a, 48000)

if engine == "sonabo":
    urllib.request.urlretrieve("https://models.silero.ai/models/tts/ru/v5_cis_base_nostress.pt", "voice.pt")
    model = torch.package.PackageImporter("voice.pt").load_pickle("tts_models", "model")
    a = model.apply_tts(text="բարև ձեզ. ես ամեն առավոտ քայլում եմ այգում. այնտեղ ծառեր կան, թռչուններ ու շատ ծաղիկներ. հետո տուն եմ գնում և թեյ եմ խմում.", speaker="hye_zara", sample_rate=24000).numpy()
    sf.write("ref.wav", a, 24000)
    from qwen_tts import Qwen3TTSModel
    m = Qwen3TTSModel.from_pretrained("davitlive5/sonabo-v1", device_map="cpu", dtype=torch.float32)
    voice = m.create_voice_clone_prompt(ref_audio="ref.wav", x_vector_only_mode=True)
    torch.manual_seed(1)
    pairs, sound, start = [], 0, time.time()
    for t in texts:
        said = t if t[-1] in "։,." else t + "։"
        wavs, sr = m.generate_voice_clone(text=[said], language=["Auto"], voice_clone_prompt=voice, non_streaming_mode=True, temperature=0.6, max_new_tokens=len(t) * 2 + 60)
        sound += len(wavs[0]) / sr
        pairs.append((t, hear(np.asarray(wavs[0], dtype=np.float32), sr)))
        if time.time() - start > 45 * 60: break
    print(f"{sound:.0f}s of sound in {time.time()-start:.0f}s")
    report("sonabo", pairs)
