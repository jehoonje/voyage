# The meeting camps' bell (public/assets/sfx/23_plaza_bell.mp3): three strokes of a church-ish bell, made from its
# partials (hum, prime, tierce, quint, nominal and above), each dying away at its own rate, with a little noise
# at each stroke. Made for the game; no outside recording.
#   python3 tools/bell.py && ffmpeg -y -i bell.wav -codec:a libmp3lame -b:a 96k public/assets/sfx/23_plaza_bell.mp3
import numpy as np, wave

sr = 44100; dur = 5.2; t = np.arange(int(sr * dur)) / sr
out = np.zeros_like(t)
f0 = 330.0
partials = [(0.5, 0.35, 2.6), (1.0, 0.55, 1.9), (1.19, 0.35, 1.5), (1.5, 0.25, 1.2), (2.0, 0.45, 1.0), (2.5, 0.18, 0.7), (3.0, 0.14, 0.55), (4.2, 0.08, 0.4)]
for strike, amp0 in [(0.0, 1.0), (1.35, 0.85), (2.7, 0.95)]:
    tt = t - strike; m = tt >= 0; ts = tt[m]
    s = np.zeros_like(ts)
    for r, a, dec in partials:
        f = f0 * r * (1 + 0.0009 * np.sin(2 * np.pi * 4.5 * ts))
        s += a * np.sin(2 * np.pi * f * ts + np.random.rand() * 6.28) * np.exp(-ts / dec)
    s = (s + np.exp(-ts / 0.012) * np.random.randn(len(ts)) * 0.15) * amp0 * np.minimum(1, ts / 0.002)
    out[m] += s
out *= np.minimum(1, (dur - t) / 0.6)
out /= np.max(np.abs(out)) * 1.15
w = wave.open('bell.wav', 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr)
w.writeframes((out * 32767).astype(np.int16).tobytes()); w.close()
