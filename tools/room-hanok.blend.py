# Inside the hanok (src/cabin.js): an oiled-paper floor (장판) with a strip of framed boards (마루) by the door, white plaster
# between square posts, paper windows and doors with their close bars (띠살), and overhead the bare rafters with white
# plaster between them, on curved great beams (연등천장). And its furniture.
#   python3 tools/room-hanok.blend.py [--only room-hanok,soban] [--preview DIR]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from room_kit import *
g = borrow('house-hanok')
for k in ('double', 'leaf', 'maru', 'slab', 'ring_pull', 'jar', 'wood', 'PAINT', 'D_UV', 'W_UV', 'tex_timber', 'tex_plaster'): globals()[k] = g[k]

def tex_jang():
    """oiled hanji on the warm floor: honey yellow sheets, lapped, polished by feet (a metre a sheet: the image is two by two)"""
    N = 512; cl = fbm(N, N, 5, 5, 4, 61); f = fbm(N, N, 60, 60, 2, 62) - 0.5; fib = fbm(N, N, 20, 90, 2, 63) - 0.5
    col = srgb('c99a4e') * (0.86 + 0.26 * cl[..., None]) * (1 + f[..., None] * 0.08 + fib[..., None] * 0.1)
    yy, xx = np.mgrid[0:N, 0:N]
    for a in (xx % 256, yy % 256): col[a < 9] *= 0.93; col[a < 2] *= 0.8; col[(a > 8) & (a < 11)] *= 1.05
    return to_image('jang', col)
def tex_silk():
    """a strip of silks, eight across: crimson, indigo, celadon, yellow, plum, cream, green, black (each with a woven shimmer)"""
    H, W = 128, 256; col = np.zeros((H, W, 3))
    for i, c in enumerate(('a3283a', '2b3f73', '8fae9a', 'd8a63c', '6d3a5e', 'eadfca', '4f7a52', '2a2522')): col[:, i * 32:(i + 1) * 32] = srgb(c)
    yy, xx = np.mgrid[0:H, 0:W]; d = np.abs((xx % 16) - 8) + np.abs((yy % 16) - 8)
    col *= (0.96 + 0.1 * (d < 5) + 0.05 * ((xx + yy) % 2))[..., None]
    return to_image('silk', col)
def tex_screen_():
    """six panels of ink and pale colour: far mountains, a river, pines, a moon (산수화), each in its silk border"""
    H, W = 512, 1024; paper_ = srgb('eadfc3') * (0.94 + 0.08 * fbm(H, W, 5, 10, 4, 71)[..., None]); col = paper_.copy()
    yy, xx = np.mgrid[0:H, 0:W]; rs = np.random.RandomState(8)
    def ridge_(seed, base, amp, oct=4): return base - amp * (fbm(4, W, 2, 6, oct, seed)[0] - 0.35) * 2
    for i, (b, a, c, k) in enumerate(((210, 70, '9fb0ae', 0.35), (255, 85, '7b9290', 0.5), (310, 90, '55706a', 0.62))):   # ranges, each nearer one darker, mist at its foot
        line = ridge_(80 + i, b, a); dep = (yy - line[None, :]); m = dep > 0
        fade = np.clip(1 - dep / 130, 0, 1) * k * (0.8 + 0.4 * fbm(H, W, 30, 60, 3, 90 + i)); col = np.where(m[..., None], col * (1 - fade[..., None]) + srgb(c) * fade[..., None], col)
    riv = (yy > 372) & (yy < 440); col[riv] = col[riv] * 0.8 + srgb('a9c0c0') * 0.2
    for k in range(40): y = rs.randint(376, 436); x = rs.randint(0, W - 60); col[y:y + 1, x:x + rs.randint(20, 60)] *= 0.86
    bank = ridge_(95, 452, 22); m = yy > bank[None, :]; col[m] = (col * 0.35 + srgb('6f7a56') * 0.65)[m]
    for k in range(9):                                                  # pines: a leaning trunk, flat clouds of needles
        x = int((k + 0.3 + rs.rand() * 0.4) * W / 9); y = int(bank[min(W - 1, x)]) + 4; h = rs.randint(90, 170); lean = rs.uniform(-0.3, 0.3)
        for t in range(h): xx0 = int(x + lean * t + 5 * math.sin(t / 22)); w = max(1, int(5 * (1 - t / h) + 1)); col[max(0, y - t), max(0, xx0 - w):min(W, xx0 + w)] = srgb('4a3526')
        for q in range(7):
            t = h * (0.45 + 0.55 * q / 6); cx = x + lean * t + 5 * math.sin(t / 22) + rs.uniform(-26, 26) * (1.2 - q / 8); cy = y - t; r = rs.uniform(16, 28)
            d = ((xx - cx) / r) ** 2 + ((yy - cy) / (r * 0.36)) ** 2; m = d < 1 - 0.5 * rs.rand(H, W) * (d > 0.4); col[m] = srgb('2f4a38') * (0.8 + 0.4 * rs.rand())
    d = np.hypot(xx - 770, yy - 92); col[d < 34] = srgb('f6ecd0'); col[(d >= 34) & (d < 36)] *= 0.8
    P = W / 6; e = np.minimum(xx % P, P - xx % P); b = (e < 14) | (yy < 26) | (yy > H - 58)
    col[b] = (srgb('32476b') * (0.92 + 0.12 * ((xx + yy) % 8 < 4))[..., None])[b]; col[(e < 16) & (e >= 14)] = srgb('cdb26a')
    return to_image('byeongpung', col)
def tex_lamp():
    N = 64; yy, xx = np.mgrid[0:N, 0:N] / N; k = 0.75 + 0.35 * np.exp(-((yy - 0.55) / 0.3) ** 2)
    return to_image('hanji', srgb('f3e4bf') * np.ones((N, N, 1))), to_image('hanjiglow', np.array([1.0, 0.82, 0.55]) * k[..., None])
material('jang', 'jang_vc', tex_jang()); material('silk', 'silk_vc', tex_silk()); material('picture', 'picture_vc', tex_screen_())
paper('lamp', *tex_lamp())
SK = {k: (i + 0.5) / 8 for i, k in enumerate(('red', 'blue', 'jade', 'gold', 'plum', 'cream', 'green', 'black'))}
def silk(c, s=6.0):
    """uv: a swatch's own column, running along it (v in metres)"""
    return lambda i, j: (SK[c] + ((j % 2) - 0.5) * 0.09, i * 0.13)

# ================================================================ the room
POSTS = {'front': (X0, 0.0, 2.5, X1), 'back': (X0, 0.0, 2.5, X1), 'left': (Y0, -1.35, 1.35, Y1), 'right': (Y0, -1.35, 1.35, Y1)}
def shell():
    objs = []
    mb = MB(); maru(mb, X0 - 0.15, X1 + 0.15, Y0 - 0.15, -1.55, FL, False)
    mb.add([V(X0 - 0.2, Y0 - 0.2, FL - 0.07), V(X1 + 0.2, Y0 - 0.2, FL - 0.07), V(X1 + 0.2, -1.4, FL - 0.07), V(X0 - 0.2, -1.4, FL - 0.07)], [(0, 0)] * 4, 'timber', (0.15, 0.12, 0.1), out=(0, 0, 1))   # (dark under the boards' seams)
    a, b, c, d = X0 - 0.15, X1 + 0.15, -1.45, Y1 + 0.15                 # the papered floor, cut fine enough to hold its shade
    us = [a + (b - a) * i / 12 for i in range(13)]; vs = [c + (d - c) * i / 7 for i in range(8)]
    loft(mb, [[V(u, v, FL) for u in us] for v in vs], 'jang', (1, 1, 1), smooth=False, toward=(0, 0, 1), uvs=lambda i, j: (us[j] / 2, vs[i] / 2))
    slab(mb, a, b, -1.55, -1.45, FL - 0.1, FL + 0.004, 'timber', col=wood(0.72, 0.78))
    objs.append(mb.object('floor'))
    for w in ('back', 'front', 'left', 'right'):
        mb = MB(); u0, u1 = SPAN[w]; side = w in ('left', 'right'); top = FL + WH + 0.02
        for q in fill(w, u0 - 0.1, u1 + 0.1, FL, top): 
            # (cut into metre squares, so the corners' shade stays in the corners)
            nu, nz_ = max(1, round((q[1] - q[0]) / 0.6)), max(1, round((q[3] - q[2]) / 0.6))
            for i in range(nu):
                for j in range(nz_):
                    e = lambda s, t: at(w, q[0] + (q[1] - q[0]) * s, 0.025, q[2] + (q[3] - q[2]) * t)
                    P_ = [e(i / nu, j / nz_), e((i + 1) / nu, j / nz_), e((i + 1) / nu, (j + 1) / nz_), e(i / nu, (j + 1) / nz_)]
                    mb.add(P_, [((p.x + p.y) / 1.6, p.z / 1.6) for p in P_], 'white', (0.99, 0.99, 0.98), out=IN[w])
        H = holes(w); d = [h for h in H if h[2] == 0]
        def rail_(z0, z1, o0, o1, c, cut):
            for a_, b_, _, _ in ([(u0 - 0.1, u1 + 0.1, 0, 0)] if not cut else [(p, q, 0, 0) for p, q in zip([u0 - 0.1] + [h[1] for h in sorted(cut)], [h[0] for h in sorted(cut)] + [u1 + 0.1])]):
                bx(mb, w, a_, b_, z0, z1, o0, o1, 'timber', c, along='u')
        rail_(FL, FL + 0.11, -0.03, 0.12, wood(0.8, 0.9), d); rail_(FL + 0.84, FL + 0.93, -0.012, 0.1, wood(0.86, 0.96), d)
        rail_(FL + 2.12, FL + 2.21, -0.012, 0.1, wood(0.86, 0.96), []); rail_(FL + WH - 0.06, FL + WH + 0.16, -0.05, 0.14, wood(0.8, 0.92), [])
        for u in POSTS[w]: bx(mb, w, u - 0.09, u + 0.09, FL, FL + WH, -0.045, 0.13, 'timber', wood(0.86, 1.0), along='z')
        yy = {'front': Y0 - 0.05, 'back': Y1 + 0.05, 'left': X0 - 0.05, 'right': X1 + 0.05}[w]
        for a_, b_, lo, hi in H:
            if lo == 0: double(mb, (a_ + b_) / 2, b_ - a_ - 0.1, yy, FL + 0.08, FL + hi - 0.03, D_UV, 0.3); ring_pull(mb, 1.21, yy + 0.04, FL + 1.0); ring_pull(mb, 1.29, yy + 0.04, FL + 1.0)
            else: double(mb, (a_ + b_) / 2, b_ - a_ - 0.06, yy, FL + lo + 0.02, FL + hi - 0.02, W_UV, axis='y' if side else 'x')
            m_ = (a_ + b_) / 2; bx(mb, w, m_ - 0.03, m_ + 0.03, FL + lo, FL + hi, 0.075, 0.095, 'timber', (0.5, 0.45, 0.42), along='z')          # (no daylight between the leaves)
            for z_ in (FL + lo, FL + hi): bx(mb, w, a_ - 0.02, b_ + 0.02, z_ - 0.04, z_ + 0.04, 0.075, 0.095, 'timber', (0.5, 0.45, 0.42), along='u')
        if side:                                                          # the gable over the head beam: white, a king post, a cross beam
            n_ = 8; ys = [Y0 - 0.1 + (Y1 - Y0 + 0.2) * i / n_ for i in range(n_ + 1)]; x = X0 - 0.025 if w == 'left' else X1 + 0.025
            for y0_, y1_ in zip(ys, ys[1:]):
                P_ = [V(x, y0_, FL + WH + 0.1), V(x, y1_, FL + WH + 0.1), V(x, y1_, slope(y1_) + 0.05), V(x, y0_, slope(y0_) + 0.05)]
                mb.add(P_, [(p.y / 1.6, p.z / 1.6) for p in P_], 'white', (0.97, 0.97, 0.96), out=IN[w])
            for y in (-1.35, 0.0, 1.35): bx(mb, w, y - 0.07, y + 0.07, FL + WH, slope(y) - 0.02, -0.04, 0.06, 'timber', wood(), along='z')
            bx(mb, w, -1.7, 1.7, FL + WH + 0.72, FL + WH + 0.84, -0.03, 0.06, 'timber', wood(), along='u')
        objs.append(mb.object('wall_' + w))
    mb = MB()                                                            # the roof from below
    for sg in (-1, 1):
        ys = [sg * (Y1 + 0.12) * (1 - t / 4) for t in range(5)]
        loft(mb, [[V(X0 - 0.12 + (X1 - X0 + 0.24) * i / 14, y, slope(y) + 0.045) for i in range(15)] for y in ys], 'white', (0.96, 0.96, 0.95), tile=1.6, smooth=False, toward=(0, 0, -1))
        n = 23
        for i in range(n):
            x = X0 + 0.16 + (X1 - X0 - 0.32) * i / (n - 1) + rng.uniform(-0.012, 0.012); r = rng.uniform(0.052, 0.062)
            tube(mb, [V(x, sg * (Y1 + 0.1), slope(Y1 + 0.1) - 0.02 - 0.05), V(x, sg * 1.6, slope(1.6) - 0.02), V(x, sg * 0.02, slope(0) - 0.02)], r, 'timber', seg=7, col=wood(0.84, 1.08))
        tube(mb, [V(X0 - 0.1, sg * 1.6, slope(1.6) - 0.18), V(X1 + 0.1, sg * 1.6, slope(1.6) - 0.18)], 0.105, 'timber', seg=10, col=wood(0.86, 0.96))
    tube(mb, [V(X0 - 0.1, 0, slope(0) - 0.2), V(X1 + 0.1, 0, slope(0) - 0.2)], 0.125, 'timber', seg=12, col=wood(0.84, 0.92))
    for x in (0.0, 2.5):                                                  # the great beams, bowed as the pine grew
        c = wood(0.82, 0.92); P_ = [V(x, y, FL + WH + 0.03 + 0.17 * (1 - (y / Y1) ** 2)) for y in (Y0 - 0.05, -1.9, -0.7, 0.7, 1.9, Y1 + 0.05)]
        tube(mb, P_, [0.13, 0.145, 0.15, 0.15, 0.145, 0.13], 'timber', seg=9, col=c)
        for y in (-1.6, 1.6): box(mb, (x, y, FL + WH + 0.43), (0.16, 0.2, 0.52), 'timber', col=wood(0.9, 1.0), along='z')
        tube(mb, [V(x, -1.75, FL + WH + 0.76), V(x, 1.75, FL + WH + 0.76)], 0.1, 'timber', seg=8, col=c, caps=True)
        hexa(mb, [V(x - 0.07, -0.32, FL + WH + 0.84), V(x + 0.07, -0.32, FL + WH + 0.84), V(x + 0.07, 0.32, FL + WH + 0.84), V(x - 0.07, 0.32, FL + WH + 0.84), V(x - 0.07, -0.14, FL + WH + 1.32), V(x + 0.07, -0.14, FL + WH + 1.32), V(x + 0.07, 0.14, FL + WH + 1.32), V(x - 0.07, 0.14, FL + WH + 1.32)], 'timber', wood(0.9, 1.0))
    objs.append(mb.object('roof'))
    return objs
if not ONLY or 'room-hanok' in ONLY: room('room-hanok', shell())

# ================================================================ the furniture
BR = PAINT('8f6c34', 1.2); LACQ = (0.62, 0.4, 0.32); IRON = PAINT('2c2a28')
def pad(mb, x, y, z, w, d, h, m, col, uvs=None, r=0.05, n=4, puff=0.0):
    """a stuffed thing: a rounded slab, puffed a little"""
    pts = []
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for k in range(n): a = (a0 + k / (n - 1)) * math.pi / 2; pts.append((sx * (w / 2 - r) + math.cos(a) * r, sy * (d / 2 - r) + math.sin(a) * r))
    rows = [[V(x + px * k, y + py * k, z + q * h) for px, py in pts] for q, k in ((0, 0.97), (0.18, 1.0), (0.75, 1.0), (0.97, 0.965), (1.0 + puff * 0.6, 0.72), (1.0 + puff, 0.3))]
    loft(mb, rows, m, col, close=True, uvs=uvs); mb.add(rows[-1], [uvs(5, 0) if uvs else (0, 0)] * len(pts), m, col, True, out=(0, 0, 1))
def soban(mb):
    """a little table one eats at on the floor (나주소반): a cut-cornered tray on legs bowed like a tiger's"""
    W, D, H = 0.72, 0.5, 0.3; c = 0.09
    ring = [(-W / 2 + c, -D / 2), (W / 2 - c, -D / 2), (W / 2, -D / 2 + c), (W / 2, D / 2 - c), (W / 2 - c, D / 2), (-W / 2 + c, D / 2), (-W / 2, D / 2 - c), (-W / 2, -D / 2 + c)]
    R = lambda k, z: [V(x * k, y * k, z) for x, y in ring]
    loft(mb, [R(0.94, H - 0.045), R(1, H - 0.03), R(1, H), R(0.965, H), R(0.955, H - 0.018)], 'timber', LACQ, close=True, smooth=False)
    mb.add(R(0.955, H - 0.018), [(p[0] * 1.4, p[1] * 3) for p in ring], 'timber', (0.7, 0.46, 0.36), out=(0, 0, 1)); mb.add(R(0.94, H - 0.045), [(p[0], p[1]) for p in ring], 'timber', LACQ, out=(0, 0, -1))
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube(mb, [V(sx * (W / 2 - 0.1), sy * (D / 2 - 0.09), H - 0.05), V(sx * (W / 2 - 0.045), sy * (D / 2 - 0.05), H * 0.62), V(sx * (W / 2 - 0.085), sy * (D / 2 - 0.08), 0.07), V(sx * (W / 2 - 0.05), sy * (D / 2 - 0.05), 0.0)], [0.03, 0.026, 0.018, 0.024], 'timber', seg=7, col=LACQ)
        beam(mb, V(sx * (W / 2 - 0.09), -D / 2 + 0.07, 0.085), V(sx * (W / 2 - 0.09), D / 2 - 0.07, 0.085), 0.018, 0.025, 'timber', LACQ)
    for sy in (-1, 1):
        beam(mb, V(-W / 2 + 0.08, sy * (D / 2 - 0.08), 0.085), V(W / 2 - 0.08, sy * (D / 2 - 0.08), 0.085), 0.018, 0.025, 'timber', LACQ); beam(mb, V(-W / 2 + 0.1, sy * (D / 2 - 0.06), H - 0.075), V(W / 2 - 0.1, sy * (D / 2 - 0.06), H - 0.075), 0.014, 0.05, 'timber', LACQ)
def byeongpung(mb):
    """a folding screen of six leaves, a painted river valley across them"""
    n, w, h, t = 6, 0.42, 1.55, 0.36; dx = math.sqrt(w * w - (t - 0.06) ** 2)
    xs = [(i - n / 2) * dx for i in range(n + 1)]; ys = [(t - 0.06) / 2 * (1 if i % 2 else -1) for i in range(n + 1)]
    for i in range(n):
        a, b = V(xs[i], ys[i], 0), V(xs[i + 1], ys[i + 1], 0); d = (b - a).normalized(); nn = V(d.y, -d.x, 0)
        if nn.y > 0: nn = -nn
        a, b = a + d * 0.006, b - d * 0.006
        F = lambda s, z, o: a.lerp(b, s) + nn * o + V(0, 0, z)
        for o, m in ((0.012, 'picture'), (-0.012, 'silk')):
            for j in range(4):
                z0, z1 = 0.05 + (h - 0.05) * j / 4, 0.05 + (h - 0.05) * (j + 1) / 4
                uv = [((i + s) / n, v) for s, v in ((0, j / 4), (1, j / 4), (1, (j + 1) / 4), (0, (j + 1) / 4))] if m == 'picture' else [(SK['blue'] + s * 0.05, z) for s, z in ((-1, z0), (1, z0), (1, z1), (-1, z1))]
                mb.add([F(0, z0, o), F(1, z0, o), F(1, z1, o), F(0, z1, o)], uv, m, (1, 1, 1), out=nn * (1 if o > 0 else -1))
        for s in (0, 1): beam(mb, F(s, 0, 0), F(s, h, 0), 0.02, 0.028, 'timber', (0.42, 0.34, 0.3))
        for z in (0.05, h): beam(mb, F(0, z, 0), F(1, z, 0), 0.028, 0.02, 'timber', (0.42, 0.34, 0.3))
def plate(mb, x, y, z, w, h, col=BR, t=0.006): box(mb, (x, y, z), (w, t, h), 'stone', col=col)
def bandaji(mb):
    """a chest that opens at its front's upper half (반닫이): thick zelkova boards, iron and brass fittings"""
    W, D, H = 0.96, 0.44, 0.8; c = (0.78, 0.56, 0.42)
    box(mb, (0, 0, 0.42), (W, D, 0.68), 'timber', col=c, along='x'); slab(mb, -W / 2 - 0.02, W / 2 + 0.02, -D / 2 - 0.015, D / 2, H - 0.04, H, 'timber', col=(0.7, 0.5, 0.38))
    for sx in (-1, 1): box(mb, (sx * (W / 2 - 0.05), 0, 0.045), (0.1, D, 0.09), 'timber', col=(0.66, 0.46, 0.35))
    y = -D / 2 - 0.004
    slab(mb, -W / 2 + 0.03, W / 2 - 0.03, y - 0.012, y + 0.01, 0.42, H - 0.06, 'timber', col=(0.84, 0.6, 0.45)); y -= 0.013
    for x in (-0.3, 0.0, 0.3): plate(mb, x, y, 0.42, 0.09, 0.2, IRON); lathe(mb, (x, y, 0.42), [(0, 0)], 'stone', 3) if 0 else None
    plate(mb, 0, y - 0.002, 0.66, 0.15, 0.15, BR); box(mb, (0, y - 0.02, 0.64), (0.13, 0.03, 0.03), 'stone', col=IRON)
    for sx in (-1, 1):
        for z in (0.12, 0.42, 0.72): plate(mb, sx * (W / 2 - 0.045), -D / 2 - 0.004, z, 0.09, 0.07, IRON)
        plate(mb, sx * 0.2, y - 0.001, 0.62, 0.05, 0.05, BR); tube(mb, [V(sx * 0.2 + math.cos(a) * 0.04, y - 0.012, 0.6 + math.sin(a) * 0.04) for a in (math.pi * k / 6 + math.pi for k in range(7))], 0.007, 'stone', seg=5, col=BR)
        for a in range(5): box(mb, (sx * (-0.36 + a * 0.18) if 0 else -0.36 + a * 0.18, -D / 2 - 0.003, 0.2), (0.02, 0.008, 0.02), 'stone', col=BR)
def jang(mb):
    """a wardrobe of three storeys (삼층장): dark frames round pale burl panels, brass butterflies at the hinges"""
    W, D, H = 1.02, 0.46, 1.62; fr = (0.4, 0.26, 0.2); pn = (1.25, 0.95, 0.68)
    slab(mb, -W / 2 - 0.05, W / 2 + 0.05, -D / 2 - 0.03, D / 2, H - 0.045, H, 'timber', col=fr)
    box(mb, (0, 0.01, 0.12 + (H - 0.165) / 2), (W - 0.03, D - 0.04, H - 0.165), 'timber', col=(0.5, 0.33, 0.25), along='z')
    y = -D / 2
    for sx in (-1, 1):
        for sy in (-1, 1): box(mb, (sx * (W / 2 - 0.025), sy * (D / 2 - 0.025), (H - 0.04) / 2), (0.05, 0.05, H - 0.04), 'timber', col=fr, along='z')
    lv = [0.12, 0.6, 1.08, H - 0.045]
    for z in lv: slab(mb, -W / 2, W / 2, y - 0.004, y + 0.05, z - 0.022, z + 0.022, 'timber', col=fr)
    for a, b in zip(lv, lv[1:]):
        z0, z1 = a + 0.022, b - 0.022
        for z in (z0 + 0.14,): slab(mb, -W / 2 + 0.05, W / 2 - 0.05, y + 0.002, y + 0.04, z - 0.012, z + 0.012, 'timber', col=fr)
        for i in range(4): x0 = -W / 2 + 0.05 + (W - 0.1) * i / 4; x1 = x0 + (W - 0.1) / 4; slab(mb, x0 + 0.012, x1 - 0.012, y + 0.012, y + 0.03, z0 + 0.012, z0 + 0.122, 'timber', col=tone(0.9, 1.05) if 0 else tuple(k * rng.uniform(0.9, 1.08) for k in pn)); slab(mb, x1 - 0.012, x1 + 0.012, y + 0.002, y + 0.03, z0, z1, 'timber', col=fr) if i < 3 else None
        for sx in (-1, 1):
            slab(mb, *sorted((sx * 0.012, sx * (W / 4 - 0.035))), y + 0.008, y + 0.03, z0 + 0.165, z1 - 0.012, 'timber', col=tuple(k * rng.uniform(0.95, 1.1) for k in pn)); slab(mb, *sorted((sx * (W / 4 - 0.0), sx * (W / 2 - 0.062))), y + 0.012, y + 0.03, z0 + 0.165, z1 - 0.012, 'timber', col=tuple(k * rng.uniform(0.95, 1.1) for k in pn))
            for zz in (z0 + 0.2, z1 - 0.06): plate(mb, sx * (W / 4 - 0.03), y - 0.004, zz, 0.075, 0.05)
            plate(mb, sx * 0.04, y + 0.002, (z0 + z1) / 2 + 0.07, 0.05, 0.12)
        lathe(mb, V(0, y - 0.012, (z0 + z1) / 2 + 0.03), [(0.0, -0.02), (0.018, 0.0), (0.0, 0.02)], 'stone', 6, IRON)
def bolster(mb, a, b, r, c, end='gold'):
    a, b = Vector(a), Vector(b); tube(mb, [a, a.lerp(b, 0.5), b], [r, r * 1.04, r], 'silk', seg=12, col=(1, 1, 1))
    f0 = len(mb.f) - 24
    for i in range(24): mb.uv[f0 + i] = [(SK[c] + ((k % 2) - 0.5) * 0.09, (i % 12 + k // 2) * 0.13) for k in range(4)]
    d = (b - a).normalized(); u, w = frame(d)
    for p, s in ((a, -1), (b, 1)):
        ring = [p + (u * math.cos(k / 12 * math.tau) + w * math.sin(k / 12 * math.tau)) * r for k in range(12)]
        mb.add(ring, [(SK[end], 0.3)] * 12, 'silk', (1, 1, 1), out=d * s)
def boryo(mb):
    """the master's seat (보료): a long mattress, a back cushion (안석), bolsters at its side (사방침, 장침)"""
    pad(mb, 0, -0.03, 0, 1.75, 0.82, 0.13, 'silk', (1, 1, 1), silk('red'), r=0.06, puff=0.06)
    pad(mb, 0, -0.03, 0.02, 1.77, 0.84, 0.03, 'silk', (1, 1, 1), silk('gold'), r=0.06)
    pad(mb, 0, -0.02, 0.12, 1.2, 0.5, 0.018, 'silk', (0.95, 0.95, 0.95), silk('plum'), r=0.04)
    rows = []                                                            # the back cushion, leaning, its shoulders cut round
    for q, k in ((0, 0.9), (0.03, 1.0), (0.09, 1.0), (0.12, 0.9)):
        prof = [(-0.3, 0.0), (0.3, 0.0), (0.31, 0.2), (0.25, 0.33), (0.12, 0.36), (0, 0.39), (-0.12, 0.36), (-0.25, 0.33), (-0.31, 0.2)]
        rows.append([V(x * k, 0.29 + q + z * 0.12, 0.14 + z * k) for x, z in prof])
    loft(mb, rows, 'silk', (1, 1, 1), close=True, uvs=silk('blue')); mb.add(rows[0], [(SK['blue'] + p.x * 0.12, p.z) for p in rows[0]], 'silk', (1, 1, 1), out=(0, -1, 0)); mb.add(rows[-1], [(SK['blue'] + p.x * 0.12, p.z) for p in rows[-1]], 'silk', (0.9, 0.9, 0.9), out=(0, 1, 0))
    bolster(mb, (0.62, -0.28, 0.245), (0.62, 0.2, 0.245), 0.1, 'blue'); bolster(mb, (-0.62, -0.22, 0.225), (-0.62, 0.1, 0.225), 0.085, 'jade')
def yo(mb):
    """bedding laid out on the warm floor: the mattress (요), the quilt turned back (이불), a pillow with worked ends (베개)"""
    pad(mb, 0, 0, 0, 2.0, 1.02, 0.11, 'silk', (1, 1, 1), silk('cream'), r=0.07, puff=0.03)
    n = 9; m = 6; w = 0.56
    top = lambda s, t: V(1.015 - s * 1.4, (-w - 0.02, -w, -0.42, 0.0, 0.42, w, w + 0.02)[round(t * 6)], (0.01, 0.1, 0.155, 0.165, 0.155, 0.1, 0.01)[round(t * 6)] + (0.012 * math.sin(s * 14 + t * 5) + 0.006 * math.sin(t * 17 + s * 3) if 0 < t < 1 else 0))
    P_ = [[top(i / n, j / m) for j in range(m + 1)] for i in range(n + 1)]
    loft(mb, P_, 'silk', (1, 1, 1), toward=(0, 0, 1), uvs=lambda i, j: (SK['red'] + ((j % 2) - 0.5) * 0.09, i * 0.2))
    fold = [[p + V(dx, 0, dz) for p in P_[-1]] for dx, dz in ((0.0, 0.0), (-0.03, 0.03), (0.02, 0.05), (0.3, 0.045), (0.3, 0.02))]   # its edge turned back, green
    loft(mb, fold, 'silk', (1, 1, 1), toward=(0, 0, 1), uvs=lambda i, j: (SK['green'] + ((j % 2) - 0.5) * 0.09, i * 0.16))
    loft(mb, [[p + V(0.0, 0, 0) for p in P_[0]], [V(p.x + 0.02, p.y, 0.03) for p in P_[0]]], 'silk', (0.85, 0.85, 0.85), toward=(1, 0, 0), uvs=silk('red'))
    bolster(mb, (-0.78, -0.26, 0.185), (-0.78, 0.26, 0.185), 0.075, 'cream', 'red')
def bangseok(mb):
    """a floor cushion, piped round, a stitched square on it"""
    pad(mb, 0, 0, 0, 0.56, 0.56, 0.085, 'silk', (1, 1, 1), silk('jade'), r=0.09, puff=0.12)
    tube(mb, [V(math.copysign(abs(math.cos(a)) ** 0.42, math.cos(a)) * 0.284, math.copysign(abs(math.sin(a)) ** 0.42, math.sin(a)) * 0.284, 0.04) for a in (math.tau * k / 20 for k in range(21))], 0.014, 'silk', seg=5, col=(1, 1, 1))
    for i in range(len(mb.f) - 100, len(mb.f)): mb.uv[i] = [(SK['red'], 0.1)] * 4
def deungjan(mb):
    """a floor lamp of paper in a wooden frame (좌등)"""
    S, H = 0.3, 0.74; c = (0.5, 0.34, 0.27)
    for sx in (-1, 1):
        for sy in (-1, 1): box(mb, (sx * (S / 2 - 0.012), sy * (S / 2 - 0.012), H / 2), (0.024, 0.024, H), 'timber', col=c, along='z')
    for z in (0.1, 0.6, H - 0.012):
        for s in (-1, 1): box(mb, (0, s * (S / 2 - 0.012), z), (S, 0.022, 0.022), 'timber', col=c); box(mb, (s * (S / 2 - 0.012), 0, z), (0.022, S, 0.022), 'timber', col=c)
    q = S / 2 - 0.022
    for a in range(4):
        R_ = Matrix.Rotation(a * math.pi / 2, 3, 'Z'); mb.add([R_ @ V(-q, -q, 0.11), R_ @ V(q, -q, 0.11), R_ @ V(q, -q, H - 0.02), R_ @ V(-q, -q, H - 0.02)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'lamp', out=R_ @ V(0, -1, 0))
        for k in (-0.045, 0.045): p = R_ @ V(k, -q - 0.004, 0.35); box(mb, p, (0.009, 0.009, 0.5), 'timber', col=c, along='z')
        for z in (0.25, 0.45): p = R_ @ V(0, -q - 0.004, z); box(mb, p, (S - 0.04, 0.009, 0.009) if a % 2 == 0 else (0.009, S - 0.04, 0.009), 'timber', col=c)
    slab(mb, -S / 2, S / 2, -S / 2, S / 2, H - 0.02, H, 'timber', col=c); slab(mb, -q, q, -q, q, 0.09, 0.11, 'timber', col=c)
    for sx in (-1, 1): tube(mb, [V(sx * 0.05, 0, H), V(sx * 0.045, 0, H + 0.05), V(0, 0, H + 0.065)], 0.007, 'stone', seg=5, col=BR)
def moonjar(mb):
    """a white moon jar (달항아리): two bowls joined at the belly, never quite round"""
    prof = [(0.0, 0.0), (0.075, 0.0), (0.085, 0.02), (0.15, 0.09), (0.19, 0.175), (0.198, 0.21), (0.19, 0.25), (0.15, 0.33), (0.098, 0.385), (0.1, 0.405), (0.092, 0.405), (0.088, 0.38), (0.0, 0.36)]
    lathe(mb, (0, 0, 0), prof, 'white', 24, (1.02, 1.03, 1.05), uvs=lambda i, j: (j / 24 * 0.8, i * 0.06)); 
    for i, v in enumerate(mb.v): x, y, z = v; mb.v[i] = (x * (1 + 0.02 * math.sin(z * 9)), y * (1 - 0.015 * math.sin(z * 7 + 1)), z)
piece('soban', soban); piece('byeongpung', byeongpung); piece('bandaji', bandaji, skip=('paint_vc',)); piece('jang', jang, skip=('paint_vc',)); piece('boryo', boryo); piece('yo', yo); piece('bangseok', bangseok); piece('deungjan', deungjan); piece('moonJar', moonjar)

PI = math.pi
SET = ['room-hanok', ('byeongpung', 1.25, 2.55, 0, FL), ('boryo', 1.25, 1.85, 0, FL), ('soban', 1.25, 0.9, 0, FL), ('bandaji', -2.5, 1.9, PI / 2, FL), ('moonJar', -2.5, 1.9, 0, FL + 0.8), ('jang', 5.0, 1.9, -PI / 2, FL), ('deungjan', 2.75, 2.4, 0, FL), ('bangseok', 0.4, 0.5, 0.4, FL), ('bangseok', 2.1, 0.5, -0.4, FL), ('yo', 3.9, -0.4, 0, FL)]
look('in', (4.6, -2.7, 2.35), (0.4, 1.3, 1.35), SET, 20, power=90)
look('door', (-2.2, 2.6, 2.2), (2.6, -2.2, 1.3), SET, 20, power=90)
look('set1', (0.4, -3.6, 1.9), (0.2, 0, 0.45), [('soban', -1.3, 0, 0, 0), ('bandaji', 0, 0.3, 0.2, 0), ('jang', 1.35, 0.5, -0.25, 0), ('moonJar', -1.9, 0.3, 0, 0), ('deungjan', -0.75, 0.1, 0.4, 0)], 30, lamp=(-1, -3, 3))
look('set2', (0.3, -4.2, 2.5), (0.2, 0, 0.4), [('byeongpung', 0, 1.3, 0, 0), ('boryo', -0.9, 0.3, 0, 0), ('yo', 1.2, -0.2, 0.3, 0), ('bangseok', -0.6, -0.9, 0.3, 0)], 30, lamp=(-1, -3, 3))
