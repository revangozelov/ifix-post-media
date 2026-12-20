# Səsi yenidən yazıya çevirir ki, agent modelin artıq söz deyib-demədiyini görsün
import subprocess, sys
import numpy as np
from faster_whisper import WhisperModel
raw = subprocess.run(["ffmpeg", "-nostdin", "-v", "error", "-i", sys.argv[1], "-f", "f32le", "-ar", "16000", "-ac", "1", "-"], capture_output=True, check=True).stdout
segs, _ = WhisperModel("small.en", device="cpu", compute_type="int8").transcribe(np.frombuffer(raw, np.float32), condition_on_previous_text=False)
print(" ".join(s.text.strip() for s in segs))
