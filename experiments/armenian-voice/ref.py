"""Makes ref.wav, the short recording that gives the Armenian voice its timbre. Only computer-made voices are
used for it (Kokoro, Apache 2.0; Silero), so that no real person is imitated. Runs apart from make.py,
because Kokoro wants other versions.

    python ref.py <heart|michael|fenrir|zara>
"""
import sys, urllib.request
import numpy as np, soundfile as sf, torch

who = sys.argv[1]
if who == "zara":
    urllib.request.urlretrieve("https://models.silero.ai/models/tts/ru/v5_cis_base_nostress.pt", "voice.pt")
    silero = torch.package.PackageImporter("voice.pt").load_pickle("tts_models", "model")
    ref = silero.apply_tts(text="բարև ձեզ. ես ամեն առավոտ քայլում եմ այգում. այնտեղ ծառեր կան, թռչուններ ու շատ ծաղիկներ. հետո տուն եմ գնում և թեյ եմ խմում.", speaker="hye_zara", sample_rate=24000).numpy()
else:
    from kokoro import KPipeline
    said = "Every morning I walk slowly through the garden, where there are old trees, small birds and many flowers. Then I go home, make a cup of tea and read a good book by the window."
    ref = np.concatenate([np.asarray(r.audio) for r in KPipeline(lang_code="a")(said, voice={"heart": "af_heart", "michael": "am_michael", "fenrir": "am_fenrir"}[who])])
sf.write("ref.wav", ref, 24000)
print(f"ref.wav: {who}, {len(ref) / 24000:.1f}s")
