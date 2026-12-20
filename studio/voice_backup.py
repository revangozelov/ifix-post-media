# Ehtiyat səs (Kokoro, Apache 2.0): ElevenLabs açarı olmayanda istifadə olunur. {d}/t.json → {d}/r0.wav ...
import json, os, sys
import soundfile as sf
from kokoro_onnx import Kokoro
d, m = sys.argv[1], os.environ.get("KOKORO_DIR", os.path.expanduser("~/kokoro"))
k = Kokoro(f"{m}/kokoro-v1.0.int8.onnx", f"{m}/voices-v1.0.bin")
for i, t in enumerate(json.load(open(f"{d}/t.json"))):
    s, sr = k.create(t, voice="am_michael", speed=1.06, lang="en-us")
    sf.write(f"{d}/r{i}.wav", s, sr)
