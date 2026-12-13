# Synthesises two of the game's sound effects (python3 tools/sfx-synth.py <out dir>):
#
#   01_jump.mp3       a soft hop: the scuff of a foot pushing off, and a short airy whoosh of the body going up
#                     (cloth and air, no voice), ~0.5 s, rounded at both ends
#   07_swim_loop.mp3  swimming without the splashes: slow swells of water moving past, in time with easy strokes,
#                     a faint trickle on top and the odd small bubble; loops seamlessly (8 s)
#
# Both are levelled to the pack's other files (jump ≈ −22 dB, swim ≈ −30 dB mean) so they sit as quietly.
import sys, subprocess, numpy as np
from scipy.signal import butter, sosfilt, sosfiltfilt

SR = 44100
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
rng = np.random.default_rng(7)

def band(x, lo=None, hi=None, order=2, zero_phase=False):
    if lo and hi: sos = butter(order, [lo, hi], 'bandpass', fs=SR, output='sos')
    elif hi: sos = butter(order, hi, 'lowpass', fs=SR, output='sos')
    else: sos = butter(order, lo, 'highpass', fs=SR, output='sos')
    return sosfiltfilt(sos, x) if zero_phase else sosfilt(sos, x)

def level(x, mean_db):
    rms = np.sqrt(np.mean(x ** 2)) + 1e-12
    return x * (10 ** (mean_db / 20) / rms)

def write(x, name):
    x = np.clip(x, -0.98, 0.98)
    pcm = (x * 32767).astype('<i2').tobytes()
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', '-',
                    '-c:a', 'libmp3lame', '-q:a', '4', f'{OUT}/{name}'], input=pcm, check=True)
    print('wrote', name, f'{len(x) / SR:.2f}s')

# ---------------------------------------------------------------- jump
D = 0.5
t = np.arange(int(SR * D)) / SR
# the push-off: a short, low, soft scuff (no click: it fades in over 6 ms)
scuff = band(rng.standard_normal(t.size), 90, 700, order=2) * np.exp(-t / 0.035) * np.minimum(1, t / 0.006)
thump = np.sin(2 * np.pi * (95 - 40 * t) * t) * np.exp(-t / 0.05) * np.minimum(1, t / 0.004) * 0.6
# the whoosh: noise through a band that sweeps up and back as the body rises, swelling and dying away
noise = rng.standard_normal(t.size)
rise = np.sin(np.pi * np.clip(t / (D * 0.75), 0, 1)) ** 1.2  # 0 → 1 → 0: the band's brightness
whoosh = (1 - rise) * band(noise, 450, 1100, zero_phase=True) + rise * band(noise, 1100, 2800, zero_phase=True)
env = np.where(t < 0.04, 0, np.sin(np.pi * np.clip((t - 0.04) / 0.42, 0, 1)) ** 1.6)
jump = 0.9 * scuff + 0.5 * thump + 0.75 * whoosh * env
jump *= np.minimum(1, (D - t) / 0.06)  # rounded off at the end
jump = band(jump, hi=6000, order=2, zero_phase=True)
write(level(jump, -22), '01_jump.mp3')

# ---------------------------------------------------------------- swim
L = 8.0
n = int(SR * L)
t = np.arange(n) / SR
# everything periodic over L so the loop has no seam; the noise is made longer and cross-faded round
def loop_noise(lo=None, hi=None, order=2):
    pad = int(SR * 0.5)
    x = band(rng.standard_normal(n + pad), lo, hi, order=order, zero_phase=True)
    head, tail = x[:pad], x[n:]
    w = np.linspace(0, 1, pad)
    out = x[:n].copy()
    out[:pad] = head * w + tail * (1 - w)
    return out
stroke = 4 / L  # four easy strokes in the loop (one every 2 s)
# the water moving past: low and soft, swelling with each stroke, never dropping to silence
swell = 0.45 + 0.55 * (0.5 - 0.5 * np.cos(2 * np.pi * stroke * t)) ** 1.5
drift = 1 + 0.15 * np.sin(2 * np.pi * (1 / L) * t + 1.3)
body = loop_noise(120, 1500, order=2) * swell * drift
# a thin trickle over it, a little behind the swell (water running off the arm)
trick_env = 0.2 + 0.8 * (0.5 - 0.5 * np.cos(2 * np.pi * stroke * t - 1.1)) ** 2
trickle = loop_noise(1600, 4200, order=2) * trick_env * 0.32
# a few small bubbles: quick, quiet rising blips (well away from the loop's ends)
bub = np.zeros(n)
for k in range(9):
    at = rng.uniform(0.3, L - 0.3); dur = rng.uniform(0.018, 0.035); f0 = rng.uniform(380, 650)
    i0 = int(at * SR); m = int(dur * SR); tt = np.arange(m) / SR
    f = f0 * (1 + 1.4 * tt / dur)
    blip = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.sin(np.pi * tt / dur) ** 2
    bub[i0:i0 + m] += blip * rng.uniform(0.05, 0.11)
swim = body + trickle + bub
swim = band(swim, hi=5000, order=2, zero_phase=True)
write(level(swim, -30), '07_swim_loop.mp3')

# ---------------------------------------------------------------- flash jump (17_flash_jump.mp3)
# The second jump in the air (Lv.15): a crisp "pat!" — a bright snap of air with a short pop under it — then a
# quick airy zip upward and a faint glint on top. ~0.42 s, everything synthesised here (own rng, so the two
# sounds above come out the same as before).
rng2 = np.random.default_rng(15)
D = 0.42
t = np.arange(int(SR * D)) / SR
on = lambda ms: np.minimum(1, t / (ms / 1000))  # a fade-in over ms, so nothing clicks
# the snap: bright noise, gone in ~15 ms
snap = band(rng2.standard_normal(t.size), 2200, 9000, order=2) * np.exp(-t / 0.012) * on(1.2)
# the pop under it: a short tone falling fast (1.5 kHz → 0.5 kHz in 40 ms)
f = 500 + 1000 * np.exp(-t / 0.018)
pop = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.03) * on(1.0) * 0.55
# the zip: noise through a band that sweeps up as you are flung, swelling in and dying away
z = rng2.standard_normal(t.size)
zip_ = np.zeros(t.size)
for lo, hi, a, b in [(700, 1400, 0.03, 0.10), (1200, 2600, 0.07, 0.17), (2000, 4200, 0.12, 0.25), (3200, 6500, 0.18, 0.34)]:
    seg = band(z, lo, hi, order=2)
    w = np.clip((t - a) / (b - a), 0, 1)
    zip_ += seg * np.sin(np.pi * w) ** 2
zip_ *= 0.32 * np.exp(-np.maximum(0, t - 0.15) / 0.12)
# a faint glint: two high partials, ringing briefly
glint = (np.sin(2 * np.pi * 2650 * t) + 0.6 * np.sin(2 * np.pi * 3980 * t)) * np.exp(-np.maximum(0, t - 0.01) / 0.09) * on(8) * 0.07
flash = snap + pop + zip_ + glint
flash *= np.minimum(1, (D - t) / 0.04)  # round off the end
write(level(flash, -20), '17_flash_jump.mp3')
