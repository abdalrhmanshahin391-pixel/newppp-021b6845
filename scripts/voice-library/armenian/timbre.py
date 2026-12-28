"""Makes timbre.wav, the ten seconds that give the Armenian voice its timbre: the computer-made voice
Michael (Kokoro, Apache 2.0), so that no real person is imitated. Apart from read.py, because Kokoro
wants other versions of the same libraries."""
import numpy as np
import soundfile as sf
from kokoro import KPipeline

SAID = "Every morning I walk slowly through the garden, where there are old trees, small birds and many flowers. Then I go home, make a cup of tea and read a good book by the window."
sf.write("timbre.wav", np.concatenate([np.asarray(said.audio) for said in KPipeline(lang_code="a")(SAID, voice="am_michael")]), 24000)
