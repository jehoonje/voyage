# Inside the house on the water (src/cabin.js): sea-washed boards, walls of woven bamboo between poles, louvred shutters
# with the light between them, linen at the front windows, and the thatch's own underside on its bamboo poles, lashed
# with rope to round tie beams. And its furniture.
#   python3 tools/room-stilt.blend.py [--only room-stilt,rattanChair] [--preview DIR]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from room_kit import *
g = borrow('house-stilt')
for k in ('wood', 'PAINT', 'plank', 'LOUV', 'LAMP', 'ROPE', 'tex_pane'): globals()[k] = g[k]
def tex_linen():
    H, W = 128, 256; col = np.zeros((H, W, 3)); yy, xx = np.mgrid[0:H, 0:W]                   # four cloths across: linen, sea blue stripes, coral, sand
    for i, c in enumerate(('f1ebdd', '3f7f95', 'd9714f', 'd8c39a')): col[:, i * 64:(i + 1) * 64] = srgb(c)
    st = (xx >= 64) & (xx < 128) & ((yy % 16) < 5); col[st] = srgb('eee8d8')
    return to_image('linen', col * (0.95 + 0.06 * ((xx + yy) % 2) + 0.05 * vnoise(H, W, 32, 64, 5))[..., None])
def tex_lampw():
    """a woven lamp: bamboo strips with the light between"""
    N = 128; yy, xx = np.mgrid[0:N, 0:N]; a = ((xx + yy) % 32) < 11; b = ((xx - yy) % 32) < 11; bar = a | b
    day = np.where(bar[..., None], srgb('b98f55') * (0.85 + 0.3 * a)[..., None], srgb('f0d9a8')); glow = np.where(bar[..., None], np.array([0.2, 0.11, 0.04]), np.array([1.0, 0.78, 0.46]))
    return to_image('lampw', day), to_image('lampwglow', glow)
material('cloth', 'linen_vc', tex_linen()); paper('lamp', *tex_lampw())
CL = {'linen': 0.125, 'sea': 0.375, 'coral': 0.625, 'sand': 0.875}
def cloth(c, k=1.0): return lambda i, j: (CL[c] + ((j % 2) - 0.5) * 0.18, i * 0.16 * k + j * 0.02)
def lash(mb, p, d, r):
    """a rope lashing round a pole at p (d: the pole's way)"""
    u, w = frame(Vector(d)); 
    for k in (-1, 0, 1): c = Vector(p) + Vector(d).normalized() * k * 0.026; tube(mb, [c + (u * math.cos(a) + w * math.sin(a)) * r for a in (math.tau * i / 8 for i in range(9))], 0.014, 'paint', seg=4, col=ROPE)

def shell():
    objs = []; mb = MB(); a, b = X0 - 0.12, X1 + 0.12; n = 40; W = (Y1 - Y0 + 0.24) / n
    for i in range(n):                                                    # boards from wall to wall, butted here and there
        y0 = Y0 - 0.12 + i * W; cuts = [a] + sorted(rng.uniform(a + 0.8, b - 0.8) for _ in range(1 + i % 2)) + [b]
        for p, q in zip(cuts, cuts[1:]):
            if q - p < 0.1: continue
            seg_ = max(1, round((q - p) / 1.3)); c = tone(0.86, 1.14, rng.uniform(-0.02, 0.03))
            for k in range(seg_):
                s, e = p + (q - p) * k / seg_ + (0.004 if k == 0 else 0), p + (q - p) * (k + 1) / seg_ - (0.004 if k == seg_ - 1 else 0)
                mb.add([V(s, y0 + 0.004, FL), V(e, y0 + 0.004, FL), V(e, y0 + W - 0.004, FL), V(s, y0 + W - 0.004, FL)], [(i * 0.31, s / 1.6), (i * 0.31, e / 1.6), (i * 0.31 + W / 0.7, e / 1.6), (i * 0.31 + W / 0.7, s / 1.6)], 'timber', c, out=(0, 0, 1))
    mb.add([V(a, Y0 - 0.12, FL - 0.02), V(b, Y0 - 0.12, FL - 0.02), V(b, Y1 + 0.12, FL - 0.02), V(a, Y1 + 0.12, FL - 0.02)], [(0, 0)] * 4, 'timber', (0.16, 0.14, 0.12), out=(0, 0, 1))
    objs.append(mb.object('floor'))
    POST = {'front': (X0, 0.15, 2.4, X1), 'back': (X0, 0.0, 2.5, X1), 'left': (Y0, -1.1, 1.1, Y1), 'right': (Y0, -1.1, 1.1, Y1)}
    for w in ('back', 'front', 'left', 'right'):
        mb = MB(); u0, u1 = SPAN[w]; side = w in ('left', 'right'); H = holes(w)
        def pan(P_, u_): mb.add(P_, [(u_(p) / 0.9, p.z / 0.9) for p in P_], 'weave', tone(0.93, 1.02), out=IN[w])
        U = (lambda p: p.y) if side else (lambda p: p.x)
        for q in fill(w, u0 - 0.1, u1 + 0.1, FL, FL + WH + 0.15):
            nu, nz_ = max(1, round((q[1] - q[0]) / 0.6)), max(1, round((q[3] - q[2]) / 0.6))
            for i in range(nu):
                for j in range(nz_):
                    e = lambda s, t: at(w, q[0] + (q[1] - q[0]) * s, 0.04, q[2] + (q[3] - q[2]) * t); pan([e(i / nu, j / nz_), e((i + 1) / nu, j / nz_), e((i + 1) / nu, (j + 1) / nz_), e(i / nu, (j + 1) / nz_)], U)
        if side:
            n_ = 8; ys = [Y0 - 0.1 + (Y1 - Y0 + 0.2) * i / n_ for i in range(n_ + 1)]
            for y0_, y1_ in zip(ys, ys[1:]): pan([at(w, y0_, 0.04, FL + WH + 0.04), at(w, y1_, 0.04, FL + WH + 0.04), at(w, y1_, 0.04, slope(y1_) + 0.08), at(w, y0_, 0.04, slope(y0_) + 0.08)], U)
        for u in POST[w]:                                                  # poles: bamboo, two by two at the corners
            tube(mb, [at(w, u, 0.03, FL), at(w, u, 0.03, FL + WH + (0.02 if not side else slope(u) - FL - WH - 0.04))], 0.06, 'bamboo', seg=9, col=wood(0.9, 1.06)); lash(mb, at(w, u, 0.03, FL + WH - 0.09), (0, 0, 1), 0.068)
        cutd = [h for h in H if h[2] == 0]
        runs = [(u0 - 0.05, u1 + 0.05)] if not cutd else [(u0 - 0.05, cutd[0][0] - 0.02), (cutd[0][1] + 0.02, u1 + 0.05)]
        for p, q in runs:
            bx(mb, w, p, q, FL, FL + 0.09, -0.02, 0.06, 'timber', wood(0.75, 0.85), along='u'); tube(mb, [at(w, p, 0.02, FL + 0.84), at(w, q, 0.02, FL + 0.84)], 0.032, 'bamboo', seg=7, col=wood())
        for zz, r in ((FL + 2.13, 0.032), (FL + WH - 0.02, 0.055)): tube(mb, [at(w, u0 - 0.05, 0.02, zz), at(w, u1 + 0.05, 0.02, zz)], r, 'bamboo', seg=8, col=wood())
        if side: tube(mb, [at(w, -1.75, 0.02, FL + WH + 0.72), at(w, 1.75, 0.02, FL + WH + 0.72)], 0.032, 'bamboo', seg=7, col=wood())
        for a_, b_, lo, hi in H:
            z0, z1 = FL + lo, FL + hi; m = (a_ + b_) / 2
            def lv(p, q, zz0, zz1, o=0.05):
                P_ = [at(w, p, o, zz0), at(w, q, o, zz0), at(w, q, o, zz1), at(w, p, o, zz1)]; mb.add(P_, [LOUV(0, 0), LOUV(1, 0), LOUV(1, (zz1 - zz0) / 1.0), LOUV(0, (zz1 - zz0) / 1.0)], 'glass', out=IN[w])
            for u_ in (a_, b_): bx(mb, w, u_ - 0.04, u_ + 0.04, z0 - (0.04 if lo else 0), z1 + 0.04, -0.02, 0.1, 'timber', wood(0.8, 0.9), along='z')
            bx(mb, w, a_ - 0.04, b_ + 0.04, z1 - 0.03, z1 + 0.05, -0.025, 0.1, 'timber', wood(0.8, 0.9), along='u')
            if lo:
                bx(mb, w, a_ - 0.08, b_ + 0.08, z0 - 0.06, z0 + 0.02, -0.05, 0.1, 'timber', wood(0.85, 0.95), along='u'); lv(a_ + 0.04, m, z0 + 0.02, z1 - 0.03); lv(m, b_ - 0.04, z0 + 0.02, z1 - 0.03); bx(mb, w, m - 0.03, m + 0.03, z0, z1, 0.0, 0.07, 'timber', wood(0.8, 0.9), along='z')
            else:
                lv(a_ + 0.05, b_ - 0.05, FL + 0.95, z1); 
                for k in range(5): p = a_ + 0.04 + (b_ - a_ - 0.08) * k / 5; bx(mb, w, p + 0.003, p + (b_ - a_ - 0.08) / 5 - 0.003, FL + 0.02, FL + 0.98, 0.03, 0.07, 'timber', wood(0.85, 1.1), along='z')
                for zz in (FL + 0.12, FL + 0.98, z1 - 0.1): bx(mb, w, a_ + 0.03, b_ - 0.03, zz - 0.05, zz + 0.05, 0.015, 0.06, 'timber', wood(0.8, 0.9), along='u')
                for p in (a_ + 0.08, b_ - 0.08): bx(mb, w, p - 0.05, p + 0.05, FL + 0.02, z1, 0.02, 0.06, 'timber', wood(0.8, 0.92), along='z')
                tube(mb, [at(w, b_ - 0.16, -0.03, FL + 1.1), at(w, b_ - 0.16, -0.05, FL + 1.0), at(w, b_ - 0.16, -0.03, FL + 0.9)], 0.014, 'bamboo', seg=5, col=wood())
        if w == 'front' or w == 'back':                                    # linen drawn back at the windows
            for m in WINS[w]:
                tube(mb, [at(w, m - 0.78, -0.08, FL + 2.06), at(w, m + 0.78, -0.08, FL + 2.06)], 0.016, 'bamboo', seg=6, col=wood())
                for s in (-1, 1):
                    rows = []
                    for i in range(7):
                        t = i / 6; z = FL + 2.05 - t * 1.32; wd = 0.36 * (1 - 0.62 * math.exp(-((t - 0.68) / 0.2) ** 2)); ed = m + s * 0.76
                        rows.append([at(w, ed - s * wd * j / 9, -0.075 + 0.028 * math.sin(j * 2.1 + i * 0.25), z) for j in range(10)])
                    loft(mb, rows, 'cloth', (1, 1, 1), toward=IN[w], uvs=cloth('linen')); 
                    p = at(w, m + s * 0.69, -0.08, FL + 2.05 - 0.68 * 1.32); tube(mb, [p + (V(1, 0, 0) * math.cos(a) * 0.085 + V(0, 1, 0) * math.sin(a) * 0.045) for a in (math.tau * k / 8 for k in range(9))], 0.012, 'paint', seg=4, col=ROPE)
        objs.append(mb.object('wall_' + w))
    mb = MB()
    for sg in (-1, 1):
        ys = [sg * (Y1 + 0.12) * (1 - t / 6) for t in range(7)]
        loft(mb, [[V(X0 - 0.12 + (X1 - X0 + 0.24) * i / 14, y, slope(y) + 0.07) for i in range(15)] for y in ys], 'thatch', (0.92, 0.88, 0.8), tile=1.2, smooth=False, toward=(0, 0, -1))
        for k in range(9): y = sg * (Y1 - 0.15 - k * 0.37); tube(mb, [V(X0 - 0.1, y, slope(y) + 0.035), V(X1 + 0.1, y, slope(y) + 0.035)], 0.018, 'bamboo', seg=5, col=wood(0.8, 1.0))  # the laths the palm is tied to
        for i in range(12): x = X0 + 0.3 + (X1 - X0 - 0.6) * i / 11; tube(mb, [V(x, sg * (Y1 + 0.1), slope(Y1 + 0.1) - 0.045), V(x, 0, slope(0) - 0.03)], 0.042, 'bamboo', seg=7, col=wood(0.88, 1.08))
    tube(mb, [V(X0 - 0.1, 0, slope(0) - 0.11), V(X1 + 0.1, 0, slope(0) - 0.11)], 0.075, 'timber', seg=9, col=wood(0.8, 0.9))
    for x in (0.0, 2.5):
        c = wood(0.85, 0.95); tube(mb, [V(x, Y0 - 0.05, FL + WH + 0.05), V(x, 0, FL + WH + 0.08), V(x, Y1 + 0.05, FL + WH + 0.05)], 0.085, 'timber', seg=9, col=c); tube(mb, [V(x, 0, FL + WH + 0.1), V(x, 0, slope(0) - 0.12)], 0.06, 'timber', seg=8, col=c)
        for s in (-1, 1): tube(mb, [V(x, s * 1.15, FL + WH + 0.08), V(x, s * 0.1, FL + WH + 0.95)], 0.04, 'bamboo', seg=7, col=wood()); lash(mb, (x, s * 1.2, FL + WH + 0.075), (0, 1, 0), 0.095)
        lash(mb, (x, 0, FL + WH + 0.95), (0, 0, 1), 0.075); lash(mb, (x, 0, FL + WH + 0.2), (0, 0, 1), 0.075)
    objs.append(mb.object('roof'))
    return objs
if not ONLY or 'room-stilt' in ONLY: room('room-stilt', shell())

# ================================================================ the furniture
def pad(mb, x, y, z, w, d, h, c, r=0.05, n=4, puff=0.1, m='cloth', col=(1, 1, 1), k=1.0):
    pts = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for q in range(n): a = (a0 + q / (n - 1)) * math.pi / 2; pts.append((sx * (w / 2 - r) + math.cos(a) * r, sy * (d / 2 - r) + math.sin(a) * r))
    rows = [[V(x + px * f, y + py * f, z + q * h) for px, py in pts] for q, f in ((0, 0.96), (0.2, 1.0), (0.75, 1.0), (0.97, 0.95), (1 + puff * 0.6, 0.7), (1 + puff, 0.3))]
    loft(mb, rows, m, col, close=True, uvs=cloth(c, k)); mb.add(rows[-1], [(CL[c], 0.5)] * len(pts), m, col, True, out=(0, 0, 1))
def rattan(mb):
    """a deep rattan armchair: a hoop of poles, woven back and arms, a cushion"""
    seg = 13; R = 0.4
    def arc(k, r, y=0.0): a = math.pi * (0.0 + k / (seg - 1)); return V(math.cos(a) * r, math.sin(a) * r * 0.86 + y, 0)
    top = lambda k: 0.62 + 0.36 * math.sin(math.pi * k / (seg - 1)) ** 1.5
    rows = [[arc(k, R * f, -0.02) + V(0, 0, z0 + (top(k) - z0) * q) for k in range(seg)] for q, f, z0 in ((0, 0.86, 0.34), (0.5, 0.96, 0.34), (1.0, 1.05, 0.34))]
    fr = [[p + V(0, -0.3, 0) if False else p for p in r] for r in rows]
    for s in (0.014, -0.014): loft(mb, [[p + V(p.x, p.y, 0).normalized() * s for p in r] for r in fr], 'weave', (0.95, 0.9, 0.82), tile=0.55, toward=None if False else (0, 0, 1) if False else (0, 1 if s > 0 else -1, 0))
    tube(mb, [V(R * 1.05, -0.36, 0.56)] + rows[2] + [V(-R * 1.05, -0.36, 0.56)], 0.03, 'bamboo', seg=7, col=wood(0.85, 0.95), caps=True)
    for s in (-1, 1):                                                       # the arms forward, down to the front feet
        tube(mb, [V(s * R * 1.05, -0.36, 0.56), V(s * R * 0.98, -0.37, 0.3), V(s * R * 0.9, -0.32, 0.0)], 0.026, 'bamboo', seg=7, col=wood(0.85, 0.95))
        a, b = V(s * R * 0.86, -0.02, 0.34), V(s * R * 1.05, -0.02, 0.62)
        for o in (0.012, -0.012): P_ = [V(s * (R * 0.9 + o), -0.34, 0.32), V(s * (R * 0.86 + o), 0.0, 0.34), V(s * (R * 1.05 + o), 0.0, 0.62), V(s * (R * 1.05 + o), -0.36, 0.56)]; mb.add(P_, [(0, 0), (0.6, 0), (0.6, 0.5), (0, 0.45)], 'weave', (0.95, 0.9, 0.82), out=(s * (1 if o > 0 else -1), 0, 0))
        tube(mb, [V(s * 0.24, 0.25, 0.34), V(s * 0.3, 0.33, 0.0)], 0.026, 'bamboo', seg=7, col=wood(0.85, 0.95))
    loft(mb, [[V(x, y, 0.33) for x in (-0.36, 0, 0.36)] for y in (-0.36, 0.0, 0.24)], 'weave', (0.85, 0.8, 0.72), tile=0.55, toward=(0, 0, 1))
    for q in ([V(-0.36, -0.36, 0.32), V(0.36, -0.36, 0.32)], [V(-0.33, -0.3, 0.12), V(0.33, -0.3, 0.12)], [V(-0.28, 0.3, 0.12), V(0.28, 0.3, 0.12)]): tube(mb, q, 0.022, 'bamboo', seg=6, col=wood(0.85, 0.95))
    pad(mb, 0, -0.1, 0.33, 0.62, 0.5, 0.1, 'linen', r=0.12, puff=0.25)
    rows = [[V(x * k, 0.2 + q + z * 0.18, 0.44 + z * k) for x, z in ((-0.23, 0), (0.23, 0), (0.25, 0.2), (0.21, 0.38), (-0.21, 0.38), (-0.25, 0.2))] for q, k in ((-0.09, 0.8), (-0.06, 1.0), (0.0, 1.0), (0.02, 0.85))]
    loft(mb, rows, 'cloth', (1, 1, 1), close=True, uvs=cloth('coral')); mb.add(rows[0], [(CL['coral'], 0.4)] * 6, 'cloth', (1, 1, 1), True, out=(0, -1, 0.2))
def canopy(mb):
    """a bed under a white net hung from four bamboo posts"""
    W, D, H = 2.12, 1.5, 2.05
    for sx in (-1, 1):
        for sy in (-1, 1): tube(mb, [V(sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), 0), V(sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), H - 0.02)], 0.04, 'bamboo', seg=8, col=wood(0.88, 1.0)); lash(mb, (sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), H - 0.08), (0, 0, 1), 0.046)
    for z, r in ((H - 0.07, 0.03), (0.26, 0.045)):
        for s in (-1, 1): tube(mb, [V(-W / 2, s * (D / 2 - 0.05), z), V(W / 2, s * (D / 2 - 0.05), z)], r, 'bamboo', seg=7, col=wood()); tube(mb, [V(s * (W / 2 - 0.05), -D / 2, z), V(s * (W / 2 - 0.05), D / 2, z)], r, 'bamboo', seg=7, col=wood())
    box(mb, (0, 0, 0.24), (W - 0.12, D - 0.12, 0.1), 'timber', col=wood(0.8, 0.9)); pad(mb, 0, 0, 0.29, W - 0.14, D - 0.14, 0.17, 'linen', r=0.08, puff=0.12)
    top = lambda s, t: V(0.985 - s * 1.35, (-0.712, -0.7, -0.62, 0.0, 0.62, 0.7, 0.712)[round(t * 6)], (0.31, 0.44, 0.487, 0.5, 0.487, 0.44, 0.31)[round(t * 6)] + 0.006 * math.sin(s * 11 + t * 7))
    loft(mb, [[top(i / 7, j / 6) for j in range(7)] for i in range(8)], 'cloth', (1, 1, 1), toward=(0, 0, 1), uvs=cloth('sea', 1.2)); loft(mb, [[top(0, j / 6) for j in range(7)], [top(0, j / 6) + V(0.02, 0, -0.2 if 0 < j < 6 else 0) for j in range(7)]], 'cloth', (0.9, 0.9, 0.9), toward=(1, 0, 0), uvs=cloth('sea'))
    for s, c in ((-1, 'linen'), (1, 'linen')): pad(mb, -0.72, s * 0.34, 0.49, 0.4, 0.58, 0.12, c, r=0.1, puff=0.3)
    pad(mb, -0.5, 0.0, 0.52, 0.3, 0.42, 0.12, 'coral', r=0.09, puff=0.3)
    # the head: woven, between its posts; the net gathered at each post, slack along the top
    for o in (0.012, -0.012): P_ = [V(-W / 2 + 0.05 + o, -D / 2 + 0.05, 0.3), V(-W / 2 + 0.05 + o, D / 2 - 0.05, 0.3), V(-W / 2 + 0.05 + o, D / 2 - 0.05, 0.95), V(-W / 2 + 0.05 + o, -D / 2 + 0.05, 0.95)]; mb.add(P_, [(0, 0), (2, 0), (2, 0.9), (0, 0.9)], 'weave', (0.95, 0.92, 0.85), out=(1 if o > 0 else -1, 0, 0))
    tube(mb, [V(-W / 2 + 0.05, -D / 2, 0.95), V(-W / 2 + 0.05, D / 2, 0.95)], 0.03, 'bamboo', seg=7, col=wood())
    for sx in (-1, 1):
        for sy in (-1, 1):
            rows = []
            for i in range(7):
                t = i / 6; z = H - 0.06 - t * (H - 0.12); wd = 0.3 * (1 - 0.7 * math.exp(-((t - 0.45) / 0.22) ** 2)); rows.append([V(sx * (W / 2 - 0.05) - sx * wd * j / 8, sy * (D / 2 - 0.035 + 0.022 * math.sin(j * 2.2)), z) for j in range(9)])
            cloth_(mb, rows, 'cloth', (0, 1, 0), (1.05, 1.05, 1.05), cloth('linen'))
    for sy in (-1, 1):
        rows = [[V(-W / 2 + 0.05 + (W - 0.1) * j / 14, sy * (D / 2 - 0.03), H - 0.05 - i * (0.05 + 0.1 * abs(math.sin(math.pi * j / 14 * 2)))) for j in range(15)] for i in range(3)]
        cloth_(mb, rows, 'cloth', (0, 1, 0), (1.05, 1.05, 1.05), cloth('linen'))
def surfboard(mb):
    """a longboard leaning on the wall, a coral stripe and a wooden stringer"""
    L, W = 2.0, 0.5; n = 14; out = lambda t: W / 2 * max(0.02, (1 - abs(2 * t - 0.96) ** 2.6)) ** 0.62
    P = lambda t, s, f: V(s * out(t), 0.19 - 0.3 * (0.02 + t * 0.98) + 0.05 * (abs(2 * t - 1) ** 3) * -1 + f * 0.03 * (1 - s * s * 0.8), 0.0) if 0 else V(s * out(t), -0.1 + 0.2 * t - 0.05 * max(0, 2 * t - 1) ** 3 - f * 0.032 * (1 - s * s * 0.85), t * L * 0.99)
    S = (-1, -0.72, -0.4, -0.09, -0.03, 0.03, 0.09, 0.4, 0.72, 1)
    cl = lambda i, j: PAINT('a87c4c') if 4 <= j <= 4 else PAINT('d9714f', 1.15) if j in (3, 5) and False else PAINT('e9714a', 1.1) if j in (1, 7) else PAINT('3f8597', 1.1) if i < 3 else PAINT('f3ecdb', 1.12)
    loft(mb, [[P(i / n, s, 1) for s in S] for i in range(n + 1)], 'paint', cl, toward=(0, -1, 0)); loft(mb, [[P(i / n, s, -1) for s in S] for i in range(n + 1)], 'paint', PAINT('e8e0cd'), toward=(0, 1, 0))
def palm(mb):
    """a young palm in a basket"""
    lathe(mb, (0, 0, 0), [(0.0, 0), (0.15, 0), (0.2, 0.12), (0.205, 0.26), (0.18, 0.34), (0.19, 0.36), (0.165, 0.36), (0.16, 0.31), (0, 0.31)], 'weave', 14, (0.95, 0.9, 0.82), tile=0.45)
    for s in (-1, 1): tube(mb, [V(s * 0.19, -0.05, 0.31), V(s * 0.25, 0, 0.35), V(s * 0.19, 0.05, 0.31)], 0.012, 'paint', seg=5, col=ROPE)
    st = [V(0, 0, 0.3), V(0.02, 0.01, 0.55), V(0.0, 0.0, 0.78)]; tube(mb, st, [0.035, 0.026, 0.02], 'thatch', seg=7, col=(0.6, 0.52, 0.42))
    for i in range(10):
        a = i * 2.39996; l = rng.uniform(0.42, 0.6); up = 1.15 - i * 0.07; d = V(math.cos(a), math.sin(a), 0); sd = V(-math.sin(a), math.cos(a), 0)
        R_ = lambda t: V(0, 0, 0.72 + i * 0.008) + d * l * (t * 0.9 - 0.15 * t * t) + V(0, 0, l * (up * t * 1.5 - 1.35 * t * t))
        gc = PAINT('4d8a3c', rng.uniform(0.85, 1.3)); tube(mb, [R_(t / 4) for t in range(5)], [0.009, 0.008, 0.006, 0.004, 0.002], 'paint', seg=4, col=PAINT('7d9a4c'))
        for k in range(9):                                                # its leaflets, in pairs, drooping
            t = 0.2 + 0.8 * k / 8; p = R_(t); q = (R_(min(1, t + 0.05)) - R_(t - 0.05)).normalized(); ll = 0.2 * math.sin(math.pi * (0.18 + 0.75 * k / 8))
            for s in (-1, 1):
                e = p + (sd * s * 0.8 + q * 0.6) * ll - V(0, 0, ll * 0.35); m_ = p.lerp(e, 0.45) + V(0, 0, 0.012); wv = q * 0.017
                for o in (1, -1): mb.add([p - wv * 0.4, m_ - wv, e, m_ + wv], [(0, 0)] * 4, 'paint', gc, True, out=(0, 0, o))
def wlamp(mb):
    """a woven lampshade like a fish trap, its light through the strips"""
    prof = [(0.05, 0.42), (0.11, 0.39), (0.2, 0.3), (0.24, 0.19), (0.22, 0.08), (0.17, 0.0)]
    lathe(mb, (0, 0, 0), prof, 'lamp', 16, uvs=lambda i, j: (j / 16 * 4, i * 0.42))
    for i in range(16): a = math.tau * i / 16; tube(mb, [V(math.cos(a) * r, math.sin(a) * r, z) for r, z in prof], 0.006, 'bamboo', seg=3, col=wood(0.85, 1.0))
    for r, z in prof: tube(mb, [V(math.cos(a) * r, math.sin(a) * r, z) for a in (math.tau * k / 16 for k in range(17))], 0.008, 'bamboo', seg=4, col=wood(0.85, 1.0))
    lathe(mb, (0, 0, 0), [(0.0, 0.45), (0.05, 0.45), (0.05, 0.41)], 'timber', 8, wood(0.6, 0.7)); lathe(mb, (0, 0, 0.17), [(0.0, -0.05), (0.045, -0.02), (0.05, 0.03), (0.0, 0.09)], 'lamp', 8, uvs=lambda i, j: (0.46, 0.02))
piece('rattanChair', rattan); piece('canopyBed', canopy); piece('surfboard', surfboard); piece('pottedPalm', palm); piece('wovenLamp', wlamp, hang=True)

PI = math.pi
SET = ['room-stilt', ('canopyBed', -1.55, 2.2, 0, FL), ('rattanChair', 3.2, 1.2, 0.6, FL), ('rattanChair', 1.7, 1.6, -0.5, FL), ('pottedPalm', 4.85, 2.75, 0, FL), ('surfboard', 5.1, -1.6, -PI / 2, FL), ('wovenLamp', 1.25, 0.2, 0, 2.55)]
look('in', (4.6, -2.7, 2.35), (0.4, 1.3, 1.35), SET, 20, power=90, hide=('wall_front',) if 0 else ())
look('door', (-2.2, 2.6, 2.2), (2.6, -2.2, 1.3), SET, 20, power=90)
look('set1', (0.4, -4.2, 2.0), (0.4, 0, 0.75), [('rattanChair', -1.3, 0, 0.3, 0), ('pottedPalm', -0.4, 0.4, 0, 0), ('surfboard', 0.35, 0.4, 0, 0), ('wovenLamp', 1.1, 0, 0, 0.9), ('rattanChair', 1.8, 0, PI * 0.8, 0)], 32, lamp=(-1, -3, 3))
look('set2', (1.6, -4.0, 2.3), (0, 0, 0.8), [('canopyBed', 0, 0, 0, 0)], 30, lamp=(-1, -3, 3))
