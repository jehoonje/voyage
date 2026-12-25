# The desert house you build (src/homes.js, HOUSE_KINDS.adobe): thick walls of earth, small deep windows, a flat roof
# to climb up to and lie under the stars.
#
#   tier 1  흙집            S1 a rubble footing  S2 the lower walls, laid up in lifts  S3 the upper walls
#                          S4 the roof: palm beams with their ends out through the wall, earth on top, a parapet
#                          S5 the arched door, shutters, and the outside stair up to the roof
#   tier 2  옥상 정원       S1 a shaded porch of poles and reeds  S2 stepped corner horns and a band of pattern
#                          S3 a clay oven and its chimney  S4 a reed shade, rugs and cushions on the roof
#                          S5 pierced screens in the windows, lanterns
#   tier 3  사막 저택       S1–S3 a square tower at the back corner, two storeys and a crown
#                          S4 a courtyard wall with an arched gate  S5 water jars, cactus in pots, a rug at the door
#
#   python3 tools/house-adobe.blend.py [--preview DIR]     → public/assets/models/house-adobe.glb (then tools/pack-models.mjs)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_kit import *

# ================================================================ textures
def tex_mud():
    """earth plaster, hand-spread: straw in it, faint lifts, hairline cracks"""
    N = 512
    big = fbm(N, N, 3, 3, 4, 3); mid = fbm(N, N, 14, 10, 3, 5) - 0.5; fine = fbm(N, N, 90, 90, 2, 7) - 0.5
    col = srgb('c08a5c') * (0.86 + 0.26 * big[..., None]) * (1 + mid[..., None] * 0.2 + fine[..., None] * 0.14)
    rs = np.random.RandomState(9)
    yy, xx = np.mgrid[0:N, 0:N]
    for i in range(420):                                              # straw
        x, y, a, l = rs.randint(N), rs.randint(N), rs.uniform(0, 3.14), rs.randint(5, 14)
        k = rs.choice([1.22, 0.78])
        for t in range(l): col[int(y + math.sin(a) * t) % N, int(x + math.cos(a) * t) % N] *= k
    v = vnoise(N, N, 9, 9, 21); w = vnoise(N, N, 22, 22, 22)
    cr = (np.abs(v - 0.5 + (w - 0.5) * 0.25) < 0.004) & (vnoise(N, N, 6, 6, 23) > 0.62)
    col[cr] *= 0.8
    return to_image('mud', col)
def tex_wood():
    H, W = 512, 128
    grain = fbm(H, W, 3, 26, 4, 3) - 0.5; tone_ = fbm(H, W, 2, 2, 2, 5)
    return to_image('drywood', srgb('8f7356') * (0.86 + 0.24 * tone_[..., None]) * (1 + grain[..., None] * 0.6))
def tex_door():
    """old blue-green paint over boards, worn at the edges; a carved star pattern"""
    H, W = 512, 256
    grain = fbm(H, W, 4, 40, 3, 33) - 0.5; worn = fbm(H, W, 8, 8, 4, 34)
    col = np.ones((H, W, 3)) * srgb('2f7f86') * (1 + grain[..., None] * 0.3)
    col[worn > 0.63] = (srgb('8a6a4a') * (1 + grain[..., None] * 0.5))[worn > 0.63]
    yy, xx = np.mgrid[0:H, 0:W]
    col[(xx % 64) < 3] *= 0.45
    for k in range(1, 5):
        y = k * 102
        d = np.minimum(np.abs((xx - 32) % 64 - 32) + np.abs(yy - y), np.maximum(np.abs((xx - 32) % 64 - 32), np.abs(yy - y)) * 1.45)
        m = (d < 15) & (d > 11); col[m] *= 0.55; m = d < 4; col[m] = srgb('b9a060')
    return to_image('door', col)
def tex_rug():
    """a flat-woven rug: red ground, bands of diamonds in cream, indigo and ochre"""
    N = 256; yy, xx = np.mgrid[0:N, 0:N]
    col = np.ones((N, N, 3)) * srgb('9c3526')
    d = np.abs((xx % 64) - 32) + np.abs((yy % 64) - 32)
    col[d < 28] = srgb('e6d6b2'); col[d < 22] = srgb('2f3f6b'); col[d < 14] = srgb('c9862f'); col[d < 6] = srgb('9c3526')
    b = (yy % 128 < 10); col[b] = srgb('2f3f6b'); col[(yy % 128 < 7) & (yy % 128 > 3)] = srgb('e6d6b2')
    e = (xx < 10) | (xx > N - 11); col[e] = srgb('5c1f1b')
    col *= (0.9 + 0.16 * vnoise(N, N, 128, 64, 4)[..., None])
    return to_image('rug', col)
def tex_screen():
    """a pierced wooden screen of eight-pointed stars, lamplight behind it"""
    N = 256; yy, xx = np.mgrid[0:N, 0:N]; c = 64
    dx, dy = np.abs(xx % c - c / 2), np.abs(yy % c - c / 2)
    star = (np.maximum(dx, dy) < 15) | (dx + dy < 21)
    ex, ey = np.abs((xx + c // 2) % c - c / 2), np.abs((yy + c // 2) % c - c / 2)
    star |= (ex + ey < 13)
    day = np.where(star[..., None], srgb('2b2622'), srgb('8a6240') * (0.85 + 0.3 * fbm(N, N, 4, 40, 3, 6))[..., None])
    glow = np.where(star[..., None], np.array([1.0, 0.95, 0.85]), 0.03)
    return to_image('screen', day), to_image('screenglow', glow)
material('mud', 'mud_vc', tex_mud()); material('timber', 'drywood_vc', tex_wood()); material('stone', 'stone_vc', tex_stone())
material('door', 'door_vc', tex_door()); material('rug', 'rug_vc', tex_rug()); material('paint', 'paint_vc')
paper('glass', *tex_screen())
wood = lambda lo=0.82, hi=1.08: tone(lo, hi, rng.uniform(-0.01, 0.03))
PAINT = lambda h, k=1.0: tuple((srgb(h) ** 2.2 * k).tolist())
LAMP = lambda i, j: (0.125, 0.125)               # the heart of a star: all glow

# ================================================================ earth walls: a grid over each face, pushed about a little, leaning in
def nz(p, k=1.0):
    """a soft unevenness, the same wherever two faces meet"""
    return (math.sin(p.x * 1.9 + p.z * 1.1 + 0.4) + math.sin(p.y * 2.3 - p.z * 1.6 + 2.0) + math.sin((p.x + p.y) * 3.7 + p.z * 2.9) * 0.6) * 0.014 * k
def grid(a, b, step, cuts=()):
    pts = [a]
    for c in sorted(set([*cuts, b])):
        if c <= pts[-1] + 1e-4 or c > b + 1e-4: continue
        n = max(1, round((c - pts[-1]) / step)); s = pts[-1]
        pts += [s + (c - s) * (i + 1) / n for i in range(n)]
    return pts
class Block:
    """a battered block of earth: x0..x1, y0..y1 at its foot, leaning in by k for each metre up; its corners rounded by r"""
    def __init__(s, x0, x1, y0, y1, zb=0.0, k=0.045, r=0.22): s.x0, s.x1, s.y0, s.y1, s.zb, s.k, s.r = x0, x1, y0, y1, zb, k, r
    def rect(s, z): d = s.k * max(0, z - s.zb); return s.x0 + d, s.x1 - d, s.y0 + d, s.y1 - d
    def faces(s, mb, z0, z1, holes=(), step=0.55, m='mud', col=None, sides='flbr', deep=0.3):
        """holes: (side, from, to, bottom, top, arched). side f front (−y), r right, b back, l left; along it from the left as seen from outside"""
        for sd in sides:
            L = (s.x1 - s.x0) if sd in 'fb' else (s.y1 - s.y0)
            hs = [h for h in holes if h[0] == sd]
            def P(u, z, inn=0.0):
                X0, X1, Y0, Y1 = s.rect(z); r = s.r
                # along the face from its left corner's end of rounding to its right's: the corner itself is shared half and half
                w = (X1 - X0) if sd in 'fb' else (Y1 - Y0); f = u / L * w
                off = 0.0
                for e in (f, w - f):
                    if e < r: off = r - math.sqrt(max(0.0, r * r - (r - e) ** 2)) 
                off *= 0.72
                p = {'f': V(X0 + f, Y0 + off + inn, z), 'b': V(X1 - f, Y1 - off - inn, z), 'r': V(X1 - off - inn, Y0 + f, z), 'l': V(X0 + off + inn, Y1 - f, z)}[sd]
                if inn == 0: q = nz(p); p += {'f': V(0, -q, 0), 'b': V(0, q, 0), 'r': V(q, 0, 0), 'l': V(-q, 0, 0)}[sd] * min(1, min(f, w - f) / 0.3)
                return p
            us = [0, s.r * 0.18, s.r * 0.55] + grid(s.r, L - s.r, step, [c for h in hs for c in (h[1], h[2])] + [c for h in hs if h[5] for c in np.linspace(h[1], h[2], 9)[1:-1]]) + [L - s.r * 0.55, L - s.r * 0.18, L]
            zs = grid(z0, z1, step, [c for h in hs for c in (h[3], h[4]) if z0 < c < z1])
            out = {'f': V(0, -1, 0), 'b': V(0, 1, 0), 'r': V(1, 0, 0), 'l': V(-1, 0, 0)}[sd]
            c0 = col or (0.98, 0.98, 0.98)
            verts = {}
            f0 = len(mb.f)
            def vid(i, j, zz=None):
                key = (i, j)
                if key not in verts: verts[key] = mb.verts([P(us[i], zs[j])])[0]
                return verts[key]
            uv = lambda u, z: ((u + (0 if sd in 'fb' else 3.3)) / 1.7, z / 1.7)
            for i in range(len(us) - 1):
                for j in range(len(zs) - 1):
                    um, zm = (us[i] + us[i + 1]) / 2, (zs[j] + zs[j + 1]) / 2
                    if any(h[1] < um < h[2] and h[3] < zm < h[4] for h in hs): continue
                    ids = [vid(i, j), vid(i + 1, j), vid(i + 1, j + 1), vid(i, j + 1)]
                    t = 0.97 + 0.05 * math.sin(zm * 4.1 + um)
                    mb.add(None, [uv(us[i], zs[j]), uv(us[i + 1], zs[j]), uv(us[i + 1], zs[j + 1]), uv(us[i], zs[j + 1])], m, tuple(c * t for c in c0), True, share=ids)
            mb.keep.update(range(f0, len(mb.f)))
            for _, a, b, lo, hi, arched in hs:                        # the reveals: how thick the walls are
                lo2, hi2 = max(lo, z0), min(hi, z1)
                if hi2 <= lo2: continue
                rim = [(a, lo2), (b, lo2), (b, hi2), (a, hi2)]
                for (ua, za), (ub, zb) in zip(rim, rim[1:] + rim[:1]):
                    if (za == zb == z1 and z1 < hi) or (za == zb == z0 and z0 > lo): continue
                    n = 8 if (arched and za == zb == hi2) else 1
                    for q in range(n):
                        U0, U1 = ua + (ub - ua) * q / n, ua + (ub - ua) * (q + 1) / n
                        pts = [P(U0, za), P(U1, zb), P(U1, zb, deep), P(U0, za, deep)]
                        mid = P((a + b) / 2, (lo2 + hi2) / 2, deep / 2)
                        o = mid - sum(pts, V()) / 4
                        mb.add(pts, [(0, 0), ((U1 - U0) / 1.7 + (zb - za) / 1.7, 0), ((U1 - U0) / 1.7 + (zb - za) / 1.7, deep / 1.7), (0, deep / 1.7)], m, (0.9, 0.9, 0.9), out=o)
                if arched and hi <= z1 + 1e-6:                       # the arch: its corners filled with earth
                    rad = (b - a) / 2; cz = hi - rad; k = 8
                    for q in range(k):
                        f = lambda t: (a + rad - math.cos(t) * rad, cz + math.sin(t) * rad)
                        t0, t1 = math.pi * q / k, math.pi * (q + 1) / k
                        (u0, zz0), (u1, zz1) = f(t0), f(t1)
                        for inn, oo in ((0.0, out), (deep, -out)):
                            pts = [P(u0, zz0, inn), P(u1, zz1, inn), P(u1, hi, inn), P(u0, hi, inn)]
                            mb.add(pts, [uv(u0, zz0), uv(u1, zz1), uv(u1, hi), uv(u0, hi)], m, c0, out=oo)
                        pts = [P(u0, zz0), P(u1, zz1), P(u1, zz1, deep), P(u0, zz0, deep)]
                        mb.add(pts, [(0, q / 6), (0, (q + 1) / 6), (deep / 1.7, (q + 1) / 6), (deep / 1.7, q / 6)], m, (0.88, 0.88, 0.88), out=P(a + rad, cz, deep / 2) - sum(pts, V()) / 4)
    def lid(s, mb, z, inset=0.0, m='mud', col=(0.95, 0.95, 0.95)):
        X0, X1, Y0, Y1 = s.rect(z); X0 += inset; X1 -= inset; Y0 += inset; Y1 -= inset
        nx, ny = max(1, round((X1 - X0) / 1.1)), max(1, round((Y1 - Y0) / 1.1))
        loft(mb, [[V(X0 + (X1 - X0) * i / nx, Y0 + (Y1 - Y0) * j / ny, z + 0.012 * math.sin(i * 2.1 + j)) for i in range(nx + 1)] for j in range(ny + 1)], m, col, tile=1.7, toward=(0, 0, 1))
def coping(mb, blk, z0, z1, th, sides='flbr', gaps=(), col=(1.0, 1.0, 1.0)):
    """a parapet: a rounded earth lip round a roof's edge. gaps: (side, from, to) left open"""
    X0, X1, Y0, Y1 = blk.rect(z0)
    runs = {'f': (V(X0, Y0), V(X1, Y0)), 'r': (V(X1, Y0), V(X1, Y1)), 'b': (V(X1, Y1), V(X0, Y1)), 'l': (V(X0, Y1), V(X0, Y0))}
    for sd in sides:
        a, b = runs[sd]; L = (b - a).length; d = (b - a) / L; n = V(-d.y, d.x, 0)     # (n points in over the roof)
        cuts = sorted([(g[1], g[2]) for g in gaps if g[0] == sd])
        for u0, u1 in split(0, L, cuts):
            us = [u0] + [q for q in (0.05, 0.12) if u0 == 0] + grid(u0 + (0.24 if u0 == 0 else 0.02), u1 - (0.24 if u1 == L else 0.02), 0.6) + [L - q for q in (0.12, 0.05) if u1 == L] + [u1]; rows = []
            for u in us:
                p = a + d * u; h = z1 + 0.02 * math.sin(u * 2.7 + p.x)
                o0 = -nz(p + V(0, 0, z0)) * min(1, min(u, L - u) / 0.3)
                for e in (u, L - u):                                    # (round the corner, like the wall under it)
                    if e < blk.r: o0 += (blk.r - math.sqrt(max(0, blk.r ** 2 - (blk.r - e) ** 2))) * 0.72
                rows.append([p + n * (o0 + 0.0) + V(0, 0, z0), p + n * (o0 + 0.01) + V(0, 0, h - 0.07), p + n * th * 0.28 + V(0, 0, h), p + n * th * 0.72 + V(0, 0, h), p + n * (th - 0.01) + V(0, 0, h - 0.07), p + n * th + V(0, 0, z0)])
            mid = len(mb.f); loft(mb, rows, 'mud', col, tile=1.7, toward=None)
            for e, sg in ((0, -1), (-1, 1)): mb.add(rows[e], [(q.x + q.y, q.z) for q in rows[e]], 'mud', col, out=d * sg)
def split(a, b, cuts):
    segs, x = [], a
    for c0, c1 in cuts:
        if c0 > x: segs.append((x, c0))
        x = max(x, c1)
    if x < b: segs.append((x, b))
    return segs

# ================================================================ measures: the block 6.4 × 4.9 m, the door in the front, the stair up its right side
X0, X1, Y0, Y1 = -3.5, 2.9, -1.35, 3.55
RZ = 3.0                                         # the roof
FZ = 0.2                                         # the floor inside the door
MAIN = Block(X0, X1, Y0, Y1)
DX = 0.55 - X0                                   # the door, along the front
L_ = X1 - X0
DOOR = ('f', DX - 0.52, DX + 0.52, FZ, 2.32, True)
W = [('f', 0.95, 1.6, 1.15, 1.95, False), ('l', 1.2, 1.8, 1.2, 1.95, False), ('l', 3.1, 3.7, 1.2, 1.95, False), ('b', 1.5, 2.1, 1.3, 1.95, False), ('b', 4.2, 4.8, 1.3, 1.95, False)]
HOLES = [DOOR] + W
SX0, SX1 = X1 - 0.02, X1 + 1.0                    # the stair: against the right wall, from the front up to the back
SY0, SY1 = -1.6, 2.55                             # its foot, its head
N_ST = 13
def t1_footing():
    mb = MB()
    for (ax, ay, bx, by) in ((X0, Y0, X1, Y0), (X1, Y0, X1, Y1), (X1, Y1, X0, Y1), (X0, Y1, X0, Y0)):
        L = math.hypot(bx - ax, by - ay); n = int(L / 0.42)
        hor = abs(bx - ax) > 0.1
        box(mb, ((ax + bx) / 2, (ay + by) / 2, -0.62), (L + 0.3 if hor else 0.4, 0.4 if hor else L + 0.3, 1.5), 'stone', col=(0.85, 0.72, 0.58), tile=1.2, along='z')
        for i in range(n + 1):
            t = i / n; s = (rng.uniform(0.34, 0.5), rng.uniform(0.3, 0.4), rng.uniform(0.2, 0.28))
            stone(mb, (ax + (bx - ax) * t, ay + (by - ay) * t, 0.1 + rng.uniform(-0.03, 0.03)), s if hor else (s[1], s[0], s[2]), col=tuple(c * rng.uniform(0.85, 1.1) for c in (1.0, 0.84, 0.66)))
    node('T1S1_a_footing', mb)
    mb = MB()
    stone(mb, (0.55, Y0 - 0.38, 0.02), (1.5, 0.62, 0.26), col=(1.0, 0.85, 0.68)); node('T1S1_b_step', mb)
def t1_walls():
    for i, (a, b) in enumerate(((0.14, 0.75), (0.75, 1.5))):
        for q, sd in enumerate(('fr', 'bl')):
            mb = MB(); MAIN.faces(mb, a, b, HOLES, sides=sd); node(f'T1S2_{i}{"ab"[q]}_walls', mb)
    for q, sd in enumerate(('fr', 'bl')):
        mb = MB(); MAIN.faces(mb, 1.5, RZ, HOLES, sides=sd); node(f'T1S3_{"ab"[q]}_walls', mb)
    mb = MB()                                                            # the lintels over the openings, set in the earth
    for h in W:
        z = h[4] + 0.05; P0, P1 = h[1] - 0.18, h[2] + 0.18
        x0, x1, y0, y1 = MAIN.rect(z)
        a, b = {'f': (V(X0 + P0, y0 + 0.04, z), V(X0 + P1, y0 + 0.04, z)), 'b': (V(X1 - P0, y1 - 0.04, z), V(X1 - P1, y1 - 0.04, z)), 'l': (V(x0 + 0.04, Y1 - P0, z), V(x0 + 0.04, Y1 - P1, z))}[h[0]]
        tube(mb, [a, b], 0.065, 'timber', seg=7, col=wood(), caps=True)
    node('T1S3_c_lintels', mb)
def t1_roof():
    mb = MB(); x0, x1, y0, y1 = MAIN.rect(2.78)
    for i in range(9):                                                   # the beams' ends out through the front and back (비가)
        x = x0 + 0.45 + i * (x1 - x0 - 0.9) / 8
        for y, s in ((y0, -1), (y1, 1)):
            e = rng.uniform(0.3, 0.42); tube(mb, [(x, y - s * 0.3, 2.74), (x + rng.uniform(-0.02, 0.02), y + s * e, 2.73)], [0.078, 0.07], 'timber', seg=8, col=wood(), caps=True)
    node('T1S4_a_beams', mb)
    mb = MB(); MAIN.lid(mb, RZ, 0.1); node('T1S4_b_roof', mb)
    x0, x1, y0, y1 = MAIN.rect(RZ); g = [('r', SY1 - 0.95 - y0, SY1 + 0.05 - y0)]
    for q, sd in enumerate(('fr', 'bl')):
        mb = MB(); coping(mb, MAIN, RZ - 0.02, RZ + 0.46, 0.3, sd, g); node(f'T1S4_c{q}_parapet', mb)
    mb = MB()
    for x in (x0 + 1.5, x1 - 1.6):                                       # water spouts
        a, b = V(x, y1 - 0.2, RZ + 0.05), V(x, y1 + 0.45, RZ - 0.02)
        box(mb, (a + b) / 2, (0.16, 0.66, 0.03), 'timber', col=wood()); 
        for s in (-1, 1): box(mb, (a + b) / 2 + V(s * 0.08, 0, 0.05), (0.03, 0.66, 0.1), 'timber', col=wood())
    node('T1S4_d_spouts', mb)
def boards(mb, xc, w, y, z0, z1, m='door', arch=False):
    """a door of boards, its head round"""
    n = 10 if arch else 1; r = w / 2
    top = lambda x: (z1 - r + math.sqrt(max(0, r * r - x * x))) if arch else z1
    for f, o in ((-1, -0.03), (1, 0.03)):
        for i in range(n):
            a, b = -r + w * i / n, -r + w * (i + 1) / n
            mb.add([V(xc + a, y + o, z0), V(xc + b, y + o, z0), V(xc + b, y + o, top(b)), V(xc + a, y + o, top(a))], [((a + r) / w, 0), ((b + r) / w, 0), ((b + r) / w, (top(b) - z0) / 2.2), ((a + r) / w, (top(a) - z0) / 2.2)], m, (1, 1, 1), out=(0, f, 0))
def shutter(mb, h, open_=True, end='_x1'):
    x0, x1, y0, y1 = MAIN.rect((h[3] + h[4]) / 2); w, t = (h[2] - h[1]) / 2, h[4] - h[3]
    for s in (0, 1):
        u = h[1] + w * (s + 0.5); z = (h[3] + h[4]) / 2
        c = {'f': V(X0 + u, y0 + 0.17, z), 'b': V(X1 - u, y1 - 0.17, z), 'l': V(x0 + 0.17, Y1 - u, z)}[h[0]]
        sz = (w - 0.015, 0.045, t - 0.02) if h[0] in 'fb' else (0.045, w - 0.015, t - 0.02)
        box(mb, c, sz, 'door', col=(1, 1, 1), tile=2.2, along='z')
        for dz in (-t * 0.3, t * 0.3):
            o = {'f': V(0, -0.03, dz), 'b': V(0, 0.03, dz), 'l': V(-0.03, 0, dz)}[h[0]]
            box(mb, c + o, (sz[0] * 0.9, 0.025, 0.06) if h[0] in 'fb' else (0.025, sz[1] * 0.9, 0.06), 'timber', col=wood())
def t1_door():
    mb = MB(); boards(mb, 0.55, 1.02, Y0 + 0.3, FZ, 2.31, arch=True)
    for z in (0.75, 1.55): box(mb, (0.55, Y0 + 0.255, z), (0.96, 0.03, 0.09), 'timber', col=wood(0.6, 0.7))
    lathe(mb, (0.9, Y0 + 0.24, 1.2), [(0, -0.05), (0.045, -0.03), (0.045, 0.03), (0, 0.05)], 'paint', 8, PAINT('b08a3e')); node('T1S5_a_door', mb)
    mb = MB()
    for h in W: shutter(mb, h)
    node('T1S5_b_shutters_x1', mb)
    # the stair up to the roof: solid earth, its treads worn
    dy, dz = (SY1 - 0.95 - SY0) / N_ST, RZ / N_ST
    for part, (i0, i1) in enumerate(((0, 6), (6, N_ST))):
        mb = MB()
        for i in range(i0, i1):
            y, z = SY0 + i * dy, (i + 1) * dz
            q = [V(SX0 - 0.06, y, -1.0), V(SX1, y, -1.0), V(SX1, y + dy + 0.002, -1.0), V(SX0 - 0.06, y + dy + 0.002, -1.0)]
            q += [V(SX0 - 0.16, y - 0.01, z), V(SX1 - 0.03 * z, y - 0.01, z), V(SX1 - 0.03 * z, y + dy, z), V(SX0 - 0.16, y + dy, z)]
            hexa(mb, q, 'mud', tone(0.93, 1.03, 0.01), tile=1.7, skip=(3, 5) + ((2,) if i < N_ST - 1 else ()))
        if part:
            y = SY0 + N_ST * dy
            q = [V(SX0 - 0.06, y, -1.0), V(SX1, y, -1.0), V(SX1, SY1 + 0.06, -1.0), V(SX0 - 0.06, SY1 + 0.06, -1.0), V(SX0 - 0.4, y - 0.01, RZ), V(SX1 - 0.09, y - 0.01, RZ), V(SX1 - 0.09, SY1, RZ), V(SX0 - 0.4, SY1, RZ)]
            hexa(mb, q, 'mud', (0.97, 0.97, 0.97), tile=1.7, skip=(3, 5))
        node(f'T1S5_{"cd"[part]}_stair', mb)

# ================================================================ tier 2
def t2_porch():
    mb = MB()
    py = Y0 - 1.75; xs = (-1.9, -0.55, 1.65, 2.75)
    for x in xs: tube(mb, [(x, py, -0.5), (x + 0.03, py, 1.2), (x, py, 2.42)], [0.085, 0.075, 0.075], 'timber', seg=8, col=wood())
    tube(mb, [(-2.25, py, 2.48), (0.4, py - 0.02, 2.47), (3.05, py, 2.48)], 0.08, 'timber', seg=8, col=wood(), caps=True)
    for x in xs: 
        for s in (-1, 1): tube(mb, [(x, py, 2.05), (x + s * 0.32, py, 2.42)], 0.035, 'timber', seg=6, col=wood())
    node('T2S1_a_posts', mb)
    mb = MB()
    for i in range(9): x = -2.1 + i * 5.0 / 8; tube(mb, [(x, Y0 + 0.2, 2.62), (x, py - 0.25, 2.58)], 0.045, 'timber', seg=6, col=wood(), caps=True)
    node('T2S1_b_rafters', mb)
    mb = MB()
    for i in range(23):                                                  # reeds laid across, uneven at their ends
        y = py - 0.2 + i * 0.083
        tube(mb, [(-2.35 + rng.uniform(-0.14, 0.1), y, 2.66 + rng.uniform(-0.01, 0.015)), (3.12 + rng.uniform(-0.1, 0.14), y + rng.uniform(-0.03, 0.03), 2.66 + rng.uniform(-0.01, 0.015))], rng.uniform(0.026, 0.04), 'timber', seg=5, col=tone(0.95, 1.35, 0.04))
    node('T2S1_c_reeds', mb)
def horn(mb, x, y, z, sx, sy, s=1.0):
    """a stepped corner horn"""
    x += sx * 0.07; y += sy * 0.07
    for k in range(3):
        w = (0.62 - 0.19 * k) * s
        q = lambda a, b, zz, g: V(x + sx * (0.02 + (w * a - g * (1 if a else 0))), y + sy * (0.02 + (w * b - g * (1 if b else 0))), zz)
        z0, z1 = z + (0.2 * k) * s, z + (0.2 * (k + 1)) * s
        P = [q(0, 0, z0, 0), q(1, 0, z0, 0), q(1, 1, z0, 0), q(0, 1, z0, 0), q(0, 0, z1, 0), q(1, 0, z1, 0.03), q(1, 1, z1, 0.03), q(0, 1, z1, 0.03)]
        t = 0.3 * s                                                       # an L along both edges
        f = min(1.0, t / w)
        for bx, by, ax, ay in ((0, 0, 1, f),) + (((0, f, f, 1),) if f < 1 else ()):
            R = [q(bx, by, z0, 0), q(ax, by, z0, 0), q(ax, ay, z0, 0), q(bx, ay, z0, 0), q(bx, by, z1, 0), q(ax, by, z1, 0.02), q(ax, ay, z1, 0.02), q(bx, ay, z1, 0.02)]
            hexa(mb, R, 'mud', tone(0.97, 1.03), tile=1.7, skip=(5,))
def band(mb, blk, z, h, sides, n_per=0.42):
    """a frieze: a row of small lozenges pressed proud of the wall, a string course under them"""
    x0, x1, y0, y1 = blk.rect(z)
    for sd in sides:
        a, b, o = {'f': (V(x0, y0), V(x1, y0), V(0, -1)), 'r': (V(x1, y0), V(x1, y1), V(1, 0)), 'b': (V(x1, y1), V(x0, y1), V(0, 1)), 'l': (V(x0, y1), V(x0, y0), V(-1, 0))}[sd]
        L = (b - a).length; d = (b - a) / L; n = int((L - 0.5) / n_per)
        for i in range(n):
            p = a + d * (L / 2 + (i - (n - 1) / 2) * n_per) + V(0, 0, z)
            q = [p + d * h * 0.6 * c + V(0, 0, h * 0.6 * s) for c, s in ((-1, 0), (0, -1), (1, 0), (0, 1))]
            c = p + o * 0.045
            for u, v in zip(q, q[1:] + q[:1]): mb.add([u + o * 0.0, v + o * 0.0, c], [(0, 0), (0.1, 0), (0.05, 0.1)], 'mud', (1.12, 1.1, 1.06), out=o)
        beam(mb, a + d * 0.12 + V(0, 0, z - h * 0.95) + o * 0.02, b - d * 0.12 + V(0, 0, z - h * 0.95) + o * 0.02, 0.07, 0.06, 'mud', (1.06, 1.05, 1.03), tile=1.7)
def t2_horns():
    x0, x1, y0, y1 = MAIN.rect(RZ + 0.42)
    mb = MB()
    for x, sx in ((x0, 1), (x1, -1)): horn(mb, x, y0, RZ + 0.4, sx, 1)
    node('T2S2_a_horns', mb)
    mb = MB()
    for x, sx in ((x0, 1), (x1, -1)): horn(mb, x, y1, RZ + 0.4, sx, -1)
    node('T2S2_b_horns', mb)
    mb = MB(); band(mb, MAIN, 3.16, 0.17, 'fbl'); node('T2S2_c_band', mb)
OX, OY = -4.55, 0.6
def t2_oven():
    mb = MB()                                                            # a domed clay oven by the left wall, its chimney up the wall
    lathe(mb, (OX, OY, -0.6), [(0.72, 0), (0.7, 0.75), (0.62, 0.8), (0.62, 0.86)], 'mud', 16, (0.95, 0.95, 0.95), tile=1.7)
    lathe(mb, (OX, OY, 0.26), [(0.6, 0), (0.58, 0.22), (0.46, 0.46), (0.26, 0.6), (0.0, 0.64)], 'mud', 16, (1.02, 1.0, 0.98), tile=1.7); node('T2S3_a_oven', mb)
    mb = MB(); c = V(OX, OY - 0.56, 0.28)
    mb.add([c + V(math.cos(a) * 0.2, -0.03 + 0.07 * math.sin(a), math.sin(a) * 0.3) for a in (math.pi * i / 8 for i in range(9))], [(0, 0)] * 9, 'paint', PAINT('17100c'), out=(0, -1, 0.2))
    for i in range(5): tube(mb, [(OX + 0.2 + i * 0.13, OY - 0.95, -0.1), (OX + 0.2 + i * 0.13, OY - 0.95 + rng.uniform(0, 0.03), 0.0 + rng.uniform(0, 0.02))], 0.05, 'timber', seg=6, col=wood())
    node('T2S3_b_mouth', mb)
    for k, (z0, z1) in enumerate(((0.2, 2.3), (2.3, 4.15))):
        mb = MB(); f = lambda z: 0.30 - 0.03 * z
        cx = lambda z: X0 - 0.18 + 0.05 * z
        rows = [[V(cx(z) + math.cos(a) * f(z), OY + 0.55 + math.sin(a) * f(z), z) for a in (math.tau * i / 10 for i in range(10))] for z in np.linspace(z0, z1, 4)]
        loft(mb, rows, 'mud', (1, 0.99, 0.97), tile=1.7, close=True)
        if k: 
            lathe(mb, (cx(z1), OY + 0.55, z1), [(0.18, -0.03), (0.25, 0.0), (0.26, 0.1), (0.2, 0.14), (0.12, 0.14), (0.1, 0.02)], 'mud', 10, (1.05, 1.03, 1.0), tile=1.7)
        node(f'T2S3_{"cd"[k]}_flue', mb)
def cushion(mb, x, y, z, s, col, rot=0.0):
    c = PAINT(col, 1.15); R = Matrix.Rotation(rot, 3, 'Z'); n = 10
    rows = []
    for k, r in ((-1, 0.6), (-0.45, 1.0), (0.45, 1.0), (1, 0.6)):
        rows.append([V(x, y, z + 0.075 * s) + R @ V(math.copysign(abs(math.cos(a)) ** 0.6, math.cos(a)) * 0.24 * s * r, math.copysign(abs(math.sin(a)) ** 0.6, math.sin(a)) * 0.24 * s * r, k * 0.075 * s) for a in (math.tau * i / n for i in range(n))])
    loft(mb, rows, 'paint', c, close=True); mb.add(rows[-1], [(0, 0)] * n, 'paint', c, out=(0, 0, 1))
def rug(mb, x0, x1, y0, y1, z):
    mb.add([V(x0, y0, z), V(x1, y0, z), V(x1, y1, z), V(x0, y1, z)], [(0, 0), (1, 0), (1, (y1 - y0) / (x1 - x0)), (0, (y1 - y0) / (x1 - x0))], 'rug', (1, 1, 1), out=(0, 0, 1))
def lamp(mb, x, y, z, s=1.0, hang=0.0):
    """a pierced brass lantern"""
    br = PAINT('8c6a32')
    if hang: tube(mb, [(x, y, z + 0.36 * s), (x, y, z + 0.36 * s + hang)], 0.008, 'paint', seg=4, col=PAINT('2c2620'))
    lathe(mb, (x, y, z), [(0.0, 0.0), (0.085 * s, 0.0), (0.1 * s, 0.05 * s)], 'paint', 8, br); lathe(mb, (x, y, z), [(0.1 * s, 0.05 * s), (0.11 * s, 0.13 * s), (0.09 * s, 0.22 * s)], 'glass', 8, uvs=lambda i, j: ((j % 2) * 0.12 + 0.065, 0.065 + i * 0.12))
    lathe(mb, (x, y, z), [(0.1 * s, 0.215 * s), (0.07 * s, 0.28 * s), (0.02 * s, 0.33 * s), (0.02 * s, 0.37 * s), (0.0, 0.375 * s)], 'paint', 8, br)
def t2_roofroom():
    x0, x1, y0, y1 = MAIN.rect(RZ)
    mb = MB(); xa, xb, ya, yb = x0 + 0.5, x0 + 3.1, y0 + 0.55, y0 + 2.75
    for x in (xa, xb):
        for y, h in ((ya, 1.95), (yb, 2.15)): tube(mb, [(x, y, RZ), (x, y, RZ + h)], 0.05, 'timber', seg=7, col=wood())
    for y, h in ((ya, 1.95), (yb, 2.15)): tube(mb, [(xa - 0.2, y, RZ + h), (xb + 0.2, y, RZ + h)], 0.05, 'timber', seg=7, col=wood(), caps=True)
    node('T2S4_a_poles', mb)
    mb = MB()
    for i in range(18):
        x = xa - 0.12 + i * (xb - xa + 0.24) / 17
        tube(mb, [(x, ya - 0.25 + rng.uniform(-0.08, 0.08), RZ + 1.99), (x, yb + 0.25 + rng.uniform(-0.08, 0.08), RZ + 2.21)], 0.034, 'timber', seg=5, col=tone(0.95, 1.35, 0.04))
    node('T2S4_b_shade', mb)
    mb = MB(); rug(mb, xa + 0.1, xb - 0.1, ya + 0.1, yb - 0.1, RZ + 0.035)
    for i, (x, y, c, s) in enumerate(((xa + 0.4, yb - 0.35, 'c9862f', 1.2), (xa + 0.95, yb - 0.3, '9c3526', 1.1), (xa + 0.35, yb - 0.95, '2f3f6b', 1.15), (xb - 0.5, yb - 0.4, 'e6d6b2', 1.2))): cushion(mb, x, y, RZ + 0.04, s, c, 0.3 * i)
    lathe(mb, (xa + 1.35, ya + 0.95, RZ + 0.04), [(0.0, 0.22), (0.3, 0.22), (0.3, 0.25), (0.0, 0.25)], 'paint', 12, PAINT('8c6a32')); lathe(mb, (xa + 1.35, ya + 0.95, RZ + 0.04), [(0.14, 0), (0.05, 0.1), (0.1, 0.22)], 'timber', 8, wood())
    lathe(mb, (xa + 1.28, ya + 0.9, RZ + 0.29), [(0.0, 0), (0.06, 0.0), (0.075, 0.07), (0.035, 0.13), (0.0, 0.17)], 'paint', 8, PAINT('b9b4a6'))
    lamp(mb, xb - 0.35, ya + 0.45, RZ + 0.04, 1.2); node('T2S4_c_rug', mb)
def t2_screens():
    for q, hs in enumerate((W[:1], W[1:3], W[3:])):
        mb = MB()
        for h in hs:
            z0, z1 = h[3], h[4]; x0, x1, y0, y1 = MAIN.rect((z0 + z1) / 2); d = 0.14
            P = {'f': lambda u, z: V(X0 + u, y0 + d, z), 'b': lambda u, z: V(X1 - u, y1 - d, z), 'l': lambda u, z: V(x0 + d, Y1 - u, z)}[h[0]]
            o = {'f': (0, -1, 0), 'b': (0, 1, 0), 'l': (-1, 0, 0)}[h[0]]
            mb.add([P(h[1], z0), P(h[2], z0), P(h[2], z1), P(h[1], z1)], [(0, 0), ((h[2] - h[1]) / 0.8, 0), ((h[2] - h[1]) / 0.8, (z1 - z0) / 0.8), (0, (z1 - z0) / 0.8)], 'glass', out=o)
            for a, b in (((h[1], z0), (h[2], z0)), ((h[1], z1), (h[2], z1)), ((h[1], z0), (h[1], z1)), ((h[2], z0), (h[2], z1))): beam(mb, P(*a), P(*b), 0.07, 0.07, 'timber', wood(0.7, 0.85))
        node(f'T2S5_{"abc"[q]}_screens', mb)
    mb = MB()
    for x in (-0.55, 1.65): lamp(mb, x, Y0 - 1.5, 1.92, 1.25, 0.2)
    for x in (-0.15, 1.25): lamp(mb, x, Y0 - 0.3, 0.02, 1.1)
    node('T2S5_d_lamps', mb)

# ================================================================ tier 3
TW = Block(-5.05, -2.05, 1.75, 4.75, k=0.04, r=0.25)
TH = 5.35
TWH = [('l', 1.2, 1.8, 1.3, 2.05, False), ('b', 1.2, 1.8, 1.3, 2.05, False), ('f', 1.1, 1.75, 3.75, 4.65, True), ('l', 1.15, 1.8, 3.75, 4.65, True), ('b', 1.15, 1.8, 3.75, 4.65, True), ('r', 1.1, 1.75, 3.9, 4.7, True)]
def t3_tower():
    mb = MB()
    for (ax, ay, bx, by) in ((TW.x0, TW.y0, TW.x1, TW.y0), (TW.x1, TW.y0, TW.x1, TW.y1), (TW.x1, TW.y1, TW.x0, TW.y1), (TW.x0, TW.y1, TW.x0, TW.y0)):
        hor = abs(bx - ax) > 0.1; L = 3.0
        box(mb, ((ax + bx) / 2, (ay + by) / 2, -0.62), (L + 0.3 if hor else 0.4, 0.4 if hor else L + 0.3, 1.6), 'stone', col=(0.85, 0.72, 0.58), tile=1.2, along='z')
        for i in range(8):
            t = i / 7; s = (rng.uniform(0.34, 0.5), rng.uniform(0.3, 0.4), rng.uniform(0.2, 0.28)); stone(mb, (ax + (bx - ax) * t, ay + (by - ay) * t, 0.14), s if hor else (s[1], s[0], s[2]), col=tuple(c * rng.uniform(0.85, 1.1) for c in (1.0, 0.84, 0.66)))
    node('T3S1_a_footing', mb)
    for i, (a, b) in enumerate(((0.18, 1.6), (1.6, 3.1))): mb = MB(); TW.faces(mb, a, b, TWH); node(f'T3S1_{"bc"[i]}_walls', mb)
    for i, (a, b) in enumerate(((3.1, 4.2), (4.2, TH))): mb = MB(); TW.faces(mb, a, b, TWH); node(f'T3S2_{"ab"[i]}_walls', mb)
    mb = MB()
    for h in TWH:
        z0, z1 = h[3], h[4]; x0, x1, y0, y1 = TW.rect((z0 + z1) / 2); d = 0.16
        P = {'f': lambda u, z: V(TW.x0 + u, y0 + d, z), 'b': lambda u, z: V(TW.x1 - u, y1 - d, z), 'l': lambda u, z: V(x0 + d, TW.y1 - u, z), 'r': lambda u, z: V(x1 - d, TW.y0 + u, z)}[h[0]]
        o = {'f': (0, -1, 0), 'b': (0, 1, 0), 'l': (-1, 0, 0), 'r': (1, 0, 0)}[h[0]]; w = h[2] - h[1]
        mb.add([P(h[1], z0), P(h[2], z0), P(h[2], z1), P(h[1], z1)], [(0, 0), (w / 0.8, 0), (w / 0.8, (z1 - z0) / 0.8), (0, (z1 - z0) / 0.8)], 'glass', out=o)
    node('T3S2_c_screens', mb)
    mb = MB(); x0, x1, y0, y1 = TW.rect(5.0)
    for i in range(4):
        u = 0.5 + i * (x1 - x0 - 1.0) / 3
        for y, s in ((y0, -1), (y1, 1)): tube(mb, [(x0 + u, y - s * 0.2, 5.02), (x0 + u, y + s * 0.32, 5.02)], 0.07, 'timber', seg=8, col=wood(), caps=True)
        for x, s in ((x0, -1), (x1, 1)): tube(mb, [(x - s * 0.2, y0 + u, 4.92), (x + s * 0.32, y0 + u, 4.92)], 0.07, 'timber', seg=8, col=wood(), caps=True)
    node('T3S3_a_beams', mb)
    mb = MB(); TW.lid(mb, TH, 0.1); coping(mb, TW, TH - 0.02, TH + 0.4, 0.28); node('T3S3_b_parapet', mb)
    mb = MB(); x0, x1, y0, y1 = TW.rect(TH + 0.36)
    for x, sx in ((x0, 1), (x1, -1)):
        for y, sy in ((y0, 1), (y1, -1)): horn(mb, x, y, TH + 0.34, sx, sy, 0.95)
    node('T3S3_c_horns', mb)
    mb = MB(); band(mb, TW, 5.28, 0.16, 'flbr'); band(mb, TW, 3.42, 0.15, 'l'); node('T3S3_d_band', mb)
def yard(mb, a, b, h=1.05, w=0.34):
    a, b = V(*a, 0), V(*b, 0); d = (b - a).normalized(); a = a - d * 0.09; b = b + d * 0.09; L = (b - a).length; n = V(-d.y, d.x, 0); k = max(2, round(L / 0.6)); rows = []
    for i in range(k + 1):
        p = a + d * L * i / k; hh = h + 0.03 * math.sin(i * 1.7 + p.x)
        rows.append([p - n * w * 0.62 - V(0, 0, 0.9), p - n * w * 0.52 + V(0, 0, 0.1), p - n * w * 0.42 + V(0, 0, hh - 0.09), p - n * w * 0.2 + V(0, 0, hh), p + n * w * 0.2 + V(0, 0, hh), p + n * w * 0.42 + V(0, 0, hh - 0.09), p + n * w * 0.52 + V(0, 0, 0.1), p + n * w * 0.62 - V(0, 0, 0.9)])
    loft(mb, rows, 'mud', (1, 1, 1), tile=1.7)
    for e, s in ((0, -1), (-1, 1)): mb.add(rows[e], [((q - a).dot(n), q.z) for q in rows[e]], 'mud', (1, 1, 1), out=d * s)
def t3_yard():
    mb = MB(); yard(mb, (-5.5, -0.9), (-5.35, -3.2)); yard(mb, (-5.35, -3.2), (-3.3, -5.4)); yard(mb, (-3.3, -5.4), (-0.35, -5.95)); node('T3S4_a_wall', mb)
    mb = MB(); yard(mb, (1.45, -5.95), (3.6, -5.35)); yard(mb, (3.6, -5.35), (5.2, -3.6)); node('T3S4_b_wall', mb)
    G = Block(-0.6, 1.7, -6.25, -5.6, k=0.02, r=0.12); mb = MB(); h = [('f', 0.5, 1.8, -0.6, 2.15, True), ('b', 0.5, 1.8, -0.6, 2.15, True)]
    G.faces(mb, -0.6, 2.75, h, deep=0.34, step=0.7); G.lid(mb, 2.75, 0.02); node('T3S4_c_gate', mb)
    mb = MB(); x0, x1, y0, y1 = G.rect(2.75)
    for k in range(3): w = 0.9 - 0.28 * k; box(mb, (0.55, -5.93, 2.75 + 0.1 + 0.18 * k), (w, 0.5, 0.2), 'mud', col=tone(0.98, 1.04), tile=1.7)
    for x in (x0 + 0.2, x1 - 0.2): 
        for k in range(2): w = 0.34 - 0.14 * k; box(mb, (x, -5.93, 2.75 + 0.1 + 0.18 * k), (w, 0.5, 0.2), 'mud', col=tone(0.98, 1.04), tile=1.7)
    lamp(mb, 0.55, -5.93, 1.62, 1.2, 0.16); node('T3S4_d_crown', mb)
def pot(mb, x, y, s, z=0.0, col=(1.0, 0.72, 0.52)):
    lathe(mb, (x, y, z), [(0.0, 0), (0.15 * s, 0), (0.25 * s, 0.2 * s), (0.27 * s, 0.36 * s), (0.17 * s, 0.55 * s), (0.13 * s, 0.62 * s), (0.18 * s, 0.68 * s), (0.15 * s, 0.68 * s), (0.1 * s, 0.6 * s)], 'mud', 12, tuple(c * rng.uniform(0.85, 1.1) for c in col), tile=0.8)
def cactus(mb, x, y, s, z=0.0):
    lathe(mb, (x, y, z), [(0.0, 0), (0.16 * s, 0), (0.21 * s, 0.28 * s), (0.23 * s, 0.3 * s), (0.18 * s, 0.3 * s), (0.17 * s, 0.26 * s), (0, 0.26 * s)], 'mud', 10, (1.05, 0.7, 0.5), tile=0.8)
    g = PAINT('4f7a4a')
    def arm(p, r, h):
        rows = []
        for t in (0, 0.15, 0.85, 0.96, 1.0): rr = r * {0: 0.8, 0.15: 1, 0.85: 1, 0.96: 0.65, 1.0: 0.12}[t]; rows.append([p + V(math.cos(a) * rr * (1 + 0.13 * (-1) ** i), math.sin(a) * rr * (1 + 0.13 * (-1) ** i), h * t) for i, a in enumerate(math.tau * i / 14 for i in range(14))])
        loft(mb, rows, 'paint', lambda i, j: tuple(c * (1.15 if j % 2 else 0.8) for c in g), close=True)
    arm(V(x, y, z + 0.25 * s), 0.1 * s, 0.85 * s); arm(V(x + 0.17 * s, y, z + 0.5 * s), 0.06 * s, 0.4 * s); tube(mb, [(x + 0.06 * s, y, z + 0.52 * s), (x + 0.17 * s, y, z + 0.54 * s)], 0.045 * s, 'paint', seg=6, col=g)
def t3_things():
    mb = MB()
    for x, y, s in ((-2.6, -1.85, 1.25), (-2.05, -1.8, 0.95), (-2.35, -2.35, 0.75)): pot(mb, x, y, s)
    node('T3S5_a_jars', mb)
    mb = MB(); cactus(mb, 2.35, -1.95, 1.25); cactus(mb, 3.55, -2.6, 1.0); cactus(mb, -3.9, -3.3, 1.15); node('T3S5_b_cactus', mb)
    mb = MB(); rug(mb, -0.1, 1.2, -4.0, -2.05, 0.05); cushion(mb, -1.0, -2.4, 0.02, 1.5, '9c3526'); cushion(mb, -1.5, -2.05, 0.02, 1.4, 'c9862f', 0.4)
    mb2 = mb; node('T3S5_c_rug', mb)

t1_footing(); t1_walls(); t1_roof(); t1_door()
t2_porch(); t2_horns(); t2_oven(); t2_roofroom(); t2_screens()
t3_tower(); t3_yard(); t3_things()

finish('house-adobe.glb', ground_col=(0.62, 0.42, 0.24), maxd=1.1, shots=[
    ('t1s2', (8.5, -11.5, 4.4), (0, 0.6, 1.5), 1, 2), ('t1', (8.5, -10.5, 5.4), (0, 0.6, 1.5), 1, 5), ('t1front', (0.4, -12, 1.9), (0, 0.6, 1.8), 1, 5),
    ('t2', (8.5, -10.5, 6.4), (0, 0.4, 1.8), 2, 5), ('t3', (8.0, -13, 6.6), (-0.3, -0.8, 1.9), 3, 5), ('t3left', (-12, -10.5, 5.0), (-0.8, -0.6, 2.0), 3, 5),
    ('back', (8.5, 12.0, 6.2), (-0.6, 1.0, 1.9), 3, 5), ('door', (1.6, -4.3, 1.7), (0.2, 0, 1.5), 2, 5, 26), ('roof', (2.0, 2.9, 5.0), (-1.6, -0.2, 3.6), 3, 5, 22)])
