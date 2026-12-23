# The sea foam's own pattern (바다 거품 무늬), made here once and kept as a picture (public/assets/textures/sea/foam.png):
# real foam is a froth of bubbles — big ones whose thin walls make a net of lace, small ones clustered in it, the
# froth thick in patches and torn open between. Drawn tileable (it wraps at every edge), 256 px, three channels:
#   r: the lace (the walls between bubbles: a Voronoi net at two sizes),
#   g: the small bubbles (rings and dots),
#   b: where the froth is thick (soft patches), for tearing it open.
# The shaders (ocean.js, terrainMaterial.js) read it at two scales, drifting, so it never shows as a repeat.
#   python3 tools/foam-texture.py
import numpy as np
from PIL import Image

N = 256
rng = np.random.default_rng(20261223)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)

def voronoi_edges(cells, jitter=0.9):
    """F2 − F1 of a wrapping Voronoi net with cells × cells sites: small on the walls between cells"""
    c = N / cells
    sites = (np.stack(np.meshgrid(np.arange(cells), np.arange(cells)), -1).reshape(-1, 2) + 0.5 + (rng.random((cells * cells, 2)) - 0.5) * jitter) * c
    f1 = np.full((N, N), 1e9, np.float32); f2 = np.full((N, N), 1e9, np.float32)
    for sx, sy in sites:
        dx = np.abs(xx - sx); dx = np.minimum(dx, N - dx)
        dy = np.abs(yy - sy); dy = np.minimum(dy, N - dy)
        d = np.sqrt(dx * dx + dy * dy)
        f2 = np.where(d < f1, f1, np.minimum(f2, d)); f1 = np.minimum(f1, d)
    return (f2 - f1) / c

def wrap_noise(freq, octaves=4):
    """smooth noise that wraps: summed sines of whole periods across the tile, at random angles and phases"""
    out = np.zeros((N, N), np.float32)
    amp = 1.0
    for o in range(octaves):
        f = freq * 2 ** o
        for _ in range(6):
            kx, ky = rng.integers(-f, f + 1, 2)
            if kx == 0 and ky == 0: continue
            out += amp * np.sin(2 * np.pi * (kx * xx + ky * yy) / N + rng.random() * 6.283)
        amp *= 0.5
    out -= out.min(); out /= out.max()
    return out

def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# r: lace — walls of big bubbles, finer walls inside, the walls thicker where the froth is thick
thick = wrap_noise(2, 4)
big = voronoi_edges(9); small = voronoi_edges(22)
lace = np.maximum(1 - ss(0.0, 0.16 + 0.12 * thick, big), 0.65 * (1 - ss(0.0, 0.12, small)))
lace *= 0.55 + 0.45 * thick

# g: small bubbles — rings (bright rim, clearer middle) and some solid dots, more where the froth is thick
bub = np.zeros((N, N), np.float32)
for _ in range(900):
    cx, cy = rng.random(2) * N
    r = 0.8 + rng.random() ** 2.5 * 4.5
    if rng.random() > 0.35 + 0.6 * thick[int(cy) % N, int(cx) % N]: continue
    dx = np.abs(xx - cx); dx = np.minimum(dx, N - dx)
    dy = np.abs(yy - cy); dy = np.minimum(dy, N - dy)
    d = np.sqrt(dx * dx + dy * dy)
    ring = np.exp(-((d - r) / max(0.6, r * 0.25)) ** 2) * (1.0 if r > 1.6 else 0.0) + (np.exp(-(d / max(0.7, r * 0.6)) ** 2) * 0.8 if r <= 1.6 else 0)
    bub = np.maximum(bub, ring)

img = np.stack([lace, np.clip(bub, 0, 1), thick], -1)
Image.fromarray((img * 255).astype(np.uint8), 'RGB').save('public/assets/textures/sea/foam.png', optimize=True)
print('foam.png', img.shape, [round(float(img[..., k].mean()), 3) for k in range(3)])
