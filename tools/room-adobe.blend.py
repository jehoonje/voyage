# Inside the desert house (src/cabin.js): thick hand-smoothed earth walls with a band of limewash below, deep window
# reveals closed with pierced wooden screens, little arched niches, a floor of fired tiles, and a flat ceiling of reeds
# laid over whole trunks. And its furniture.
#   python3 tools/room-adobe.blend.py [--only room-adobe,divan] [--preview DIR]
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from room_kit import *
g = borrow('house-adobe')
for k in ('wood', 'PAINT', 'nz', 'grid', 'boards'): globals()[k] = g[k]
CEIL = FL + 3.15                                  # the reeds' underside (cabin.js: FLAT)
def tex_tile():
    """square fired tiles, each its own red, pale joints (four by four to the image: 1.6 m)"""
    N = 512; yy, xx = np.mgrid[0:N, 0:N]; c = 128; rs = np.random.RandomState(12)
    t = rs.uniform(0.82, 1.12, (4, 4)); w = rs.uniform(-0.04, 0.05, (4, 4)); i, j = yy // c, xx // c
    col = srgb('b9704a') * (t[i, j] * (0.9 + 0.2 * fbm(N, N, 12, 12, 4, 13)))[..., None]; col[..., 0] *= 1 + w[i, j]; col[..., 2] *= 1 - w[i, j]
    e = np.minimum(np.minimum(xx % c, c - xx % c), np.minimum(yy % c, c - yy % c)); col *= np.clip(0.82 + e / 40, 0, 1)[..., None]; col[e < 4] = srgb('cdb394') * 0.9
    return to_image('tile', col)
def tex_reed():
    """split reeds side by side, tied every so often (they run along v)"""
    H, W = 256, 256; xx = np.arange(W); r = np.random.RandomState(5); col = np.zeros((H, W, 3))
    for i in range(16): m = (xx // 16) == i; s = (xx[m] % 16) / 16 - 0.5; col[:, m] = srgb('b7945c') * (r.uniform(0.75, 1.15) * (1 - 2.2 * s ** 2))[None, :, None]
    col *= (0.9 + 0.2 * fbm(H, W, 3, 48, 3, 6))[..., None]
    for y in (40, 168): col[y:y + 5] = srgb('6d5636')
    return to_image('reed', col)
def tex_lime():
    N = 256; return to_image('lime', srgb('ece2cf') * (0.9 + 0.14 * fbm(N, N, 4, 4, 4, 31)[..., None]) * (1 + (fbm(N, N, 30, 30, 2, 32)[..., None] - 0.5) * 0.08))
def tex_wovens():
    """cloths, side by side: red with diamonds, indigo stripes, ochre, cream"""
    H, W = 256, 256; yy, xx = np.mgrid[0:H, 0:W]; col = np.zeros((H, W, 3)); u = xx % 64
    for i, c in enumerate(('a2392a', '2f3f6b', 'c9862f', 'eadcc0')): col[:, i * 64:(i + 1) * 64] = srgb(c)
    d = np.abs(u - 32) + np.abs(yy % 64 - 32); a = xx < 64; col[a & (d < 26)] = srgb('ead9b4'); col[a & (d < 20)] = srgb('2f3f6b'); col[a & (d < 12)] = srgb('c9862f')
    b = (xx >= 64) & (xx < 128); col[b & (yy % 32 < 6)] = srgb('ead9b4'); col[b & (yy % 32 > 14) & (yy % 32 < 17)] = srgb('c9862f')
    c_ = (xx >= 128) & (xx < 192); col[c_ & (yy % 64 < 5)] = srgb('8c2f22')
    return to_image('wovens', col * (0.92 + 0.08 * ((xx + yy) % 2) + 0.06 * vnoise(H, W, 64, 64, 4))[..., None])
def tex_kilim():
    """a flat-woven carpet, whole: border, three great medallions, end stripes"""
    H, W = 384, 576; yy, xx = np.mgrid[0:H, 0:W]; col = np.ones((H, W, 3)) * srgb('9c3526')
    q = 6; X, Y = (xx // q) * q, (yy // q) * q
    for k in range(3):
        cx = W * (k + 0.5) / 3; d = np.abs(X - cx) / 84 + np.abs(Y - H / 2) / 132
        for r, c in ((1.0, 'ead9b4'), (0.88, '2f3f6b'), (0.66, 'c9862f'), (0.5, '9c3526'), (0.34, 'ead9b4'), (0.2, '3f6b5c')): col[d < r] = srgb(c)
    sm = np.abs((X % 48) - 24) + np.abs((Y % 48) - 24); f = (Y < 78) | (Y > H - 84); col[f & (sm < 16)] = srgb('c9862f'); col[f & (sm < 8)] = srgb('2f3f6b')
    e = np.minimum(np.minimum(X, W - q - X), np.minimum(Y, H - q - Y)); b = e < 42; z = ((X + Y) // 18) % 2 == 0
    col[b] = srgb('2f3f6b'); col[b & z & (e > 8) & (e < 34)] = srgb('ead9b4'); col[(e >= 36) & (e < 42)] = srgb('c9862f'); col[e < 6] = srgb('5c1f1b')
    return to_image('kilim', col * (0.9 + 0.1 * (yy % 4 < 2) + 0.08 * vnoise(H, W, 96, 48, 4))[..., None])
def tex_brass():
    N = 128; yy, xx = np.mgrid[0:N, 0:N]; c = 32; dx, dy = np.abs(xx % c - c / 2), np.abs(yy % c - c / 2); st = (np.maximum(dx, dy) < 7) | (dx + dy < 10)
    day = np.where(st[..., None], srgb('ffe2a0'), srgb('a67c39')); glow = np.where(st[..., None], np.array([1.0, 0.74, 0.38]), np.array([0.12, 0.06, 0.015]))
    return to_image('pierced', day), to_image('piercedglow', glow)
material('tile', 'tile_vc', tex_tile()); material('reed', 'reed_vc', tex_reed()); material('lime', 'lime_vc', tex_lime()); material('cloth', 'wovens_vc', tex_wovens()); material('kilim', 'kilim_vc', tex_kilim())
paper('lamp', *tex_brass())
CL = {'red': 0.125, 'blue': 0.375, 'ochre': 0.625, 'cream': 0.875}
def cloth(c, k=1.0): return lambda i, j: (CL[c] + ((j % 2) - 0.5) * 0.2, i * 0.25 * k)

NICHE = {'back': [(0.0, 0.5, 1.0, 1.62), (2.5, 0.5, 1.0, 1.62)], 'left': [(-1.9, 0.5, 1.0, 1.62), (1.9, 0.5, 1.0, 1.62)], 'right': [(-1.9, 0.5, 1.0, 1.62), (1.9, 0.5, 1.0, 1.62)], 'front': []}
def shell():
    objs = []; mb = MB(); us = [X0 - 0.1 + (X1 - X0 + 0.2) * i / 14 for i in range(15)]; vs = [Y0 - 0.35 + (Y1 - Y0 + 0.45) * i / 11 for i in range(12)]
    loft(mb, [[V(u, v, FL) for u in us] for v in vs], 'tile', (1, 1, 1), smooth=False, toward=(0, 0, 1), uvs=lambda i, j: (us[j] / 1.6, vs[i] / 1.6)); objs.append(mb.object('floor'))
    for w in ('back', 'front', 'left', 'right'):
        mb = MB(); u0, u1 = SPAN[w]; H = [(a, b, FL + lo, FL + hi, 'win' if lo else 'door') for a, b, lo, hi in holes(w)] + [(m - d / 2, m + d / 2, FL + z0, FL + z1, 'niche') for m, d, z0, z1 in NICHE[w]]
        arch = lambda h, u: h[3] - (0.62 if h[4] == 'niche' else 0.0) * (h[1] - h[0]) / 2 * (1 - math.sqrt(max(0.0, 1 - (2 * (u - h[0]) / (h[1] - h[0]) - 1) ** 2)))
        def P(u, z):                                                      # the wall's face: a little uneven, its corners rounded
            e = min(u - u0, u1 - u); o = -0.09 * max(0.0, 1 - e / 0.28) ** 2; p = at(w, u, 0, z)
            near = min([max(abs(u - (h[0] + h[1]) / 2) - (h[1] - h[0]) / 2, abs(z - (h[2] + h[3]) / 2) - (h[3] - h[2]) / 2, 0) for h in H] + [9]); k = min(1, near / 0.25, max(0, e) / 0.25)
            return at(w, u, o + (nz(p) * 0.8 + 0.012) * k, z)
        U = grid(u0, u1, 0.42, [u0 + 0.05, u0 + 0.13, u0 + 0.28, u1 - 0.28, u1 - 0.13, u1 - 0.05] + [c for h in H for c in h[:2]] + [c for h in H if h[4] == 'niche' for c in np.linspace(h[0], h[1], 7)[1:-1]])
        Z = grid(FL, CEIL + 0.06, 0.45, [FL + 0.5, FL + 0.53] + [c for h in H for c in h[2:4]])
        ids = {}
        def vid(i, j):
            if (i, j) not in ids: ids[(i, j)] = mb.verts([P(U[i], Z[j])])[0]
            return ids[(i, j)]
        flip = w in ('front', 'right'); f0 = len(mb.f)
        for i in range(len(U) - 1):
            for j in range(len(Z) - 1):
                um, zm = (U[i] + U[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2
                if any(h[0] < um < h[1] and h[2] < zm < h[3] for h in H): continue
                q = [vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)]; uv = [(U[i] / 1.7, Z[j] / 1.7), (U[i + 1] / 1.7, Z[j] / 1.7), (U[i + 1] / 1.7, Z[j + 1] / 1.7), (U[i] / 1.7, Z[j + 1] / 1.7)]
                a, b, c = (Vector(mb.v[q[k]]) for k in (0, 1, 2))
                if (b - a).cross(c - a).dot(IN[w]) < 0: q = q[::-1]; uv = uv[::-1]
                m = 'lime' if zm < FL + 0.5 else 'paint' if zm < FL + 0.53 else 'mud'; mb.add(None, uv, m, (0.95, 0.95, 0.95) if m == 'lime' else PAINT('2f5f78') if m == 'paint' else (1.0, 0.99, 0.97), True, share=q)
        mb.keep.update(range(f0, len(mb.f)))
        for h in H:                                                       # the reveals: splayed, going deep
            a, b, z0, z1, kind = h; dp = 0.2 if kind == 'niche' else 0.3; sp = 0.0 if kind != 'win' else 0.06; mid = at(w, (a + b) / 2, dp / 2, (z0 + z1) / 2)
            n = 6 if kind == 'niche' else 1; top = [a + (b - a) * i / n for i in range(n + 1)]
            ring = [(a, z0), (b, z0)] + [(u, arch(h, u)) for u in top[::-1]]; cm = V((a + b) / 2, 0, (z0 + z1) / 2)
            inn = [((a + b) / 2 + (u - (a + b) / 2) * (1 - 2 * sp / (b - a)), (z0 + z1) / 2 + (z - (z0 + z1) / 2) * (1 - 2 * sp / (z1 - z0))) for u, z in ring]
            if kind == 'niche':                                            # (the flat-topped hole filled in round its arch)
                for s, t in zip(top, top[1:]):
                    P_ = [at(w, s, 0, arch(h, s)), at(w, t, 0, arch(h, t)), at(w, t, 0, z1), at(w, s, 0, z1)]; mb.add(P_, [(s / 1.7, arch(h, s) / 1.7), (t / 1.7, arch(h, t) / 1.7), (t / 1.7, z1 / 1.7), (s / 1.7, z1 / 1.7)], 'mud', (1, 0.99, 0.97), True, out=IN[w])
            for k in range(len(ring)):
                r = (k + 1) % len(ring)
                if kind == 'door' and k == 0: continue
                p = [at(w, ring[k][0], 0, ring[k][1]), at(w, ring[r][0], 0, ring[r][1]), at(w, inn[r][0], dp, inn[r][1]), at(w, inn[k][0], dp, inn[k][1])]; f = (p[0] + p[1] + p[2] + p[3]) / 4
                L = (p[1] - p[0]).length; mb.add(p, [(0, 0), (L / 1.7, 0), (L / 1.7, dp / 1.7), (0, dp / 1.7)], 'lime' if kind != 'niche' else 'mud', (0.96, 0.95, 0.93), out=mid - f)
            ia, ib, iz0, iz1 = inn[0][0], inn[1][0], inn[0][1], max(z for _, z in inn)
            if kind == 'niche': mb.add([at(w, u, dp, z) for u, z in inn], [(u / 1.7, z / 1.7) for u, z in inn], 'mud', (0.95, 0.94, 0.92), out=IN[w])
            elif kind == 'win':
                P_ = [at(w, ia, dp - 0.02, iz0), at(w, ib, dp - 0.02, iz0), at(w, ib, dp - 0.02, iz1), at(w, ia, dp - 0.02, iz1)]; mb.add(P_, [(0, 0), (1.0, 0), (1.0, 0.9), (0, 0.9)], 'glass', out=IN[w])
                for u in (ia, (ia + ib) / 2, ib): bx(mb, w, u - 0.03, u + 0.03, iz0, iz1, dp - 0.06, dp + 0.02, 'timber', wood(0.75, 0.88), along='z')
                for z in (iz0, iz1): bx(mb, w, ia, ib, z - 0.03, z + 0.03, dp - 0.06, dp + 0.02, 'timber', wood(0.75, 0.88), along='u')
                bx(mb, w, a - 0.14, b + 0.14, z1 + 0.0, z1 + 0.1, -0.03, 0.12, 'timber', wood(0.8, 0.95), along='u')
            else:
                P_ = [at(w, a, dp - 0.02, FL), at(w, b, dp - 0.02, FL), at(w, b, dp - 0.02, iz1), at(w, a, dp - 0.02, iz1)]
                for s in (0, 1): u_, v_ = (a, (a + b) / 2 - 0.004) if s == 0 else ((a + b) / 2 + 0.004, b); mb.add([at(w, u_, dp - 0.03, FL + 0.01), at(w, v_, dp - 0.03, FL + 0.01), at(w, v_, dp - 0.03, iz1), at(w, u_, dp - 0.03, iz1)], [(0, 0), (1, 0), (1, 1), (0, 1)], 'door', (1, 1, 1), out=IN[w])
                mb.add(P_, [(0, 0)] * 4, 'timber', (0.2, 0.17, 0.15), out=IN[w])
                for z in (FL + 0.3, FL + 1.7): bx(mb, w, a + 0.02, b - 0.02, z - 0.05, z + 0.05, dp - 0.06, dp - 0.03, 'timber', wood(0.7, 0.85), along='u')
                for s in (-1, 1): tube(mb, [at(w, (a + b) / 2 + s * 0.07 + math.cos(t) * 0.045, dp - 0.06, FL + 1.02 + math.sin(t) * 0.045) for t in (math.tau * k / 8 for k in range(9))], 0.009, 'paint', seg=5, col=PAINT('2a2622'))
                bx(mb, w, a - 0.2, b + 0.2, z1 + 0.0, z1 + 0.14, -0.03, 0.2, 'timber', wood(0.8, 0.95), along='u')
        objs.append(mb.object('wall_' + w))
    mb = MB(); us = [X0 - 0.15 + (X1 - X0 + 0.3) * i / 24 for i in range(25)]; vs = [Y0 - 0.15 + (Y1 - Y0 + 0.3) * i / 10 for i in range(11)]
    loft(mb, [[V(u, v, CEIL) for u in us] for v in vs], 'reed', (0.95, 0.93, 0.9), smooth=False, toward=(0, 0, -1), uvs=lambda i, j: (vs[i] / 0.55, us[j] / 0.8))
    for i in range(11):                                                   # whole trunks across, each a little crooked
        x = X0 + 0.42 + (X1 - X0 - 0.84) * i / 10 + rng.uniform(-0.03, 0.03); r = rng.uniform(0.078, 0.095)
        tube(mb, [V(x + rng.uniform(-0.02, 0.02), y, CEIL - r * 0.9 + rng.uniform(-0.006, 0.006)) for y in (Y0 - 0.1, -1.6, 0, 1.6, Y1 + 0.1)], [r * 1.05, r, r, r * 0.97, r * 0.92], 'timber', seg=9, col=wood(0.75, 0.95))
    objs.append(mb.object('roof'))
    return objs
if not ONLY or 'room-adobe' in ONLY: room('room-adobe', shell())

# ================================================================ the furniture
BR = PAINT('b98a3e', 1.15)
def pad(mb, x, y, z, w, d, h, c, r=0.05, n=4, puff=0.1, k=1.0, turn=None):
    pts = []; T = turn or Matrix.Identity(3); o = V(x, y, z)
    for sx, sy, a0 in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for q in range(n): a = (a0 + q / (n - 1)) * math.pi / 2; pts.append((sx * (w / 2 - r) + math.cos(a) * r, sy * (d / 2 - r) + math.sin(a) * r))
    rows = [[o + T @ V(px * f, py * f, q * h) for px, py in pts] for q, f in ((0, 0.96), (0.2, 1.0), (0.75, 1.0), (0.97, 0.95), (1 + puff * 0.6, 0.7), (1 + puff, 0.3))]
    loft(mb, rows, 'cloth', (1, 1, 1), close=True, uvs=cloth(c, k)); mb.add(rows[-1], [(CL[c], 0.5)] * len(pts), 'cloth', (1, 1, 1), True, out=T @ V(0, 0, 1))
def divan(mb):
    """a low carved bench to lounge on, a long mattress, cushions all along its back"""
    W, D = 2.0, 0.82
    box(mb, (0, 0, 0.12), (W, D, 0.12), 'timber', col=wood(0.75, 0.85)); 
    for sx in (-1, 0, 1):
        for sy in (-1, 1): lathe(mb, (sx * (W / 2 - 0.1), sy * (D / 2 - 0.1), 0), [(0.03, 0), (0.05, 0.03), (0.035, 0.06)], 'timber', 8, wood(0.7, 0.8))
    for i in range(12): x = -W / 2 + W * (i + 0.5) / 12; hexa(mb, [V(x - 0.05, -D / 2 - 0.012, 0.12), V(x, -D / 2 - 0.012, 0.07), V(x + 0.05, -D / 2 - 0.012, 0.12), V(x, -D / 2 - 0.012, 0.17), V(x - 0.05, -D / 2 + 0.01, 0.12), V(x, -D / 2 + 0.01, 0.07), V(x + 0.05, -D / 2 + 0.01, 0.12), V(x, -D / 2 + 0.01, 0.17)], 'timber', (1.1, 0.95, 0.8))
    pad(mb, 0, 0, 0.18, W - 0.02, D - 0.02, 0.17, 'red', r=0.07, puff=0.05, k=1.3)
    for i, c in enumerate(('blue', 'ochre', 'cream', 'blue')):               # leaning on the wall behind
        x = -0.75 + i * 0.5; pad(mb, x, 0.16, 0.36, 0.48, 0.38, 0.12, c, r=0.1, puff=0.35, turn=Matrix.Rotation(1.15, 3, 'X') @ Matrix.Rotation(rng.uniform(-0.06, 0.06), 3, 'Z'))
    for s in (-1, 1):
        rows = [[V(s * (W / 2 - 0.14) + math.cos(a) * 0.1 * f, y, 0.45 + math.sin(a) * 0.1 * f) for a in (math.tau * k / 12 for k in range(12))] for y, f in ((-0.36, 0.55), (-0.33, 1.0), (0.0, 1.03), (0.1, 1.0), (0.13, 0.55))]
        loft(mb, rows, 'cloth', (1, 1, 1), close=True, uvs=cloth('ochre')); mb.add(rows[0], [(CL['red'], 0.12)] * 12, 'cloth', (1, 1, 1), out=(0, -1, 0)); mb.add(rows[-1], [(CL['red'], 0.12)] * 12, 'cloth', (1, 1, 1), out=(0, 1, 0))
def tray(mb):
    """a round brass tray on folding carved legs, a tea pot and glasses on it"""
    R = 0.39; H = 0.42
    lathe(mb, (0, 0, 0), [(0.0, H - 0.02), (R - 0.03, H - 0.02), (R, H + 0.012), (R - 0.006, H + 0.016), (R - 0.035, H - 0.008), (0.24, H - 0.008), (0.235, H - 0.003), (0.0, H - 0.003)], 'paint', 28, BR)
    for i in range(16): a = math.tau * i / 16; box(mb, (math.cos(a) * 0.3, math.sin(a) * 0.3, H - 0.006), (0.05, 0.02, 0.006), 'paint', rot=Matrix.Rotation(a, 3, 'Z'), col=PAINT('7d5a26'))
    for i in range(6):                                                    # legs that cross, three pairs
        a = math.tau * i / 6; b = a + math.pi * 0.72; p, q = V(math.cos(a) * 0.3, math.sin(a) * 0.3, 0), V(math.cos(b) * 0.29, math.sin(b) * 0.29, H - 0.025); beam(mb, p, q, 0.026, 0.036, 'timber', wood(0.6, 0.75))
    for i in range(3): a = math.tau * i / 3; lathe(mb, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0), [(0.0, 0.0), (0.028, 0.0), (0.03, 0.03), (0.0, 0.04)], 'timber', 7, wood(0.6, 0.7))
def star(mb):
    """a pierced brass lantern, eight-sided, light through its stars"""
    lathe(mb, (0, 0, 0), [(0.0, 0.0), (0.08, 0.0), (0.095, 0.02), (0.075, 0.045)], 'paint', 8, BR)
    lathe(mb, (0, 0, 0), [(0.075, 0.045), (0.135, 0.12), (0.14, 0.27), (0.08, 0.36)], 'lamp', 8, uvs=lambda i, j: (j * 0.5, (0, 0.4, 1.1, 1.5)[i]))
    lathe(mb, (0, 0, 0), [(0.083, 0.355), (0.09, 0.375), (0.05, 0.42), (0.022, 0.46), (0.03, 0.48), (0.012, 0.5), (0.0, 0.505)], 'paint', 8, BR)
    for i in range(8): a = math.tau * i / 8; tube(mb, [V(math.cos(a) * r, math.sin(a) * r, z) for r, z in ((0.077, 0.045), (0.137, 0.12), (0.142, 0.27), (0.082, 0.36))], 0.006, 'paint', seg=4, col=BR)
    tube(mb, [V(math.cos(a) * 0.05, 0, 0.52 + math.sin(a) * 0.05) for a in (math.tau * k / 12 for k in range(13))], 0.006, 'paint', seg=5, col=BR)
def kilim(mb):
    W, D = 2.4, 1.6; n = 8; loft(mb, [[V(-W / 2 + W * j / n, -D / 2 + D * i / n, 0.012) for j in range(n + 1)] for i in range(n + 1)], 'kilim', (1, 1, 1), smooth=False, toward=(0, 0, 1), uvs=lambda i, j: (j / n, i / n))
    for s in (-1, 1): 
        for k in range(48): y = -D / 2 + D * (k + 0.5) / 48; mb.add([V(s * W / 2, y - 0.006, 0.01), V(s * (W / 2 + 0.06), y - 0.01, 0.004), V(s * (W / 2 + 0.06), y + 0.004, 0.004), V(s * W / 2, y + 0.006, 0.01)], [(0.03, 0.1)] * 4, 'lime', (1, 1, 1), out=(0, 0, 1))
piece('divan', divan); piece('brassTable', tray, skip=('paint_vc',)); piece('starLantern', star); piece('kilim', kilim)

PI = math.pi
SET = ['room-adobe', ('kilim', 1.25, 0.9, 0, FL), ('divan', 1.25, 2.68, 0, FL), ('brassTable', 1.25, 1.2, 0, FL), ('starLantern', 1.25, 1.2, 0, FL + 0.42), ('divan', 4.8, 0.0, -PI / 2, FL), ('starLantern', -0.05, 2.7, 0, FL)]
look('in', (4.6, -2.7, 2.35), (0.4, 1.3, 1.35), SET, 20, power=90)
look('door', (-2.2, 2.6, 2.2), (2.6, -2.2, 1.3), SET, 20, power=90)
look('set1', (0.4, -4.0, 2.2), (0.2, 0, 0.4), [('divan', -0.5, 0.6, 0, 0), ('brassTable', 1.1, 0.0, 0, 0), ('starLantern', 1.75, 0, 0, 0), ('kilim', -0.5, -0.8, 0, 0)], 30, lamp=(-1, -3, 3))
