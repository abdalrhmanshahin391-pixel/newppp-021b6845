"""Brings the voice and both listeners once, patiently; every later step finds them on the disk:

    python fetch.py lines.json <ja|ko> <part> <parts>
"""
import time

from faster_whisper import download_model
from huggingface_hub import snapshot_download

from common import MODEL, SECOND_EAR

for bring in (lambda: snapshot_download(MODEL), lambda: snapshot_download(SECOND_EAR), lambda: download_model("large-v3-turbo")):
    for wait in (60, 180, 420, 900, 0):  # the host answers only so many machines at a time
        try:
            bring()
            break
        except Exception as problem:
            print("not yet:", repr(problem)[:200], flush=True)
            if not wait:
                raise
            time.sleep(wait)
