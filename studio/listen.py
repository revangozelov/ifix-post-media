# Səsi yenidən yazıya çevirir ki, agent modelin artıq söz deyib-demədiyini görsün
import sys
from faster_whisper import WhisperModel
segs, _ = WhisperModel("small.en", device="cpu", compute_type="int8").transcribe(sys.argv[1], condition_on_previous_text=False)
print(" ".join(s.text.strip() for s in segs))
