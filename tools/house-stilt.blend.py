# The house on the water you build (src/homes.js, HOUSE_KINDS.stilt): on piles in the shallows, thatched with palm.
#
#   tier 1  수상가옥        S1 the piles and their braces  S2 the deck  S3 the frame and the woven walls
#                          S4 the palm-thatch roof  S5 a slatted door, shutters propped open, a rope rail
#   tier 2  테라스          S1 a sun deck out over the water  S2 posts and rope rails  S3 a thatched porch
#                          S4 steps down into the sea  S5 lamps, glass in the windows, potted palms
#   tier 3  물 위의 빌라    S1–S3 a round-roofed pavilion on its own deck  S4 a net to lie in over the water
#                          S5 an outrigger canoe tied up, torches, a daybed
#
# The deck stands 0.45 over the plot's own level like every house's floor; homes.js puts that level 0.9 m over the sea
# (the deck 1.35 m up, clear of a storm's crests), the piles go 5 m down, and the walkway to the shore is laid there,
# as long as the shore is far (homes.js pier).
#
#   python3 tools/house-stilt.blend.py [--preview DIR]     → public/assets/models/house-stilt.glb (then tools/pack-models.mjs)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_kit import *

# ================================================================ textures
def tex_thatch():
    """palm thatch: thousands of blades lying down the slope (v up it), straw gone silver"""
    H, W = 512, 512
    a = fbm(H, W, 5, 90, 3, 3) - 0.5; b = fbm(H, W, 12, 200, 2, 5) - 0.5; big = fbm(H, W, 3, 4, 3, 7)
    col = (srgb('b79a62') * (1 - big[..., None] * 0.5) + srgb('9a8f7a') * big[..., None] * 0.5) * (1 + a[..., None] * 0.9 + b[..., None] * 0.5)
    rs = np.random.RandomState(4)
    for i in range(700):
        x, y, l = rs.randint(W), rs.randint(H), rs.randint(30, 110); k = rs.choice([0.55, 0.7, 1.3, 1.45]); sl = rs.uniform(-0.12, 0.12)
        for t in range(l): col[(y + t) % H, int(x + sl * t) % W] *= k
    return to_image('thatch', col)
def tex_weave():
    """split bamboo woven over and under, two by two"""
    N = 256; c = 16; yy, xx = np.mgrid[0:N, 0:N]
    i, j = yy // c, xx // c; hor = ((i + j) // 2) % 2 == 0
    u, v = (xx % c) / c - 0.5, (yy % c) / c - 0.5
    sh = np.where(hor, 1 - 1.6 * v ** 2, 1 - 1.6 * u ** 2)
    g = np.where(hor, vnoise(N, N, 128, 8, 3), vnoise(N, N, 8, 128, 4)) - 0.5
    rs = np.random.RandomState(6); tn = rs.uniform(0.84, 1.1, (N // c, N // c)); tr = rs.uniform(0.84, 1.1, N // c)
    base = np.where(hor[..., None], srgb('c9a468'), srgb('b48c54'))
    col = base * (sh * (1 + g * 0.35) * np.where(hor, tr[i], tr[j]))[..., None]
    col[np.where(hor, np.abs(v) > 0.44, np.abs(u) > 0.44)] *= 0.6
    return to_image('weave', col)
def tex_bamboo():
    """a bamboo pole: smooth, a pale joint every so often (v along it)"""
    H, W = 512, 64
    col = srgb('b9965a') * (0.9 + 0.18 * fbm(H, W, 3, 12, 3, 3)[..., None]) * (1 + (fbm(H, W, 4, 40, 1, 4)[..., None] - 0.5) * 0.25)
    for k in range(3):
        y = int(H * (k + 0.5) / 3); col[y - 2:y + 2] *= 0.5; col[y + 2:y + 8] = srgb('dcc391'); col[y - 10:y - 2] *= 0.85
    return to_image('bamboo', col)
def tex_deck():
    """sea-washed boards, silver brown"""
    H, W = 512, 128
    grain = fbm(H, W, 3, 30, 4, 3) - 0.5; big = fbm(H, W, 3, 2, 3, 5)
    return to_image('deckwood', (srgb('9b8266') * (1 - big[..., None] * 0.45) + srgb('97928a') * big[..., None] * 0.45) * (1 + grain[..., None] * 0.55))
def tex_pane():
    """louvres with lamplight between them"""
    N = 128; yy, xx = np.mgrid[0:N, 0:N]
    s = (yy % 16) / 16; bar = s < 0.62
    day = np.where(bar[..., None], srgb('a57f4e') * (0.7 + 0.5 * s)[..., None], srgb('3a2e22')); glow = np.where(bar[..., None], 0.16 * (1 - s)[..., None] * np.ones(3), np.ones(3))
    e = (xx < 5) | (xx > N - 6); day[e] = srgb('7d5c38'); glow[e] = 0.03
    day[:16] = srgb('f0d9a8'); glow[:16] = 1.0                       # (the texture's top strip: the lamps' own shine)
    return to_image('louvre', day), to_image('louvreglow', glow)
material('timber', 'deckwood_vc', tex_deck()); material('bamboo', 'bamboo_vc', tex_bamboo()); material('thatch', 'thatch_vc', tex_thatch())
material('weave', 'weave_vc', tex_weave()); material('paint', 'paint_vc')
paper('glass', *tex_pane())
LOUV = lambda u, v: (u, v * 0.875)
LAMP = lambda i, j: (0.5, 0.95)
wood = lambda lo=0.84, hi=1.08: tone(lo, hi, rng.uniform(-0.01, 0.03))
PAINT = lambda h, k=1.0: tuple((srgb(h) ** 2.2 * k).tolist())
ROPE = PAINT('cdb891')

# ================================================================ measures
FZ = 0.45                                        # the deck
HX0, HX1, HY0, HY1 = -2.3, 2.5, -0.5, 3.1         # the house on it
DX0, DX1, DY0, DY1 = -2.95, 3.15, -2.0, 3.6       # its deck
SY = -4.5                                        # tier 2: the sun deck's outer edge
WT = 2.62                                        # the walls' top
DEEP = -5.4
def deck(mb, x0, x1, y0, y1, along='x', edge=True, z=FZ):
    n = max(1, round(((y1 - y0) if along == 'x' else (x1 - x0)) / 0.17)); L = (x1 - x0) if along == 'x' else (y1 - y0)
    for i in range(n):
        a = (y0 if along == 'x' else x0) + ((y1 - y0) if along == 'x' else (x1 - x0)) * i / n; w = ((y1 - y0) if along == 'x' else (x1 - x0)) / n
        e0, e1 = rng.uniform(-0.03, 0.03), rng.uniform(-0.03, 0.03)
        q = (x0 + e0, x1 + e1, a + 0.006, a + w - 0.006) if along == 'x' else (a + 0.006, a + w - 0.006, y0 + e0, y1 + e1)
        q8 = [V(q[0], q[2], z - 0.045), V(q[1], q[2], z - 0.045), V(q[1], q[3], z - 0.045), V(q[0], q[3], z - 0.045)]
        q8 += [p + V(0, 0, 0.045) for p in q8]
        c = tone(0.82, 1.14, rng.uniform(-0.02, 0.03))
        plank(mb, q8, along, c)
    if edge:
        for a, b in (((x0, y0), (x1, y0)), ((x0, y1), (x1, y1)), ((x0, y0), (x0, y1)), ((x1, y0), (x1, y1))): beam(mb, V(*a, z - 0.13), V(*b, z - 0.13), 0.09, 0.17, 'timber', wood(0.66, 0.78))
def plank(mb, q, along, c):
    """top and the two long edges (the rest is never seen); the grain along it"""
    ctr = sum(q, V()) / 8; o = (rng.uniform(0, 1), rng.uniform(0, 1))
    F = [(4, 5, 6, 7), (0, 1, 5, 4), (3, 2, 6, 7)] if along == 'x' else [(5, 6, 7, 4), (1, 2, 6, 5), (0, 3, 7, 4)]
    for f in F:
        p = [q[i] for i in f]; L = (p[1] - p[0]).length; w = (p[2] - p[1]).length
        mb.add(p, [(o[0], o[1]), (o[0], o[1] + L / 1.6), (o[0] + w / 0.7, o[1] + L / 1.6), (o[0] + w / 0.7, o[1])], 'timber', c, out=('from', ctr))
def pile(mb, x, y, top, r=0.115):
    lean = V(rng.uniform(-0.05, 0.05), rng.uniform(-0.05, 0.05), 0)
    zs = [DEEP, -2.2, -1.35, -0.85, -0.35, top]                       # (the sea stands 0.9 under the plot: weed and wet below, bleached above)
    rows = []; seg = 9
    for z in zs: rows.append([V(x, y, z) + lean * (top - z) * 0.2 + V(math.cos(a) * r * (1.06 if z < -1 else 1), math.sin(a) * r * (1.06 if z < -1 else 1), 0) for a in (math.tau * k / seg for k in range(seg))])
    cs = [(0.3, 0.36, 0.26), (0.36, 0.44, 0.28), (0.5, 0.56, 0.4), (0.8, 0.78, 0.7), (1.0, 0.98, 0.94)]
    loft(mb, rows, 'timber', lambda i, j: cs[i], tile=1.2, close=True)
    mb.add(rows[-1], [(0.5, 0.5)] * seg, 'timber', (1, 1, 0.96), out=(0, 0, 1))
def brace(mb, a, b): tube(mb, [a, b], 0.045, 'timber', seg=6, col=wood(0.7, 0.85))

# ---------------------------------------------------------------- thatch: courses of palm, each hanging over the one below
def thatch(mb, eave, ridge_, rows=8, thick=0.13, seed=1, per=0.16):
    """one slope: eave and ridge_ are lines of points (the same count); each course a ribbon with a ragged hem"""
    rr = random.Random(seed); eave = [Vector(p) for p in eave]; ridge_ = [Vector(p) for p in ridge_]
    def line(P, f):
        f = max(0, min(1, f)) * (len(P) - 1); i = min(int(f), len(P) - 2); return P[i].lerp(P[i + 1], f - i)
    def S(f, t):
        """across f, up t; a slope that swells a little"""
        a, b = line(eave, f), line(ridge_, f); return a.lerp(b, t) + V(0, 0, 0.16 * math.sin(math.pi * t) * -1)
    e = 0.02
    def N(f, t): 
        u = S(min(1, f + e), t) - S(max(0, f - e), t); v = S(f, min(1, t + e)) - S(f, max(0, t - e)); n = u.cross(v); n.normalize(); return n if n.z > 0 else -n
    for r in range(rows):
        t0, t1 = r / rows, min(1.0, (r + 1.35) / rows)
        w = (line(eave, 1) - line(eave, 0)).length * (1 - t0) + (line(ridge_, 1) - line(ridge_, 0)).length * t0
        n = max(2, round(w / per)); L = (S(0.5, t0) - S(0.5, t1)).length
        c0 = rr.uniform(0.86, 1.06); hem, mid, top = [], [], []
        for i in range(n + 1):
            f = i / n; drop = rr.uniform(0.25, 1.0) * 0.5 / rows * (1.0 if i % 2 else 0.35)
            hem.append(S(f, t0 - drop * 0.8) + N(f, t0) * (thick * 0.75 + rr.uniform(-0.015, 0.02))); mid.append(S(f, t0 + 0.25 / rows) + N(f, t0) * thick); top.append(S(f, t1) + N(f, t1) * 0.03)
        us = [f / n * w / 1.3 + r * 0.37 for f in range(n + 1)]; vh, vm, vt = 0.0, L * 0.25, L
        a, b, c = mb.verts(hem), mb.verts(mid), mb.verts(top)
        for i in range(n):
            k = c0 * rr.uniform(0.86, 1.12)
            for lo, hi, v0, v1, sh in ((a, b, vh, vm, 0.8), (b, c, vm, vt, 1.0)):
                mb.keep.add(len(mb.f)); p = [mb.v[lo[i]], mb.v[lo[i + 1]], mb.v[hi[i]]]
                nn = (Vector(p[1]) - Vector(p[0])).cross(Vector(p[2]) - Vector(p[0])); idx = [lo[i], lo[i + 1], hi[i + 1], hi[i]]; uv = [(us[i], v0), (us[i + 1], v0), (us[i + 1], v1), (us[i], v1)]
                if nn.dot(N((i + 0.5) / n, t0)) < 0: idx = idx[::-1]; uv = uv[::-1]
                mb.add(None, uv, 'thatch', (k * sh, k * sh, k * sh), True, share=idx)
def hiproll(mb, a, b, lift, r):
    a, b = Vector(a), Vector(b); tube(mb, [a.lerp(b, t / 5) + V(0, 0, lift - 0.16 * math.sin(math.pi * t / 5)) for t in range(6)], [r * 0.7] + [r] * 5, 'thatch', seg=6, col=(0.88, 0.86, 0.8), caps=True)
def lining(mb, eave, ridge_, seed=2):
    """what one sees from below: the thatch's underside and the bamboo it is tied to"""
    eave = [Vector(p) for p in eave]; ridge_ = [Vector(p) for p in ridge_]; k = 3
    loft(mb, [[a.lerp(b, t / k) - V(0, 0, 0.03 + 0.16 * math.sin(math.pi * t / k)) for a, b in zip(eave, ridge_)] for t in range(k + 1)], 'thatch', (0.62, 0.58, 0.5), tile=1.3, toward=(0, 0, -1))
def poles(mb, eave, ridge_, n, r=0.035):
    eave = [Vector(p) for p in eave]; ridge_ = [Vector(p) for p in ridge_]
    for i in range(n):
        f = (i + 0.5) / n; g = f * (len(eave) - 1); j = min(int(g), len(eave) - 2)
        a, b = eave[j].lerp(eave[j + 1], g - j), ridge_[j].lerp(ridge_[j + 1], g - j)
        m = a.lerp(b, 0.5) - V(0, 0, 0.16 + 0.07); tube(mb, [a - V(0, 0, 0.06), m, b - V(0, 0, 0.08)], r, 'bamboo', seg=6, col=wood())
def hipset(x0, x1, y0, y1, ze, zr, xr0, xr1, yr):
    """the four slopes of a hipped roof: [(eave, ridge)…] front, right, back, left"""
    A, B, C, D = V(x0, y0, ze), V(x1, y0, ze), V(x1, y1, ze), V(x0, y1, ze); P, Q = V(xr0, yr, zr), V(xr1, yr, zr)
    m = lambda a, b, n=5: [a.lerp(b, i / (n - 1)) for i in range(n)]
    return [(m(A, B), m(P, Q)), (m(B, C), [Q] * 5), (m(C, D), m(Q, P)), (m(D, A), [P] * 5)]

# ================================================================ tier 1
def t1_piles():
    for r, y in enumerate((DY0 + 0.25, 0.85, DY1 - 0.25)):
        mb = MB()
        for x in (DX0 + 0.25, 0.1, DX1 - 0.25): pile(mb, x, y, FZ - 0.2)
        brace(mb, (DX0 + 0.25, y, -0.75), (0.1, y, 0.12)); brace(mb, (0.1, y, 0.12), (DX1 - 0.25, y, -0.75))
        node(f'T1S1_{"abc"[r]}_piles', mb)
    mb = MB()
    for x in (DX0 + 0.25, 0.1, DX1 - 0.25): tube(mb, [(x, DY0, FZ - 0.2), (x, DY1, FZ - 0.2)], 0.09, 'timber', seg=8, col=wood(0.75, 0.9), caps=True)
    for x in (DX0 + 0.25, DX1 - 0.25): brace(mb, (x, DY0 + 0.25, -0.75), (x, 0.85, 0.12)); brace(mb, (x, DY1 - 0.25, -0.75), (x, 0.85, 0.12))
    node('T1S1_d_beams', mb)
def t1_deck():
    ym = (DY0 + DY1) / 2
    for k, (a, b) in enumerate(((DY0, -0.2), (-0.2, 1.7), (1.7, DY1))): mb = MB(); deck(mb, DX0, DX1, a, b, edge=False); node(f'T1S2_{"abc"[k]}_deck', mb)
    mb = MB()
    for a, b in (((DX0, DY0), (DX1, DY0)), ((DX0, DY1), (DX1, DY1)), ((DX0, DY0), (DX0, DY1)), ((DX1, DY0), (DX1, DY1))): beam(mb, V(*a, FZ - 0.13), V(*b, FZ - 0.13), 0.09, 0.17, 'timber', wood(0.66, 0.78))
    node('T1S2_d_rim', mb)
DOOR = (0.1, 1.0)
WF = [(-1.75, -0.65), (1.45, 2.15)]              # the front's windows
WB = [(-1.6, -0.5), (0.9, 2.0)]
WS = [(0.6, 1.9)]                                # the sides'
Z0, Z1 = 1.35, 2.2
def wall(mb, a, b, holes, face):
    """woven panels between bamboo posts; holes along it [(from, to, bottom, top)]"""
    a, b = V(*a, 0), V(*b, 0); d = b - a; L = d.length; d.normalize(); n = V(*face, 0)
    def q(u0, u1, z0, z1):
        for s in (1, -1): mb.add([a + d * u0 + V(0, 0, z0) + n * 0.02 * s, a + d * u1 + V(0, 0, z0) + n * 0.02 * s, a + d * u1 + V(0, 0, z1) + n * 0.02 * s, a + d * u0 + V(0, 0, z1) + n * 0.02 * s], [(u0 / 0.9, z0 / 0.9), (u1 / 0.9, z0 / 0.9), (u1 / 0.9, z1 / 0.9), (u0 / 0.9, z1 / 0.9)], 'weave', (0.96, 0.96, 0.96), out=n * s)
    x = 0
    us = sorted(set([0, L] + [u for h in holes for u in h[:2]] + [L * i / 4 for i in range(1, 4)]))
    for u0, u1 in zip(us[:-1], us[1:]):
        zs = [(FZ, WT)]
        for h in holes:
            if h[0] <= (u0 + u1) / 2 <= h[1]: zs = [(FZ, h[2]), (h[3], WT)]
        for z0, z1 in zs:
            if z1 - z0 > 0.02: q(u0, u1, z0, z1)
    for z in (FZ + 0.04, 1.28, WT):
        for u0, u1 in zip([0] + [h[1] for h in holes if h[2] < z < h[3]], [h[0] for h in holes if h[2] < z < h[3]] + [L]): tube(mb, [a + d * u0 + V(0, 0, z) + n * 0.045, a + d * u1 + V(0, 0, z) + n * 0.045], 0.032, 'bamboo', seg=6, col=wood())
    for h in holes:
        for u in h[:2]: tube(mb, [a + d * u + V(0, 0, h[2]), a + d * u + V(0, 0, h[3])], 0.035, 'bamboo', seg=6, col=wood())
        for z in h[2:]:
            if z > FZ + 0.1: tube(mb, [a + d * (h[0] - 0.05) + V(0, 0, z) + n * 0.02, a + d * (h[1] + 0.05) + V(0, 0, z) + n * 0.02], 0.035, 'bamboo', seg=6, col=wood())
def t1_walls():
    mb = MB()
    for x in (HX0, 0.1, HX1):
        for y in (HY0, HY1): tube(mb, [(x, y, FZ - 0.02), (x, y, WT + 0.12)], 0.085, 'timber', seg=9, col=wood())
    for x in (HX0, HX1): tube(mb, [(x, 1.3, FZ - 0.02), (x, 1.3, WT + 0.12)], 0.085, 'timber', seg=9, col=wood())
    for y in (HY0, HY1): tube(mb, [(HX0 - 0.35, y, WT + 0.14), (HX1 + 0.35, y, WT + 0.14)], 0.08, 'timber', seg=8, col=wood(), caps=True)
    for x in (HX0, 0.1, HX1): tube(mb, [(x, HY0 - 0.35, WT + 0.26), (x, HY1 + 0.35, WT + 0.26)], 0.08, 'timber', seg=8, col=wood(), caps=True)
    node('T1S3_a_frame', mb)
    off = lambda hs, x0: [(h[0] - x0, h[1] - x0, *(h[2:] or (Z0, Z1))) for h in hs]
    mb = MB(); wall(mb, (HX0, HY0), (HX1, HY0), sorted(off(WF, HX0) + [(DOOR[0] - HX0, DOOR[1] - HX0, FZ, 2.35)]), (0, -1)); node('T1S3_b_front', mb)
    mb = MB(); wall(mb, (HX0, HY1), (HX1, HY1), off(WB, HX0), (0, 1)); node('T1S3_c_back', mb)
    for k, x in enumerate((HX0, HX1)): mb = MB(); wall(mb, (x, HY0), (x, HY1), off(WS, HY0), (1 if k else -1, 0)); node(f'T1S3_d_side{k}', mb)
ROOF = hipset(HX0 - 0.85, HX1 + 0.85, HY0 - 0.85, HY1 + 0.85, 2.42, 5.15, -0.75, 0.95, 1.3)
def t1_roof():
    mb = MB(); sh = MB()
    for i, (e, r) in enumerate(ROOF): poles(mb, e, r, 9 if i % 2 == 0 else 7); lining(sh, e, r)
    tube(mb, [(-0.9, 1.3, 5.05), (1.1, 1.3, 5.05)], 0.05, 'bamboo', seg=7, col=wood()); node('T1S4_a_poles', mb); node('T1S4_b_lining', sh)
    for i, (e, r) in enumerate(ROOF): mb = MB(); thatch(mb, e, r, 9, seed=i + 1); node(f'T1S4_{"cdcd"[i]}_thatch{i}', mb)
    mb = MB()                                                            # the ridge: a bound roll of thatch, crossed poles at its ends
    P = [V(-1.15 + 2.5 * i / 8, 1.3, 5.2 + 0.1 * abs(i / 4 - 1) ** 2) for i in range(9)]
    tube(mb, P, [0.12] + [0.17] * 7 + [0.12], 'thatch', seg=9, col=(0.92, 0.9, 0.86), caps=True)
    for i in range(1, 8): 
        c = P[i]; tube(mb, [c + V(0, math.cos(a) * 0.18, math.sin(a) * 0.18) for a in (math.tau * k / 8 for k in range(9))], 0.018, 'paint', seg=4, col=ROPE)
    for x in (-1.0, 1.2):
        for s in (-1, 1): tube(mb, [(x, 1.3 - s * 0.35, 4.75), (x + (0.1 if x > 0 else -0.1), 1.3 + s * 0.38, 5.7)], 0.03, 'bamboo', seg=6, col=wood(), caps=True)
    for e, r in ROOF:                                                    # and rolls down the hips, over the courses' ends
        hiproll(mb, e[0], r[0], 0.12, 0.085)
    node('T1S4_e_ridge', mb)
def louvre(mb, a, b, z0, z1, face, tilt=0.0, m='glass'):
    a, b = V(*a, 0), V(*b, 0); n = V(*face, 0); L = (b - a).length
    p = [a + V(0, 0, z0), b + V(0, 0, z0), b + V(0, 0, z1), a + V(0, 0, z1)]
    mb.add(p, [LOUV(0, 0), LOUV(1, 0), LOUV(1, 1), LOUV(0, 1)], m, out=n)
    for (u, v) in ((0, 1), (1, 2), (2, 3), (3, 0)): beam(mb, p[u], p[v], 0.05, 0.05, 'timber', wood(0.7, 0.85))
def prop(mb, a, b, z0, z1, face):
    """a woven shutter hinged at its head, propped open on a stick"""
    a, b = V(*a, 0), V(*b, 0); n = V(*face, 0); h = z1 - z0; t = 0.95
    lo = n * (math.sin(t) * h + 0.06) + V(0, 0, z1 - math.cos(t) * h); hi = n * 0.06 + V(0, 0, z1)
    q = [a + lo, b + lo, b + hi, a + hi]; 
    for s in (1, -1): mb.add([p + n * 0.012 * s for p in q], [(0, 0), (1.1, 0), (1.1, 0.9), (0, 0.9)], 'weave', (0.9, 0.9, 0.9), out=(n + V(0, 0, 1)) * s)
    for u, v in ((0, 1), (1, 2), (2, 3), (3, 0)): tube(mb, [q[u], q[v]], 0.025, 'bamboo', seg=5, col=wood())
    for p, w in ((a, q[0]), (b, q[1])): tube(mb, [p + V(0, 0, z0 + 0.05) + n * 0.05, w], 0.014, 'bamboo', seg=4, col=wood())
def rope(mb, a, b, sag=0.09, r=0.022):
    a, b = Vector(a), Vector(b); tube(mb, [a.lerp(b, i / 5) - V(0, 0, math.sin(math.pi * i / 5) * sag) for i in range(6)], r, 'paint', seg=5, col=ROPE)
def rail(mb, pts, z=FZ, h=0.88, inset=0.0):
    """posts and two ropes between them"""
    pts = [Vector((*p, 0)) for p in pts]
    for p in pts: tube(mb, [p + V(0, 0, z - 0.2), p + V(0, 0, z + h + 0.07)], 0.055, 'timber', seg=8, col=wood(), caps=True)
    for a, b in zip(pts[:-1], pts[1:]): rope(mb, a + V(0, 0, z + h - 0.03), b + V(0, 0, z + h - 0.03)); rope(mb, a + V(0, 0, z + h * 0.52), b + V(0, 0, z + h * 0.52))
def t1_details():
    mb = MB(); louvre(mb, (DOOR[0] + 0.05, HY0 - 0.02), (DOOR[1] - 0.05, HY0 - 0.02), FZ + 0.04, 2.3, (0, -1)); 
    beam(mb, (DOOR[0] + 0.05, HY0 - 0.04, 1.35), (DOOR[1] - 0.05, HY0 - 0.04, 1.35), 0.05, 0.12, 'timber', wood(0.7, 0.8)); tube(mb, [(DOOR[1] - 0.14, HY0 - 0.09, 1.2), (DOOR[1] - 0.14, HY0 - 0.09, 1.5)], 0.016, 'bamboo', seg=5, col=wood()); node('T1S5_a_door', mb)
    mb = MB()
    for a, b in WF: prop(mb, (a, HY0), (b, HY0), Z0, Z1, (0, -1))
    node('T1S5_b_shutters', mb)
    mb = MB()
    for a, b in WB: prop(mb, (a, HY1), (b, HY1), Z0, Z1, (0, 1))
    for a, b in WS: prop(mb, (HX0, a), (HX0, b), Z0, Z1, (-1, 0)); prop(mb, (HX1, a), (HX1, b), Z0, Z1, (1, 0))
    node('T1S5_c_shutters', mb)
    ex, ey = DX0 + 0.1, DY0 + 0.1
    mb = MB(); rail(mb, [(-0.35, ey), (ex, ey)]); rail(mb, [(DX1 - 0.1, ey), (1.45, ey)]); node('T1S5_d_rail_u21', mb)
    mb = MB(); rail(mb, [(ex, ey), (ex, 0.75)]); node('T1S5_f_rail_u31', mb)          # (gives way to the bridge across to the pavilion)
    mb = MB(); rail(mb, [(ex, 0.75), (ex, DY1 - 0.1), (0.1, DY1 - 0.1), (DX1 - 0.1, DY1 - 0.1), (DX1 - 0.1, 0.75), (DX1 - 0.1, ey)]); node('T1S5_e_rail', mb)

# ================================================================ tier 2: out over the water
def t2_deck():
    mb = MB()
    for x in (DX0 + 0.25, 0.1, DX1 - 0.25): pile(mb, x, SY + 0.25, FZ - 0.2)
    for x in (DX0 + 0.25, 0.1, DX1 - 0.25): tube(mb, [(x, SY, FZ - 0.2), (x, DY0 + 0.1, FZ - 0.2)], 0.09, 'timber', seg=8, col=wood(0.75, 0.9), caps=True)
    node('T2S1_a_piles', mb)
    mb = MB(); deck(mb, DX0, DX1, SY, DY0 - 0.01); node('T2S1_b_deck', mb)
    e = 0.1
    mb = MB(); rail(mb, [(-0.35, SY + e), (DX0 + e, SY + e)]); node('T2S2_a_rail', mb)
    mb = MB(); rail(mb, [(DX0 + e, SY + e), (DX0 + e, DY0 + e)]); node('T2S2_c_rail_u34', mb)     # (and this one to the net)
    mb = MB(); rail(mb, [(1.45, SY + e), (DX1 - e, SY + e), (DX1 - e, SY + 1.0)]); node('T2S2_b_rail', mb)
def t2_porch():
    mb = MB(); y = DY0 + 0.05; ze, zr = 2.3, 3.02; xs = (HX0 - 0.3, 0.0 - 0.3, 1.4, HX1 + 0.3)
    for x in xs: tube(mb, [(x, y, FZ - 0.02), (x, y, 2.42)], 0.065, 'timber', seg=8, col=wood())
    tube(mb, [(HX0 - 0.65, y, 2.46), (HX1 + 0.65, y, 2.46)], 0.06, 'timber', seg=8, col=wood(), caps=True); node('T2S3_a_posts', mb)
    e = [V(HX0 - 0.7 + (HX1 - HX0 + 1.4) * i / 4, y - 0.42, 2.34) for i in range(5)]; r = [V(HX0 - 0.55 + (HX1 - HX0 + 1.1) * i / 4, HY0 - 0.62, 2.98) for i in range(5)]
    mb = MB(); poles(mb, e, r, 9); sh = MB(); lining(sh, e, r); node('T2S3_b_poles', mb); node('T2S3_c_lining', sh)
    mb = MB(); thatch(mb, e, r, 4, seed=11); node('T2S3_d_thatch', mb)
def t2_steps():
    # steps down the right side of the sun deck into the water
    mb = MB(); x0, y = DX1, SY + 1.75
    for s in (-0.42, 0.42): beam(mb, (x0 - 0.02, y + s, FZ - 0.06), (x0 + 2.2, y + s, FZ - 2.38), 0.06, 0.16, 'timber', wood(0.7, 0.82))
    for i in range(9): z = FZ - 0.24 * (i + 1); box(mb, (x0 + 0.23 * (i + 1) - 0.05, y, z), (0.24, 0.84, 0.045), 'timber', col=wood() if i < 5 else (0.5, 0.56, 0.42), tile=1.4, along='y')
    for s in (-0.46, 0.46): tube(mb, [(x0 - 0.1, y + s, FZ - 0.2), (x0 - 0.1, y + s, FZ + 0.95)], 0.05, 'timber', seg=8, col=wood(), caps=True); tube(mb, [(x0 + 1.1, y + s, FZ - 1.6), (x0 + 1.1, y + s, FZ - 0.3)], 0.045, 'timber', seg=7, col=wood(), caps=True); rope(mb, (x0 - 0.1, y + s, FZ + 0.9), (x0 + 1.1, y + s, FZ - 0.35), 0.05)
    node('T2S4_a_steps', mb)
    mb = MB()                                                            # a net and floats hung on the rail, a fish trap
    lathe(mb, (DX1 - 0.55, SY + 0.6, FZ), [(0.0, 0.0), (0.24, 0.0), (0.27, 0.25), (0.18, 0.42), (0.1, 0.46), (0.09, 0.4)], 'weave', 12, (0.85, 0.85, 0.85), tile=0.6)
    for i, c in enumerate(('d9763a', 'e8e2d2', '3f7f8c')): p = V(DX1 - 0.1, SY + 0.35 + i * 0.22, FZ + 0.35 - 0.05 * i); tube(mb, [p + V(0, 0, 0.5 + 0.05 * i), p + V(0, 0, 0.1)], 0.008, 'paint', seg=3, col=ROPE); lathe(mb, p, [(0, -0.1), (0.07, -0.06), (0.09, 0.0), (0.07, 0.06), (0, 0.1)], 'paint', 9, PAINT(c, 1.1))
    node('T2S4_b_floats', mb)
def lamp(mb, x, y, z, cord=0.25):
    """a rattan lamp"""
    tube(mb, [(x, y, z + 0.3), (x, y, z + 0.3 + cord)], 0.007, 'paint', seg=3, col=PAINT('4a3a28'))
    lathe(mb, (x, y, z), [(0.07, 0.0), (0.13, 0.07), (0.15, 0.15), (0.12, 0.24), (0.06, 0.3)], 'glass', 10, uvs=LAMP)
    for k in range(10): a = math.tau * k / 10; tube(mb, [(x + math.cos(a) * r, y + math.sin(a) * r, z + h) for r, h in ((0.075, 0.0), (0.155, 0.15), (0.065, 0.3))], 0.007, 'bamboo', seg=3, col=wood(0.8, 0.95))
    for h, r in ((0.0, 0.075), (0.15, 0.158), (0.3, 0.065)): tube(mb, [(x + math.cos(a) * r, y + math.sin(a) * r, z + h) for a in (math.tau * k / 10 for k in range(11))], 0.008, 'bamboo', seg=3, col=wood(0.8, 0.95))
def potplant(mb, x, y, z, s=1.0, n=9):
    lathe(mb, (x, y, z), [(0.0, 0), (0.15 * s, 0), (0.21 * s, 0.3 * s), (0.18 * s, 0.31 * s), (0.17 * s, 0.26 * s), (0, 0.26 * s)], 'weave', 11, (0.95, 0.9, 0.85), tile=0.5)
    for i in range(n):                                                   # palm fronds, each a bent strip folded along its rib
        a = i * 2.4 + rng.uniform(-0.2, 0.2); l = s * rng.uniform(0.6, 0.95); up = rng.uniform(0.5, 1.1); d = V(math.cos(a), math.sin(a), 0); sd = V(-math.sin(a), math.cos(a), 0)
        P = [V(x, y, z + 0.28 * s) + d * l * (t * 0.75) + V(0, 0, l * (up * t * 1.4 - 1.25 * t * t)) for t in (0, 0.33, 0.66, 1.0)]; W = [0.02, 0.11 * s, 0.1 * s, 0.01]
        g = PAINT('4d8a3c', rng.uniform(0.75, 1.25))
        for sg in (-1, 1): loft(mb, [[p, p + sd * sg * w - V(0, 0, w * 0.45)] for p, w in zip(P, W)], 'paint', g, toward=(0, 0, 1))
def t2_lamps():
    mb = MB()
    for x in (-1.2, 1.95): lamp(mb, x, DY0 + 0.05, 1.95)
    lamp(mb, 0.55, HY0 - 0.75, 2.05, 0.4); node('T2S5_a_lamps', mb)
    mb = MB()
    for a, b in WF: louvre(mb, (a + 0.03, HY0 + 0.02), (b - 0.03, HY0 + 0.02), Z0 + 0.03, Z1 - 0.03, (0, -1))
    for a, b in WB: louvre(mb, (a + 0.03, HY1 - 0.02), (b - 0.03, HY1 - 0.02), Z0 + 0.03, Z1 - 0.03, (0, 1))
    for a, b in WS: louvre(mb, (HX0 + 0.02, a + 0.03), (HX0 + 0.02, b - 0.03), Z0 + 0.03, Z1 - 0.03, (-1, 0)); louvre(mb, (HX1 - 0.02, a + 0.03), (HX1 - 0.02, b - 0.03), Z0 + 0.03, Z1 - 0.03, (1, 0))
    node('T2S5_b_louvres', mb)
    mb = MB(); potplant(mb, -0.35, HY0 - 0.35, FZ, 1.1); potplant(mb, 1.35, HY0 - 0.32, FZ, 0.9); potplant(mb, DX0 + 0.5, SY + 0.5, FZ, 1.25); node('T2S5_c_plants', mb)
    mb = MB()                                                            # two loungers on the sun deck
    for x in (-2.0, -1.1):
        y0 = SY + 0.75
        for s in (-0.28, 0.28): beam(mb, (x + s, y0, FZ + 0.26), (x + s, y0 + 1.75, FZ + 0.26), 0.05, 0.07, 'timber', wood()); 
        for yy in (y0 + 0.1, y0 + 1.6):
            for s in (-0.28, 0.28): box(mb, (x + s, yy, FZ + 0.12), (0.05, 0.05, 0.24), 'timber', col=wood(), along='z')
        cu = PAINT('e9e3d2', 1.1)
        box(mb, (x, y0 + 0.58, FZ + 0.33), (0.56, 1.14, 0.09), 'paint', col=cu); beam(mb, (x, y0 + 1.13, FZ + 0.34), (x, y0 + 1.72, FZ + 0.72), 0.56, 0.09, 'paint', cu); beam(mb, (x, y0 + 1.5, FZ + 0.65), (x, y0 + 1.68, FZ + 0.77), 0.4, 0.08, 'paint', PAINT('3f8c93', 1.1))
    node('T2S5_d_loungers', mb)

# ================================================================ tier 3
QX, QY, QR_ = -5.0, -0.9, 1.45
def t3_pav():
    n = 8; ring = lambda r, z, k=n, o=0.5: [V(QX + math.cos(math.tau * (i + o) / k) * r, QY + math.sin(math.tau * (i + o) / k) * r, z) for i in range(k)]
    mb = MB()
    for p in ring(QR_ - 0.2, 0, 4): pile(mb, p.x, p.y, FZ - 0.2)
    for i in range(4): a, b = ring(QR_ - 0.2, FZ - 0.18, 4)[i], ring(QR_ - 0.2, FZ - 0.18, 4)[(i + 1) % 4]; tube(mb, [a, b], 0.08, 'timber', seg=8, col=wood(0.75, 0.9))
    node('T3S1_a_piles', mb)
    mb = MB(); k = round(2 * QR_ / 0.17)                                 # an eight-sided deck: boards cut to its edge
    ap = QR_ * math.cos(math.pi / 8)
    hw = lambda y: min(ap, ap * math.sqrt(2) - abs(y)) if abs(y) < ap else 0
    for i in range(k):
        y0, y1 = -ap + 2 * ap * i / k + 0.006, -ap + 2 * ap * (i + 1) / k - 0.006; q = [V(QX - hw(y0), QY + y0, FZ - 0.045), V(QX + hw(y0), QY + y0, FZ - 0.045), V(QX + hw(y1), QY + y1, FZ - 0.045), V(QX - hw(y1), QY + y1, FZ - 0.045)]
        plank(mb, q + [p + V(0, 0, 0.045) for p in q], 'x', tone(0.82, 1.14))
    e = ring(QR_, FZ - 0.12)
    for i in range(8): beam(mb, e[i], e[(i + 1) % 8], 0.07, 0.16, 'timber', wood(0.66, 0.78))
    node('T3S1_b_deck', mb)
    mb = MB(); deck(mb, QX + 1.25, DX0 + 0.02, QY - 0.5, QY + 0.5, along='y', edge=False)      # the bridge across to it
    for s in (-0.5, 0.5): beam(mb, (QX + 1.25, QY + s, FZ - 0.12), (DX0, QY + s, FZ - 0.12), 0.07, 0.15, 'timber', wood(0.66, 0.78))
    node('T3S1_c_bridge', mb)
    ps = ring(QR_ - 0.18, 0)
    mb = MB()
    for p in ps: tube(mb, [p + V(0, 0, FZ - 0.02), p + V(0, 0, 2.5)], 0.055, 'timber', seg=8, col=wood())
    tp = ring(QR_ - 0.18, 2.52); 
    for i in range(8): tube(mb, [tp[i], tp[(i + 1) % 8]], 0.05, 'timber', seg=7, col=wood())
    for i in range(8):
        if i in (7,): continue                                            # (open toward the bridge)
        a, b = ps[i], ps[(i + 1) % 8]; rope(mb, a + V(0, 0, FZ + 0.82), b + V(0, 0, FZ + 0.82), 0.05); rope(mb, a + V(0, 0, FZ + 0.44), b + V(0, 0, FZ + 0.44), 0.05)
    node('T3S2_a_posts', mb)
    E = ring(QR_ + 0.42, 2.34); T = V(QX, QY, 4.05)
    mb = MB(); sh = MB()
    for i in range(8): a, b = E[i], E[(i + 1) % 8]; m = [a.lerp(b, t / 2) for t in range(3)]; poles(mb, m, [T] * 3, 2, 0.028); lining(sh, m, [T] * 3)
    node('T3S3_a_poles', mb); node('T3S3_b_lining', sh)
    for h in range(2):
        mb = MB()
        for i in range(h * 4, h * 4 + 4): a, b = E[i], E[(i + 1) % 8]; m = [a.lerp(b, t / 2) for t in range(3)]; thatch(mb, m, [T] * 3, 6, thick=0.11, seed=20 + i); hiproll(mb, a, T, 0.1, 0.05)
        if h: lathe(mb, T - V(0, 0, 0.12), [(0.24, -0.08), (0.2, 0.14), (0.1, 0.3), (0.05, 0.52), (0, 0.56)], 'thatch', 9, (0.92, 0.9, 0.86), tile=1.0)
        node(f'T3S3_{"cd"[h]}_thatch', mb)
NX0, NX1, NY0, NY1 = -4.75, DX0, -4.35, -2.55
def t3_net():
    mb = MB()                                                            # a frame out from the sun deck, a net laced across it over the water
    for x, y in ((NX0, NY0), (NX0, NY1)): pile(mb, x, y, FZ + 0.12, 0.09)
    for a, b in (((NX0, NY0), (NX0, NY1)), ((NX0, NY0), (NX1, NY0)), ((NX0, NY1), (NX1, NY1))): tube(mb, [V(*a, FZ), V(*b, FZ)], 0.065, 'timber', seg=8, col=wood(), caps=True)
    node('T3S4_a_frame', mb)
    mb = MB(); f = lambda u, v: V(NX0 + (NX1 - NX0) * u, NY0 + (NY1 - NY0) * v, FZ - 0.02 - 0.3 * (math.sin(math.pi * u) * math.sin(math.pi * v)) ** 0.7); n = 11
    c = PAINT('efe6d0', 1.05)
    for i in range(n + 1):
        for k in range(2): 
            g = (lambda t: f(t, i / n)) if k else (lambda t: f(i / n, t))
            P = [g(t / 6) for t in range(7)]
            loft(mb, [[p - (V(0, 0.014, 0) if k else V(0.014, 0, 0)), p + (V(0, 0.014, 0) if k else V(0.014, 0, 0))] for p in P], 'paint', c, toward=(0, 0, 1))
    node('T3S4_b_net', mb)
    mb = MB()
    for u, v, col in ((0.3, 0.7, 'd9763a'), (0.62, 0.75, '3f8c93')): p = f(u, v); lathe(mb, p + V(0, 0, 0.0), [(0, 0.0), (0.2, 0.03), (0.26, 0.09), (0.2, 0.16), (0, 0.18)], 'paint', 8, PAINT(col, 1.15))
    node('T3S4_c_cushions', mb)
def t3_canoe():
    mb = MB(); cx, cy = DX1 + 1.0, 1.4; z = -0.98                          # afloat: the sea is 0.9 under
    L = 3.7; rows = []
    for i in range(11):
        t = i / 10; w = 0.3 * math.sin(math.pi * (0.04 + 0.92 * t)) ** 0.7; rise = 0.26 * abs(2 * t - 1) ** 3; y = cy - L / 2 + L * t
        rows.append([V(cx + math.cos(a) * w, y, z + 0.32 + rise + math.sin(a) * 0.36 * (1 if w > 0.1 else 0.75)) for a in (math.pi + math.pi * k / 8 for k in range(9))])
    loft(mb, rows, 'timber', (0.72, 0.5, 0.36), tile=1.4)
    loft(mb, [[p + V((0.03 if p.x < cx else -0.03), 0, 0.03) for p in r] for r in rows], 'timber', (0.95, 0.75, 0.58), tile=1.4, toward=(0, 0, 1))
    for i in (3, 7): y = cy - L / 2 + L * i / 10; tube(mb, [(cx - 0.32, y, z + 0.36), (cx + 0.7, y, z + 0.42), (cx + 0.95, y, z + 0.12)], 0.03, 'bamboo', seg=6, col=wood()); 
    tube(mb, [(cx + 0.95, cy - 1.35, z + 0.16), (cx + 0.95, cy - 1.0, z + 0.08), (cx + 0.95, cy + 1.0, z + 0.08), (cx + 0.95, cy + 1.35, z + 0.16)], [0.03, 0.065, 0.065, 0.03], 'timber', seg=7, col=wood(), caps=True)
    for i in (4, 6): y = cy - L / 2 + L * i / 10; box(mb, (cx, y, z + 0.27), (0.5, 0.18, 0.03), 'timber', col=wood())
    rope(mb, (DX1 - 0.1, 0.75, FZ + 0.1), (cx, cy - L / 2 + 0.3, z + 0.5), 0.12); beam(mb, (cx - 0.1, cy - 0.7, z + 0.34), (cx + 0.1, cy + 0.8, z + 0.4), 0.035, 0.035, 'timber', wood()); box(mb, (cx + 0.12, cy + 0.98, z + 0.41), (0.15, 0.4, 0.02), 'timber', col=wood())
    node('T3S5_a_canoe', mb)
    mb = MB()
    for x, y in ((-0.35, SY + 0.1), (1.45, SY + 0.1), (DX1 - 0.1, SY + 0.1), (DX0 + 0.1, SY + 0.1)):                       # torches on the rail's posts
        tube(mb, [(x, y, FZ + 0.9), (x, y, FZ + 1.5)], 0.03, 'bamboo', seg=6, col=wood()); lathe(mb, (x, y, FZ + 1.45), [(0.03, 0), (0.075, 0.12), (0.08, 0.2), (0.0, 0.2)], 'weave', 8, (0.8, 0.8, 0.8), tile=0.4)
        lathe(mb, (x, y, FZ + 1.64), [(0.04, 0), (0.05, 0.05), (0.025, 0.14), (0.0, 0.2)], 'glass', 6, uvs=LAMP)
    node('T3S5_b_torches', mb)
    mb = MB()                                                            # a round daybed under the pavilion, its cushions
    lathe(mb, (QX - 0.25, QY, FZ), [(0.72, 0.0), (0.78, 0.26), (0.0, 0.26)], 'weave', 16, (0.9, 0.9, 0.9), tile=0.7); lathe(mb, (QX - 0.25, QY, FZ + 0.26), [(0.74, 0.0), (0.77, 0.07), (0.7, 0.14), (0.0, 0.15)], 'paint', 16, PAINT('ece4d2', 1.1))
    for a, c in ((2.4, 'd9763a'), (3.1, '3f8c93'), (3.8, 'e0b45a')): lathe(mb, (QX - 0.25 + math.cos(a) * 0.5, QY + math.sin(a) * 0.5, FZ + 0.4), [(0, 0), (0.17, 0.02), (0.2, 0.08), (0.16, 0.15), (0, 0.17)], 'paint', 8, PAINT(c, 1.15))
    lamp(mb, QX, QY, 2.35, 1.1); node('T3S5_c_daybed', mb)

t1_piles(); t1_deck(); t1_walls(); t1_roof(); t1_details()
t2_deck(); t2_porch(); t2_steps(); t2_lamps()
t3_pav(); t3_net(); t3_canoe()

finish('house-stilt.glb', ground_z=-2.2, ground_col=(0.12, 0.42, 0.45), shots=[
    ('t1s3', (8.5, -11.5, 3.4), (0, 0.6, 1.5), 1, 3), ('t1', (8.5, -10.5, 4.4), (0, 0.6, 1.8), 1, 5), ('t1front', (0.5, -12, 1.9), (0, 0.6, 2.0), 1, 5),
    ('t2', (8.5, -11.5, 4.6), (0, -0.4, 1.6), 2, 5), ('t3', (7.0, -14, 5.2), (-0.6, -0.8, 1.6), 3, 5), ('t3left', (-13, -10.5, 5.0), (-1.2, -0.6, 1.6), 3, 5),
    ('back', (9.5, 11.0, 5.0), (-0.6, 0.6, 1.6), 3, 5), ('door', (2.0, -5.6, 1.9), (0.3, 0, 1.7), 2, 5, 26)])
