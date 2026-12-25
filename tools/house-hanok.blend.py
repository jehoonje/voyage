# The hanok you build (src/homes.js, HOUSE_KINDS.hanok): a Korean tiled-roof house (기와집), as such houses are put up:
#
#   tier 1  기와집          S1 a dressed-stone platform (기단), its footing stones (주춧돌), the stepping stone (댓돌)
#                          S2 squared posts, the lintel beams, the two great beams over the open hall, purlins
#                          S3 round rafters with white plaster between them, the white walls in their timber frames
#                          S4 the hip-and-gable roof (팔작지붕) in dark grey tile: concave tiles and the round ones over
#                             their seams, white plaster at the eaves' ends, the stacked ridges
#                          S5 the wooden floor of the hall (대청) and the veranda (툇마루), the paper doors (띠살문)
#   tier 2  마당 있는 한옥   S1 the veranda's railing (난간)  S2 a brick chimney (굴뚝)  S3 the hall's hanging doors (들어열개)
#                          S4 lanterns and a wind bell  S5 the jar terrace (장독대)
#   tier 3  정자와 담장      S1–S3 a square pavilion (정자): its stones and posts, its floor and railing, its tiled roof
#                          S4 a tile-capped wall (담장) with its gate  S5 flower steps (화계), a stone basin
#
# What makes it Korean and not its neighbours' (checked against Korean sources on hanok roofs: 앙곡, 안허리곡, 물매): the eaves'
# line is one long soft curve that lifts and swings out toward the corners (about 1/24 of its length up, 1/50 out), the
# roof sags in a gentle hollow (25° at the eaves, 43° at the ridge), the ridge itself dips in the middle; plain grey
# tile, no colour, no gilt; natural timber, white plaster; low, wide, on a stone platform with an open wooden hall.
#
#   python3 tools/house-hanok.blend.py [--preview DIR]     → public/assets/models/house-hanok.glb (then tools/pack-models.mjs)
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from house_kit import *

# ================================================================ textures
def tex_timber():
    """a planed, oiled pine timber: long quiet grain along v, honey brown going darker"""
    H, W = 512, 128
    grain = fbm(H, W, 3, 24, 4, 3) - 0.5; fine = fbm(H, W, 10, 64, 2, 9) - 0.5; tone_ = fbm(H, W, 2, 2, 2, 5)
    col = srgb('8d6444') * (0.9 + 0.2 * tone_[..., None]) * (1 + grain[..., None] * 0.42 + fine[..., None] * 0.16)
    return to_image('timber', col)
def tex_granite():
    """dressed granite: warm grey, speckled"""
    N = 256
    sp = fbm(N, N, 64, 64, 2, 13); big = fbm(N, N, 5, 5, 3, 14)
    col = srgb('b3aca2') * (0.86 + 0.24 * big[..., None])
    col *= (1 - 0.5 * np.clip(sp - 0.6, 0, 1) / 0.4 + 0.25 * np.clip(0.4 - sp, 0, 1) / 0.4)[..., None]
    return to_image('granite', col)
def tex_giwa():
    """grey fired clay tile: slate grey with the kiln's paler and darker clouds"""
    N = 128
    a = fbm(N, N, 4, 4, 4, 23); f = fbm(N, N, 32, 32, 2, 24) - 0.5
    col = srgb('5c6166') * (0.8 + 0.42 * a[..., None]) * (1 + f[..., None] * 0.16)
    return to_image('giwa', col)
def tex_plaster():
    N = 128
    a = fbm(N, N, 3, 3, 4, 33); f = fbm(N, N, 40, 40, 1, 34) - 0.5
    return to_image('hoebyeok', srgb('efe9dc') * (0.93 + 0.1 * a[..., None]) * (1 + f[..., None] * 0.04))
def tex_brick():
    """a grey brick chimney with white joints"""
    H = W = 256; col = np.ones((H, W, 3)); rows = 8; rs = np.random.RandomState(4)
    yy, xx = np.mgrid[0:H, 0:W]
    r = yy * rows // H; off = (r % 2) * 32; c = ((xx + off) % W) // 64
    tn = rs.uniform(0.8, 1.12, (rows, 4))
    col = srgb('74706b') * tn[r, c][..., None] * (0.88 + 0.24 * fbm(H, W, 24, 24, 2, 41)[..., None])
    j = ((yy % (H // rows)) < 5) | (((xx + off) % 64) < 4)
    col[j] = srgb('ddd6c8') * 0.95
    return to_image('brick', col)
def lattice(H, W, kind):
    """a leaf of 띠살: close upright bars, and level ones in three bands. → mask of the bars"""
    m = np.zeros((H, W), bool); t = 5
    n = 7
    for i in range(1, n): x = int(W * i / n); m[:, x - t // 2:x + t // 2 + 1] = True
    if kind == 'door':
        bands = [(0.07, 3), (0.5, 5), (0.93, 3)]; gap = 0.033
    else: bands = [(0.12, 3), (0.5, 3), (0.88, 3)]; gap = 0.055
    for c, k in bands:
        for i in range(k): y = int(H * (c + (i - (k - 1) / 2) * gap)); m[max(0, y - t // 2):y + t // 2 + 1, :] = True
    m[:4] = m[-4:] = True; m[:, :4] = m[:, -4:] = True
    return m
def tex_paper():
    """left half: a tall door leaf; right half: a window leaf. The paper, and what of it glows"""
    H, W = 480, 512
    fib = fbm(H, W, 24, 24, 3, 51) - 0.5; cl = fbm(H, W, 4, 4, 2, 52)
    day = srgb('efe6d0') * (0.93 + 0.09 * cl[..., None]) * (1 + fib[..., None] * 0.1)
    glow = np.ones((H, W, 3)) * (0.9 + 0.2 * fib[..., None])
    m = np.concatenate([lattice(H, W // 2, 'door'), lattice(H, W // 2, 'win')], axis=1)
    sh = np.roll(np.roll(m, 3, axis=0), 2, axis=1) & ~m                      # the bars' own soft shadow on the paper
    day[sh] *= 0.78
    day[m] = srgb('6d4b32'); glow[m] = 0.03
    foot = np.zeros((32, W, 3)); foot[:, :W // 2] = srgb('b8322f'); foot[:, W // 2:] = srgb('2f5597')
    fg = np.zeros((32, W, 3)); fg[:, :W // 2] = (0.85, 0.16, 0.1); fg[:, W // 2:] = (0.12, 0.25, 0.75)
    return to_image('paper', np.concatenate([day, foot])), to_image('paperglow', np.concatenate([glow, fg]))
material('timber', 'timber_vc', tex_timber())
material('plank', 'plank_vc', tex_plank())
material('granite', 'granite_vc', tex_granite())
material('tile', 'giwa_vc', tex_giwa())
material('white', 'hoebyeok_vc', tex_plaster())
material('brick', 'brick_vc', tex_brick())
material('stone', 'paint_vc')                    # (plain colour: jars, flowers, iron, silk)
paper('glass', *tex_paper())
D_UV = lambda u, v: (u * 0.5, 0.0625 + v * 0.9375)                 # the door leaf's half of the paper
W_UV = lambda u, v: (0.5 + u * 0.5, 0.0625 + v * 0.9375)
SILK = {'red': lambda i, j: (0.25, 0.02), 'blue': lambda i, j: (0.75, 0.02)}   # the lanterns' silk: two swatches along the texture's foot

# ================================================================ measures
YS = 1.15                                        # the house stands this far back on its plot, the yard before it
KAN = 2.1
XC = [-4.2, -2.1, 0.0, 2.1, 4.2]                 # the posts' lines: room · hall · room · room
YF, YW, YB = -2.1 + YS, -1.0 + YS, 2.1 + YS      # the front posts, the rooms' front wall, the back wall
GZ = 0.28                                        # the platform's top
FZ = 0.62                                        # the floors
PT = 2.84                                        # the posts' tops
P = 0.2                                          # a post's side
EAVE = 1.12
wood = lambda lo=0.86, hi=1.08: tone(lo, hi, rng.uniform(-0.01, 0.03))
PAINT = lambda h, k=1.0: tuple((srgb(h) ** 2.2 * k).tolist())

# ================================================================ the roof: a hollow hip-and-gable surface, and its tiles
class Roof:
    """a×b: half the eaves' rectangle; g: how far out the gables stand (None: a pointed square roof); z: the eaves' height"""
    def __init__(s, cx, cy, a, b, z, g, over=0.32, lift=0.35, push=0.18, reach=3.2, ridge=0.16, k=(0.42, 0.083)):
        s.cx, s.cy, s.a, s.b, s.z, s.g, s.over, s.lift, s.push, s.reach, s.rl, s.k = cx, cy, a, b, z, g, over, lift, push, reach, ridge, k
        s.go = (g + over) if g is not None else 0.0
    def f(s, t): return s.k[0] * t + s.k[1] * t * t
    def w(s, d): return max(0.0, 1 - max(0.0, d) / s.reach) ** 2.2
    def at(s, side, along, t, h=0.0):
        """a point of the slope: side 0 front, 1 right, 2 back, 3 left; along it (left to right seen from outside), t in from its eave, h over the tiles' bed"""
        half, dep = (s.a, s.b) if side % 2 == 0 else (s.b, s.a)
        c = s.w(half - abs(along)) * s.w(t)
        # out toward the corner, both ways
        u = along + math.copysign(s.push * c, along); v = dep - t + s.push * c
        z = s.z + s.f(t) + s.lift * c
        if side % 2 == 0 and s.go: z += s.rl * (min(1, abs(along) / s.go)) ** 2.4 * max(0, t / s.b) ** 2
        x, y = [(u, -v), (v, u), (-u, v), (-v, -u)][side]
        return V(s.cx + x, s.cy + y, z + h)
    def top(s, side, along):
        """how far in the tiles run from the eave here"""
        if side % 2 == 0: return s.b if abs(along) <= s.go else s.a - abs(along)
        lim = s.b - abs(along)
        return min(lim, s.a - s.g) if s.g is not None else lim
    def nrm(s, side, along, t):
        e = 0.02; a = s.at(side, along - e, t); b = s.at(side, along + e, t); c = s.at(side, along, t - e); d = s.at(side, along, t + e)
        return (b - a).cross(d - c).normalized()

SP, TL = 0.3, 0.36       # a tile column's width, a tile's length up the slope
def tiles(roof, side, bed, top_, ends, lo=None, hi=None, pick=None):
    """one slope: the concave tiles (bed) and the round ones over their seams (top_), the plaster plugs at the eave (ends)"""
    half = roof.a if side % 2 == 0 else roof.b
    n = max(2, round((2 * half - 0.1) / SP)); sp = (2 * half - 0.1) / n
    rr = random.Random(side * 7 + int(roof.a * 100))
    for i in range(n + 1):                                          # the round tiles, one column at each seam
        al = -half + 0.05 + i * sp
        T = roof.top(side, al)
        if pick and not pick(al): continue
        if T < 0.18: continue
        k = max(1, round(T / (TL * 0.92)))
        r0 = 0.078
        rows, cols = [], []
        for j in range(k):
            t0, t1 = T * j / k - (0.02 if j else 0.0), T * (j + 1) / k
            c = tone(0.78, 1.16)
            for t, r in ((t0, r0), (t1, r0 * 0.86)):
                p = roof.at(side, al, t); q = roof.nrm(side, al, max(0.03, min(T - 0.03, t)))
                s = (roof.at(side, al + 0.05, t) - roof.at(side, al - 0.05, t)).normalized()
                rows.append([p + s * math.cos(a) * r + q * (math.sin(a) * r * 1.05 + 0.012) for a in (math.pi * m / 4 for m in range(5))]); cols.append(c)
        # each tile its own shade: rows in pairs
        for j in range(0, len(rows), 2):
            loft(top_, rows[j:j + 2], 'tile', cols[j], tile=0.7, toward=(0, 0, 1))
        # the plug of white plaster in the first one's mouth (와구토)
        m0 = rows[0]; mid = (m0[0] + m0[-1]) / 2
        out = (roof.at(side, al, 0) - roof.at(side, al, 0.2)); out.z = 0; out.normalize()
        fan = [p + out * 0.004 for p in m0]
        ends.add(fan, [(0.5 + 0.3 * math.cos(a), 0.5 + 0.3 * math.sin(a)) for a in (math.pi * m / 4 for m in range(5))], 'white', tone(0.92, 1.0), out=out)
    for i in range(n):                                              # the concave ones between
        al = -half + 0.05 + (i + 0.5) * sp
        if pick and not pick(al): continue
        TA, TB = roof.top(side, al - sp / 2), roof.top(side, al + sp / 2)
        T = max(TA, TB)
        if T < 0.1: continue
        k = max(1, round(T / TL))
        for j in range(k):
            c = tone(0.62, 0.92)
            def row(q, h):
                out = []
                for e, dz in ((-0.5, 0.02), (0.0, -0.035), (0.5, 0.02)):
                    Tm = TA + (TB - TA) * (e + 0.5)
                    out.append(roof.at(side, al + e * sp, min(q, Tm), dz + h))
                return out
            a, b = T * j / k, T * (j + 1) / k
            lip = 0.03
            rows = [row(a, 0.0), row(a, lip), row(b, 0.004)]
            loft(bed, rows, 'tile', c, tile=0.7, toward=(0, 0, 1), smooth=False)

def under(roof, side, sheet, raf, post_t, inner, lo=None, hi=None, deep=None, fan=1.0):
    """what one sees from below: white plaster under the tiles, round rafters across it out to the eave.
    post_t: how far in the wall's purlin is; inner: the rafters start this far in"""
    half = roof.a if side % 2 == 0 else roof.b
    n = max(8, round(2 * half / 0.42))
    for i in range(n):                                              # the plaster sheet
        a0, a1 = -half + 0.06 + (2 * half - 0.12) * i / n, -half + 0.06 + (2 * half - 0.12) * (i + 1) / n
        T0, T1 = roof.top(side, a0), roof.top(side, a1)
        m = 6
        loft(sheet, [[roof.at(side, a0, min(T0, max(T0, T1) * j / m), -0.1), roof.at(side, a1, min(T1, max(T0, T1) * j / m), -0.1)] for j in range(m + 1)], 'white', tone(0.9, 0.98), toward=(0, 0, -1), tile=1.5)
    # the eave's edge: a timber strip the tiles sit on (평고대), and the tiles' own dark edge
    e = [roof.at(side, -half + 0.05 + (2 * half - 0.1) * i / 24, 0.05) for i in range(25)]
    for a, b in zip(e[:-1], e[1:]):
        beam(raf, a - V(0, 0, 0.1), b - V(0, 0, 0.1), 0.06, 0.09, 'timber', wood(0.7, 0.8), up=(0, 0, 1))
    # the rafters: straight in across the middle, fanned round the corners (선자서까래)
    pv = half - post_t - fan                                          # where the fan's pivots stand along this side
    k = round((2 * half - 0.3) / 0.3)
    for i in range(k + 1):
        al = -half + 0.15 + (2 * half - 0.3) * i / k
        a = roof.at(side, al, 0.12, -0.18)
        if abs(al) <= pv: b = roof.at(side, al, deep(al) if deep else inner, -0.18)
        else:
            f = (abs(al) - pv) / (half - pv)
            b = roof.at(side, math.copysign(pv, al), post_t + fan, -0.2)
            b = a + (b - a) * (0.97 - 0.05 * f)
            q = roof.at(side, math.copysign(pv + (abs(al) - pv) * 0.5, al), (0.12 + post_t + 1.0) / 2, -0.18)
            if b.z > q.z + 2: b = q
        long_ = deep and abs(al) <= pv and deep(al) > 2             # over the open hall: a long rafter, then a short steep one to the ridge
        if long_: mid, b1 = roof.at(side, al, 1.0, -0.21), roof.at(side, al, 1.95, -0.18); pts = [a, mid, b1]
        elif abs(al) > pv: pts = [a, (a + b) / 2 - V(0, 0, 0.09), b - V(0, 0, 0.05)]
        else: pts = [a, b]
        d = (pts[1] - a).normalized()
        tube(raf, pts, 0.052, 'timber', seg=6, col=wood(0.88, 1.1))
        if long_: tube(raf, [b1 - V(0, 0, 0.02), b], 0.05, 'timber', seg=6, col=wood(0.88, 1.1))
        # the sawn end, pale
        u, w = frame(d)
        raf.add([a - d * 0.002 + (u * math.cos(m / 6 * math.tau) + w * math.sin(m / 6 * math.tau)) * 0.052 for m in range(6)], [(0.5, 0.5)] * 6, 'white', (0.86, 0.72, 0.52), out=-d)
def hips(roof, raf):
    """the great hip rafters (추녀), their noses up"""
    for sx in (-1, 1):
        for side, sg in ((0, sx), (2, -sx)):
            a = roof.at(side, sg * roof.a, 0.0, -0.2) ; b = roof.at(side, sg * (roof.a - 2.2 if roof.a > 2.3 else 0.3), min(roof.a, 2.2) if roof.a > 2.3 else roof.a - 0.3, -0.24)
            t = min(roof.a, 2.2) * 0.45; m = roof.at(side, sg * (roof.a - t), t, -0.3); b = b - V(0, 0, 0.12)
            a = a + (m - a).normalized() * 0.1
            beam(raf, a, m, 0.15, 0.2, 'timber', wood(0.8, 0.95), up=(0, 0, 1)); beam(raf, m, b, 0.15, 0.2, 'timber', wood(0.8, 0.95), up=(0, 0, 1))

def ridge(mb, pts, w, h, layers=4, cap=0.085, curl=0.0):
    """a ridge of stacked flat tiles (적새) with thin white joints between, round tiles along its top"""
    pts = [Vector(p) for p in pts]
    n = len(pts)
    def sec(i):
        d = pts[min(i + 1, n - 1)] - pts[max(i - 1, 0)]; d.normalize(); s = d.cross(V(0, 0, 1)).normalized(); return s, s.cross(d).normalized()
    fr = [sec(i) for i in range(n)]
    lh = h / layers
    for L in range(layers):
        z0, z1 = L * lh, (L + 0.78) * lh
        ww = w * (1 - 0.1 * L / layers)
        for sg in (-1, 1):                                          # the tile's edge, then the white seam set back over it
            loft(mb, [[p + s * sg * ww / 2 + u * z0 for p, (s, u) in zip(pts, fr)], [p + s * sg * ww / 2 + u * z1 for p, (s, u) in zip(pts, fr)]], 'tile', tone(0.7, 0.95), tile=0.6, toward=fr[0][0] * sg, smooth=False)
            loft(mb, [[p + s * sg * (ww / 2 - 0.015) + u * z1 for p, (s, u) in zip(pts, fr)], [p + s * sg * (ww / 2 - 0.015) + u * (z0 + lh) for p, (s, u) in zip(pts, fr)]], 'white', tone(0.85, 0.95), tile=0.6, toward=fr[0][0] * sg, smooth=False)
    for e, sg in ((0, -1), (n - 1, 1)):                              # its ends: a plain end tile standing a little proud (망와)
        s, u = fr[e]; p = pts[e]; d = (pts[min(e + 1, n - 1)] - pts[max(e - 1, 0)]).normalized() * sg
        q = [p - s * w / 2, p + s * w / 2, p + s * w / 2 + u * h, p - s * w / 2 + u * h]
        hexa(mb, [q[0], q[1], q[1] + d * 0.04, q[0] + d * 0.04, q[3], q[2], q[2] + d * 0.04, q[3] + d * 0.04], 'tile', tone(0.7, 0.8), tile=0.6)
        c = p + u * (h + cap * 0.7) + d * 0.045
        disc = [c + (s * math.cos(a) + u * math.sin(a)) * (cap * 1.45) for a in (math.pi * m / 6 for m in range(7))]
        disc = [c - s * cap * 1.45 - u * cap * 0.8] + disc[::-1] + [c + s * cap * 1.45 - u * cap * 0.8]
        back = [x - d * 0.05 for x in disc]
        mb.add(disc, [(0.5, 0.5)] * len(disc), 'tile', tone(0.8, 0.9), out=d); mb.add(back[::-1], [(0.5, 0.5)] * len(disc), 'tile', tone(0.6, 0.7), out=-d)
        for a, b in zip(range(len(disc) - 1), range(1, len(disc))): mb.add([disc[a], disc[b], back[b], back[a]], [(0, 0), (0.1, 0), (0.1, 0.1), (0, 0.1)], 'tile', tone(0.7, 0.8), out=('from', c))
    for i in range(n - 1):                                          # the round tiles along the top
        rows = [[p + s * math.cos(a) * r + u * (h - 0.01 + math.sin(a) * r) for a in (math.pi * m / 5 for m in range(6))] for p, (s, u), r in ((pts[i], fr[i], cap), (pts[i + 1], fr[i + 1], cap * 0.9))]
        loft(mb, rows, 'tile', tone(0.8, 1.12), tile=0.6, toward=(0, 0, 1))

def panel(mb, a, b, z0, z1, th=0.09):
    """a white wall between two posts (plan points), its timber rails"""
    a, b = V(*a, 0), V(*b, 0); d = (b - a).normalized(); n = V(-d.y, d.x, 0)
    c = (a + b) / 2; L = (b - a).length
    rot = Matrix.Rotation(math.atan2(d.y, d.x), 3, 'Z')
    box(mb, (c.x, c.y, (z0 + z1) / 2), (L, th, z1 - z0), 'white', rot=rot, col=tone(0.95, 1.0), tile=1.6)
def rail(mb, a, b, z, h=0.13, th=0.13, c=None):
    beam(mb, V(*a, z), V(*b, z), th, h, 'timber', c or wood())
def upright(mb, x, y, z0, z1, w=0.09, th=0.12, turn=False):
    box(mb, (x, y, (z0 + z1) / 2), ((th, w) if turn else (w, th)) + (z1 - z0,), 'timber', col=wood(), along='z')

def leaf(mb, x0, x1, y, z0, z1, uv, face=-1, axis='x', panel_=0.0, fr=0.055, back=True):
    """a door or window leaf: a timber frame, the latticed paper in it (and a wooden panel at its foot)"""
    def Q(a, zz, o): return V(a, y + o, zz) if axis == 'x' else V(y + o, a, zz)
    c = wood(0.72, 0.86); t = 0.045
    def bar(a0, a1, zz0, zz1):
        p, q = Q(a0, zz0, -t / 2), Q(a1, zz1, t / 2)
        box(mb, (p + q) / 2, (abs(q.x - p.x), abs(q.y - p.y), abs(q.z - p.z)), 'timber', col=c)
    bar(x0, x0 + fr, z0, z1); bar(x1 - fr, x1, z0, z1); bar(x0 + fr, x1 - fr, z0, z0 + fr); bar(x0 + fr, x1 - fr, z1 - fr, z1)
    zb = z0 + fr
    if panel_:
        bar(x0 + fr, x1 - fr, zb + panel_, zb + panel_ + 0.04)
        p, q = Q(x0 + fr, zb, -0.012), Q(x1 - fr, zb + panel_, 0.012); box(mb, (p + q) / 2, (abs(q.x - p.x), abs(q.y - p.y), abs(q.z - p.z)), 'timber', col=wood(0.9, 1.0)); zb += panel_ + 0.04
    u0, u1 = (0, 1)
    pts = [Q(x0 + fr, zb, 0), Q(x1 - fr, zb, 0), Q(x1 - fr, z1 - fr, 0), Q(x0 + fr, z1 - fr, 0)]
    mb.add(pts, [uv(0, 0), uv(1, 0), uv(1, 1), uv(0, 1)], 'glass')
def ring_pull(mb, x, y, z):
    box(mb, (x, y, z), (0.035, 0.012, 0.07), 'stone', col=PAINT('3a3530'))

def double(mb, xc, w, y, z0, z1, uv, panel_=0.0, axis='x', frame_=True):
    """two leaves in their frame"""
    if frame_:
        for s in (-1, 1): upright(mb, *((xc + s * (w / 2 + 0.045), y) if axis == 'x' else (y, xc + s * (w / 2 + 0.045))), z0 - 0.05, z1 + 0.05, turn=axis != 'x')
        for zz in (z0 - 0.05, z1 + 0.05):
            a, b = ((xc - w / 2 - 0.09, y), (xc + w / 2 + 0.09, y)) if axis == 'x' else ((y, xc - w / 2 - 0.09), (y, xc + w / 2 + 0.09))
            rail(mb, a, b, zz, 0.09, 0.14)
    leaf(mb, xc - w / 2, xc - 0.004, y, z0, z1, uv, axis=axis, panel_=panel_)
    leaf(mb, xc + 0.004, xc + w / 2, y, z0, z1, uv, axis=axis, panel_=panel_)

def slab(mb, x0, x1, y0, y1, z0, z1, m='granite', col=None, tile=1.1):
    box(mb, ((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (x1 - x0, y1 - y0, z1 - z0), m, col=col or tone(0.88, 1.06), tile=tile, along='x' if x1 - x0 > y1 - y0 else 'y')

# ================================================================ tier 1
PX, PY0, PY1 = 4.86, -2.86 + YS, 2.72 + YS        # the platform's half length, its front and back edges
def platform(mb, x0, x1, y0, y1, top, deep, course=0.0):
    """a platform faced in long dressed stones, a paving of flags inside"""
    slab(mb, x0 + 0.1, x1 - 0.1, y0 + 0.1, y1 - 0.1, top - 0.1, top - 0.015, 'granite', col=(0.8, 0.77, 0.7))
    for (ax, ay, bx, by) in ((x0, y0, x1, y0), (x0, y1, x1, y1), (x0, y0 + 0.31, x0, y1 - 0.31), (x1, y0 + 0.31, x1, y1 - 0.31)):
        L = math.hypot(bx - ax, by - ay); hor = abs(bx - ax) > 0.1
        z1, r = top, 0
        while z1 > -deep:
            h = 0.3 if r else top + 0.06; z0 = z1 - h
            t = 0.0
            while t < L - 0.02:
                w = min(rng.uniform(0.7, 1.35), L - t)
                if L - t - w < 0.3: w = L - t
                g = 0.008
                inx = 0.32 if r == 0 else 0.3
                if hor: q = (ax + t + g, ax + t + w - g, ay if ay == y0 else ay - inx, ay + inx if ay == y0 else ay)
                else: q = (ax if ax == x0 else ax - inx, ax + inx if ax == x0 else ax, ay + t + g, ay + t + w - g)
                slab(mb, *q, z0 + 0.008, z1)
                t += w
            z1 = z0; r += 1
            if r > 4: break
def t1_stones():
    mb = MB(); platform(mb, -PX, PX, PY0, PY1, GZ, 1.3); node('T1S1_a_platform', mb)
    mb = MB()
    for x in XC:
        for y in (YF, YW, YB):
            s = 0.19
            q = [V(x + a * s, y + b * s, GZ - 0.02) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [V(x + a * s * 0.76, y + b * s * 0.76, GZ + 0.2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            hexa(mb, q, 'granite', tone(0.92, 1.05), tile=0.8)
    node('T1S1_b_footings', mb)
    mb = MB()
    slab(mb, 0.3, 1.8, YF - 0.62, YF - 0.2, GZ - 0.01, GZ + 0.17); slab(mb, -1.75, -0.35, YF - 0.6, YF - 0.2, GZ - 0.01, GZ + 0.17)
    # the steps up to the platform
    slab(mb, 0.15, 1.95, PY0 - 0.34, PY0 + 0.02, -1.0, 0.14)
    node('T1S1_c_steps', mb)
def t1_frame():
    for i, y in enumerate((YF, YW, YB)):
        mb = MB()
        for x in XC:
            box(mb, (x, y, (GZ + 0.2 + PT) / 2), (P, P, PT - GZ - 0.2), 'timber', col=wood(0.9, 1.05), along='z', tile=1.0)
        node(f'T1S2_a_posts{i}', mb)
    mb = MB()
    for y in (YF, YB):                                                  # lintel (창방), the runner on it, the round purlin (도리)
        beam(mb, (-4.35, y, PT - 0.08), (4.35, y, PT - 0.08), 0.13, 0.2, 'timber', wood())
        beam(mb, (-4.4, y, PT + 0.08), (4.4, y, PT + 0.08), 0.09, 0.12, 'timber', wood())
        tube(mb, [(-4.62, y, PT + 0.24), (4.62, y, PT + 0.24)], 0.115, 'timber', seg=10, col=wood(), caps=True)
    beam(mb, (-4.2, YW, PT - 0.06), (4.2, YW, PT - 0.06), 0.13, 0.2, 'timber', wood())
    for x in (-4.2, 4.2):
        beam(mb, (x, YF - 0.12, PT - 0.08), (x, YB + 0.12, PT - 0.08), 0.13, 0.2, 'timber', wood())
        tube(mb, [(x, YF - 0.42, PT + 0.24), (x, YB + 0.42, PT + 0.24)], 0.115, 'timber', seg=10, col=wood(), caps=True)
    node('T1S2_b_lintels', mb)
    mb = MB()
    ym = YS
    for x in (-2.1, 0.0, 2.1):                                          # the great beams (대들보), a little humped, and what stands on them
        pts = [V(x, YF - 0.2 + (YB - YF + 0.4) * i / 6, PT + 0.16 + 0.1 * math.sin(math.pi * i / 6)) for i in range(7)]
        for a, b in zip(pts[:-1], pts[1:]): beam(mb, a, b, 0.24, 0.3, 'timber', (1.0, 0.97, 0.92))
        for yy in (-0.95, 0.95): box(mb, (x, ym + yy, PT + 0.52), (0.2, 0.32, 0.5), 'timber', col=wood(), along='z')
        beam(mb, (x, ym - 1.15, PT + 0.86), (x, ym + 1.15, PT + 0.86), 0.2, 0.24, 'timber', wood())
        q = [V(x - 0.07, ym - 0.34, PT + 0.96), V(x + 0.07, ym - 0.34, PT + 0.96), V(x + 0.07, ym + 0.34, PT + 0.96), V(x - 0.07, ym + 0.34, PT + 0.96)]
        hexa(mb, q + [p + V(0, (0.2 if p.y < ym else -0.2), 0.62) for p in q], 'timber', wood())
    for yy, z in ((-0.95, PT + 1.02), (0.95, PT + 1.02), (0, PT + 1.68)): tube(mb, [(-3.6, ym + yy, z), (3.6, ym + yy, z)], 0.1, 'timber', seg=8, col=wood(), caps=True)
    node('T1S2_c_greatbeams', mb)

A, B = 4.2 + EAVE, 2.1 + EAVE
RZ = PT + 0.24 + 0.115 + 0.23 - 0.42 * EAVE - 0.083 * EAVE ** 2   # the bed's height at the eave, so the rafters rest on the purlin
MAIN = Roof(0, YS, A, B, RZ, 3.62)
def t1_rafters():
    hall = lambda al: B - 0.05 if -2.1 < al < 0.0 else EAVE + 0.5
    hallb = lambda al: B - 0.05 if 0.0 < al < 2.1 else EAVE + 0.5     # (the back slope counts the other way)
    for side, nm, deep in ((0, 'front', hall), (2, 'back', hallb), (1, 'right', None), (3, 'left', None)):
        sh, rf = MB(), MB(); under(MAIN, side, sh, rf, EAVE, EAVE + 0.5, deep=deep); node(f'T1S3_a_rafters_{nm}', rf); node(f'T1S3_b_soffit_{nm}', sh)
    mb = MB(); hips(MAIN, mb); node('T1S3_a_hips', mb)
def wall_line(mb, a, b, z0, z1, rails=()):
    panel(mb, a, b, z0, z1)
    for z in rails: rail(mb, a, b, z)
def t1_walls():
    TOP = PT - 0.16; LO = GZ + 0.12
    R = (FZ + 0.0, TOP - 0.02)
    # the rooms' fronts: under the floor a low wall, then the rails; the openings are framed by their doors (S5)
    mb = MB()
    for x0, x1, xc, w, zb, zt in ((0, 2.1, 1.05, 1.3, FZ + 0.12, 2.36), (2.1, 4.2, 3.15, 1.24, 1.12, 2.3), (-4.2, -2.1, -3.15, 1.24, 1.12, 2.3)):
        y = YW
        panel(mb, (x0, y), (xc - w / 2 - 0.06, y), LO, TOP); panel(mb, (xc + w / 2 + 0.06, y), (x1, y), LO, TOP)
        panel(mb, (xc - w / 2 - 0.06, y), (xc + w / 2 + 0.06, y), zt + 0.05, TOP); panel(mb, (xc - w / 2 - 0.06, y), (xc + w / 2 + 0.06, y), LO, zb - 0.05)
        for z in (FZ + 0.03, TOP - 0.02): rail(mb, (x0, y), (x1, y), z)
        if zb > 1: rail(mb, (x0, y), (x1, y), zb - 0.12)
        for s in (-1, 1):
            rail(mb, (xc + s * (w / 2 + 0.06), y), (x1 if s > 0 else x0, y), 1.62, 0.09, 0.11)
    node('T1S3_c_walls_front', mb)
    mb = MB()
    for x, sg in ((-4.2, -1), (4.2, 1)):                                 # the ends
        wc, w = YS + 0.55, 0.96
        y0, y1 = YW, YB
        panel(mb, (x, y0), (x, wc - w / 2 - 0.06), LO, TOP); panel(mb, (x, wc + w / 2 + 0.06), (x, y1), LO, TOP)
        panel(mb, (x, wc - w / 2 - 0.06), (x, wc + w / 2 + 0.06), LO, 1.2); panel(mb, (x, wc - w / 2 - 0.06), (x, wc + w / 2 + 0.06), 2.12, TOP)
        for z in (FZ + 0.03, 1.1, TOP - 0.02): rail(mb, (x, y0), (x, y1), z)
        rail(mb, (x, y0), (x, wc - w / 2 - 0.06), 1.7, 0.09, 0.11); rail(mb, (x, wc + w / 2 + 0.06), (x, y1), 1.7, 0.09, 0.11)
        # a skirt of brick and tile below (화방벽)
        box(mb, (x + sg * 0.05, (y0 + y1) / 2, (GZ + 0.98) / 2 + 0.03), (0.16, y1 - y0 - P, 0.98 - GZ - 0.06), 'brick', col=tone(0.95, 1.0), tile=0.8, along='z')
        # between the lintel and the rafters
        panel(mb, (x, YF), (x, YB), PT + 0.02, PT + 0.2, 0.07)
    node('T1S3_d_walls_ends', mb)
    mb = MB()
    y = YB
    for x0, x1 in ((-4.2, -2.1), (0, 2.1), (2.1, 4.2)):
        xc, w = (x0 + x1) / 2, 0.96
        panel(mb, (x0, y), (xc - w / 2 - 0.06, y), LO, TOP); panel(mb, (xc + w / 2 + 0.06, y), (x1, y), LO, TOP)
        panel(mb, (xc - w / 2 - 0.06, y), (xc + w / 2 + 0.06, y), LO, 1.2); panel(mb, (xc - w / 2 - 0.06, y), (xc + w / 2 + 0.06, y), 2.12, TOP)
        for z in (FZ + 0.03, 1.1, TOP - 0.02): rail(mb, (x0, y), (x1, y), z)
        rail(mb, (x0, y), (xc - w / 2 - 0.06, y), 1.7, 0.09, 0.11); rail(mb, (xc + w / 2 + 0.06, y), (x1, y), 1.7, 0.09, 0.11)
        box(mb, (xc, y + 0.05, (GZ + 0.98) / 2 + 0.03), (x1 - x0 - P, 0.16, 0.98 - GZ - 0.06), 'brick', col=tone(0.95, 1.0), tile=0.8, along='z')
    # the hall's back: boarded doors in the middle, board walls (골판벽)
    x0, x1 = -2.1, 0.0
    for z in (FZ + 0.03, TOP - 0.02): rail(mb, (x0, y), (x1, y), z)
    k = 8
    for i in range(k): box(mb, (x0 + 0.1 + (i + 0.5) * (2.1 - 0.2) / k, y, (FZ + TOP) / 2), ((2.1 - 0.2) / k + 0.004, 0.05, TOP - FZ - 0.1), 'timber', col=tone(0.85, 1.05, 0.02), along='z', tile=1.4)
    for xx in (-1.62, -1.05, -0.48): upright(mb, xx, y - 0.03, FZ + 0.08, TOP - 0.08, 0.07, 0.09)
    rail(mb, (x0, y - 0.02), (x1, y - 0.02), 1.6, 0.07, 0.08)
    node('T1S3_e_walls_back', mb)
    mb = MB()
    for x in (-2.1, 0.0):                                                # the hall's sides, up into the roof
        panel(mb, (x, YW), (x, YB), LO, TOP)
        for z in (FZ + 0.03, 1.62, TOP - 0.02): rail(mb, (x, YW), (x, YB), z)
        q = [V(x - 0.04, YF, PT + 0.1), V(x + 0.04, YF, PT + 0.1), V(x + 0.04, YB, PT + 0.1), V(x - 0.04, YB, PT + 0.1)]
        for sg in (-1, 1):
            ya = YS + sg * 1.95
            pts = [V(x, ya, PT + 0.26), V(x, YS, PT + 0.26), V(x, YS, PT + 1.72), V(x, YS + sg * 0.95, PT + 1.0)]
            for o in (-0.035, 0.035): mb.add([p + V(o, 0, 0) for p in pts], [(p.y, p.z) for p in pts], 'white', tone(0.92, 1.0), out=(o, 0, 0))
    node('T1S3_f_walls_hall', mb)
def gable(mb, roof, sg):
    """the gable end between the side slope and the ridge (합각): boards, a white face, the ㅅ of its bargeboards"""
    tg = roof.a - roof.g; x = sg * roof.g + roof.cx
    side = 0
    base = tg - 0.02
    pts = []
    n = 9
    for i in range(n + 1): t = base + (roof.b - base) * i / n; p = roof.at(0, sg * roof.g, t, -0.1); pts.append((p.y, p.z))
    prof = pts + [(2 * roof.cy - y, z) for y, z in pts[::-1][1:]]
    zb = min(z for _, z in prof) - 0.1
    for (y0, z0), (y1, z1) in zip(prof[:-1], prof[1:]):
        mb.add([V(x, y0, zb), V(x, y1, zb), V(x, y1, z1), V(x, y0, z0)], [(y0, zb), (y1, zb), (y1, z1), (y0, z0)], 'brick', tone(0.9, 1.0), out=(sg, 0, 0))
    # a pattern of round tile ends on the grey brick, a circle in the middle
    c = V(x + sg * 0.012, roof.cy, zb + (max(z for _, z in prof) - zb) * 0.42)
    for r, col in ((0.24, (0.95, 0.93, 0.88)), (0.19, (0.42, 0.42, 0.42)), (0.12, (0.95, 0.93, 0.88)), (0.075, (0.42, 0.42, 0.42))):
        mb.add([c + V(0, math.cos(a) * r, math.sin(a) * r) for a in (math.tau * m / 16 for m in range(16))], [(0.5, 0.5)] * 16, 'white', col, out=(sg, 0, 0)); c = c + V(sg * 0.004, 0, 0)
    # bargeboards under the roof's overhang
    for s2 in (0, 2):
        k = 7; al = roof.g + roof.over - 0.03
        P_ = [roof.at(s2, (sg if s2 == 0 else -sg) * al, base - 0.12 + (roof.b - base + 0.12) * i / k, -0.05) for i in range(k + 1)]
        for a, b in zip(P_[:-1], P_[1:]): beam(mb, a - V(0, 0, 0.13), b - V(0, 0, 0.13), 0.045, 0.26, 'timber', (0.84, 0.8, 0.76), up=(0, 0, 1))
        # and the underside of that overhang
        loft(mb, [[roof.at(s2, (sg if s2 == 0 else -sg) * q, base + (roof.b - base) * i / k, -0.09) for q in (roof.g - 0.05, al)] for i in range(k + 1)], 'white', (0.85, 0.83, 0.78), toward=(0, 0, -1))
def ridges(roof, mb, main=True):
    if main:
        n = 14; go = roof.go - 0.02
        ridge(mb, [roof.at(0, -go + 2 * go * i / n, roof.b, 0.0) for i in range(n + 1)], 0.24, 0.34, 5)
        for sg in (-1, 1):
            for s2 in (0, 2):
                al = (sg if s2 == 0 else -sg) * (roof.go - 0.14); tg = roof.a - roof.go
                k = 7                                                    # down the gable's edge (내림마루)
                ridge(mb, [roof.at(s2, al, roof.b - 0.12 + (tg + 0.06 - roof.b + 0.12) * i / k, 0.02) for i in range(k + 1)], 0.18, 0.19, 3, 0.07)
                k = 7; T = roof.a - roof.go                              # and on out along the hip (추녀마루)
                sd = 1 if s2 == 0 else -1
                ridge(mb, [roof.at(s2, sg * sd * (roof.a - t), t, 0.03) for t in (T + (0.16 - T) * i / k for i in range(k + 1))], 0.18, 0.16, 3, 0.07)
    else:
        for sg in (-1, 1):
            for s2 in (0, 2):
                k = 6
                ridge(mb, [roof.at(s2, sg * (roof.a - t), t, 0.03) for t in (roof.a - 0.1 + (0.14 - roof.a + 0.1) * i / k for i in range(k + 1))], 0.15, 0.13, 2, 0.06)
def t1_tiles():
    for side, nm in ((0, 'front'), (1, 'right'), (2, 'back'), (3, 'left')):
        bed, tp, en = MB(), MB(), MB(); tiles(MAIN, side, bed, tp, en)
        node(f'T1S4_{"abab"[side]}_bed_{nm}', bed); node(f'T1S4_{"cdcd"[side]}_round_{nm}', tp); node(f'T1S4_{"cdcd"[side]}_plugs_{nm}', en)
    mb = MB()
    for sg in (-1, 1): gable(mb, MAIN, sg)
    node('T1S4_b_gables', mb)
    mb = MB(); ridges(MAIN, mb); node('T1S4_e_ridges', mb)
def maru(mb, x0, x1, y0, y1, z, edge=True):
    """a framed floor (우물마루): long joists, short boards between them"""
    n = max(1, round((x1 - x0) / 0.7)); w = (x1 - x0) / n
    for i in range(n):
        a = x0 + i * w
        slab(mb, a, a + 0.1, y0, y1, z - 0.1, z, 'timber', col=wood(0.95, 1.05))
        k = max(1, round((y1 - y0) / 0.24)); d = (y1 - y0) / k
        for j in range(k): slab(mb, a + 0.1, a + w, y0 + j * d + 0.003, y0 + (j + 1) * d - 0.003, z - 0.05, z - 0.004, 'timber', col=tone(0.95, 1.18, 0.03))
    if edge: beam(mb, (x0 - 0.03, y0 - 0.02, z - 0.08), (x1 + 0.03, y0 - 0.02, z - 0.08), 0.09, 0.2, 'timber', wood(0.92, 1.0))
def t1_floor():
    mb = MB(); maru(mb, -4.2, 4.2, YF - 0.02, YW, FZ); node('T1S5_a_veranda', mb)
    mb = MB(); maru(mb, -2.1, 0.0, YW, YB, FZ, False); node('T1S5_b_hall', mb)
    mb = MB(); double(mb, 1.05, 1.3, YW - 0.02, FZ + 0.12, 2.36, D_UV, 0.26); ring_pull(mb, 1.01, YW - 0.055, 1.5); ring_pull(mb, 1.09, YW - 0.055, 1.5); node('T1S5_c_door', mb)
    mb = MB()
    for xc in (3.15, -3.15): double(mb, xc, 1.24, YW - 0.02, 1.12, 2.3, W_UV)
    node('T1S5_d_windows', mb)
    mb = MB()
    for x in (-4.2, 4.2): double(mb, YS + 0.55, 0.96, x, 1.25, 2.07, W_UV, axis='y')
    for xc in (-3.15, 1.05, 3.15): double(mb, xc, 0.96, YB, 1.25, 2.07, W_UV)
    node('T1S5_e_sidewindows', mb)
    mb = MB()
    for x, y0, y1 in ((-2.1, 0.55, 1.35), (0.0, 0.55, 1.35)):           # the rooms' doors onto the hall
        for sg in ((1,) if x < -1 else (-1,)): double(mb, YS + 0.6, 0.9, x + sg * 0.06, FZ + 0.12, 2.3, D_UV, 0.24, axis='y')
    node('T1S5_f_halldoors', mb)

# ================================================================ tier 2
def nangan(mb, pts, z, h=0.4, close=False, cross=True):
    """a low railing on curved stiles (계자난간), its round handrail"""
    pts = [V(*p, 0) for p in pts]
    for a, b in zip(pts[:-1], pts[1:]):
        d = b - a; L = d.length; d.normalize(); n = V(d.y, -d.x, 0)
        k = max(1, round(L / 0.62))
        for i in range(k + 1):
            p = a + d * (L * i / k)
            for (o0, z0), (o1, z1) in (((0.0, -0.12), (0.03, 0.1)), ((0.03, 0.1), (0.1, h - 0.03))):
                beam(mb, p + n * o0 + V(0, 0, z + z0), p + n * o1 + V(0, 0, z + z1), 0.06, 0.08, 'timber', wood(0.75, 0.9), up=d)
        for o, zz, w, hh in ((0.02, 0.05, 0.05, 0.07), (0.05, 0.21, 0.04, 0.05)): beam(mb, a + n * o + V(0, 0, z + zz), b + n * o + V(0, 0, z + zz), w, hh, 'timber', wood(0.78, 0.92))
        beam(mb, a + n * 0.03 + V(0, 0, z + 0.13), b + n * 0.03 + V(0, 0, z + 0.13), 0.02, 0.12, 'timber', wood(0.95, 1.05))
        tube(mb, [a - d * 0.08 + n * 0.11 + V(0, 0, z + h), b + d * 0.08 + n * 0.11 + V(0, 0, z + h)], 0.035, 'timber', seg=8, col=wood(), caps=True)
def t2_rail():
    mb = MB(); nangan(mb, [(2.1, YF - 0.02), (4.2, YF - 0.02)], FZ); node('T2S1_a_rail_right', mb)
    mb = MB(); nangan(mb, [(-4.2, YF - 0.02), (-2.1, YF - 0.02)], FZ); node('T2S1_b_rail_left', mb)
    mb = MB(); nangan(mb, [(-4.22, YW), (-4.22, YF)], FZ); nangan(mb, [(4.22, YF), (4.22, YW)], FZ); node('T2S1_c_rail_ends', mb)
CHX, CHY = 4.55, 2.1 + YS + 0.95
def t2_chimney():
    mb = MB(); slab(mb, CHX - 0.46, CHX + 0.46, CHY - 0.46, CHY + 0.46, -1.2, 0.2); node('T2S2_a_foot', mb)
    mb = MB()
    for k in range(3):
        w = 0.62 - 0.02 * k
        box(mb, (CHX, CHY, 0.2 + 0.7 * (k + 0.5)), (w, w, 0.7), 'brick', col=tone(0.95, 1.05), tile=0.8, along='z')
        box(mb, (CHX, CHY, 0.2 + 0.7 * (k + 1) - 0.03), (w + 0.05, w + 0.05, 0.06), 'tile', col=tone(0.7, 0.8), tile=0.7)
    node('T2S2_b_stack', mb)
    mb = MB(); z = 2.3
    R2 = Roof(CHX, CHY, 0.5, 0.5, z, None, lift=0.07, push=0.02, reach=0.45, k=(0.45, 0.2))
    for s in range(4):
        loft(mb, [[R2.at(s, -0.5 + 1.0 * i / 6 if j == 0 else (-0.5 + 1.0 * i / 6) * (1 - j / 3 * 0.98), 0.5 * j / 3 * 0.98) for i in range(7)] for j in range(4)], 'tile', tone(0.75, 0.9), tile=0.6, toward=(0, 0, 1))
        for i in range(4):
            al = -0.375 + 0.25 * i; T = 0.5 - abs(al)
            tube(mb, [R2.at(s, al, T * j / 2, 0.02) for j in range(3)], 0.035, 'tile', seg=6, col=tone(0.85, 1.05))
    slab(mb, CHX - 0.45, CHX + 0.45, CHY - 0.45, CHY + 0.45, z - 0.06, z + 0.03, 'tile', col=(0.6, 0.6, 0.6))
    lathe(mb, (CHX, CHY, z + 0.2), [(0.09, 0), (0.13, 0.1), (0.13, 0.22), (0.08, 0.3), (0.05, 0.3)], 'stone', 10, PAINT('4a3a30'))   # the clay pot on it (연가)
    node('T2S2_c_cap', mb)
def t2_doors():
    # the hall's four-leaf doors, swung up and hung level from the rafters on iron hooks (들어열개): the hall stays open
    for i, x0 in enumerate((-2.0, -1.03)):
        mb = MB(); w = 0.93; y0, L, z = YF + 0.14, 1.5, 2.56
        c = wood(0.75, 0.86)
        for y in (0, 0.05): pass
        for k in range(2):
            zz = z + k * 0.06
            for a, b in (((x0, y0), (x0, y0 + L)), ((x0 + w, y0), (x0 + w, y0 + L)), ((x0, y0), (x0 + w, y0)), ((x0, y0 + L), (x0 + w, y0 + L))): beam(mb, V(*a, zz), V(*b, zz), 0.055, 0.045, 'timber', c)
        q = [V(x0, y0, z - 0.004), V(x0 + w, y0, z - 0.004), V(x0 + w, y0 + L, z - 0.004), V(x0, y0 + L, z - 0.004)]
        mb.add(q, [D_UV(0, 0), D_UV(1, 0), D_UV(1, 1), D_UV(0, 1)], 'glass')
        for x in (x0 + 0.1, x0 + w - 0.1): tube(mb, [(x, y0 + L - 0.05, z), (x, y0 + L - 0.05, z + 0.62)], 0.012, 'stone', seg=5, col=PAINT('2c2a28'))
        node(f'T2S3_{"ab"[i]}_hangdoor', mb)
    mb = MB(); rail(mb, (-2.0, YF), (-0.1, YF), 2.44, 0.09, 0.1); node('T2S3_c_head', mb)
def lantern(mb, x, y, z):
    """a silk lantern, red over blue (청사초롱), on its cord"""
    tube(mb, [(x, y, z + 0.62), (x, y, z + 0.34)], 0.008, 'stone', seg=4, col=PAINT('3a2a20'))
    lathe(mb, (x, y, z), [(0.075, 0.0), (0.1, 0.02), (0.105, 0.15)], 'glass', 10, uvs=SILK['blue']); lathe(mb, (x, y, z), [(0.105, 0.15), (0.1, 0.3), (0.075, 0.33)], 'glass', 10, uvs=SILK['red'])
    lathe(mb, (x, y, z), [(0.0, 0.33), (0.085, 0.33), (0.085, 0.35), (0.0, 0.36)], 'stone', 10, PAINT('3a2a20')); lathe(mb, (x, y, z), [(0.0, -0.02), (0.08, -0.02), (0.08, 0.0)], 'stone', 10, PAINT('3a2a20'))
    tube(mb, [(x, y, z - 0.02), (x, y, z - 0.2)], 0.012, 'stone', seg=5, col=PAINT('b03330'))
def t2_lanterns():
    mb = MB()
    for x in (0.0, 2.1): lantern(mb, x, YF - 0.3, 1.92)
    node('T2S4_a_lanterns', mb)
    mb = MB()
    for x in (-2.1, -4.2): lantern(mb, x, YF - 0.3, 1.92)
    node('T2S4_b_lanterns', mb)
    mb = MB()                                                            # the wind bell at the eave's corner (풍경), its fish
    p = MAIN.at(0, A - 0.08, 0.08, -0.26)
    tube(mb, [p, p - V(0, 0, 0.12)], 0.006, 'stone', seg=4, col=PAINT('4a4038'))
    lathe(mb, p - V(0, 0, 0.27), [(0.06, 0), (0.05, 0.06), (0.035, 0.12), (0, 0.15)], 'stone', 8, PAINT('6e7f62'))
    box(mb, p - V(0, 0, 0.38), (0.1, 0.008, 0.045), 'stone', col=PAINT('6e7f62'))
    # a name board over the hall, plain dark wood in a pale frame
    box(mb, (-1.05, YF - 0.1, 2.72), (0.9, 0.035, 0.3), 'timber', col=(0.45, 0.42, 0.4)); 
    for z in (2.56, 2.88): beam(mb, (-1.53, YF - 0.12, z), (-0.57, YF - 0.12, z), 0.05, 0.035, 'timber', wood(1.1, 1.2))
    for x in (-1.51, -0.59): box(mb, (x, YF - 0.12, 2.72), (0.035, 0.05, 0.32), 'timber', col=wood(1.1, 1.2), along='z')
    node('T2S4_c_bell', mb)
JX, JY = -5.55, 1.9
def jar(mb, x, y, z, s):
    lathe(mb, (x, y, z), [(0.0, 0.0), (0.19 * s, 0.0), (0.27 * s, 0.18 * s), (0.31 * s, 0.36 * s), (0.27 * s, 0.54 * s), (0.2 * s, 0.62 * s), (0.215 * s, 0.655 * s)], 'stone', 14, tuple(c * rng.uniform(0.8, 1.15) for c in PAINT('553222')))
    lathe(mb, (x, y, z), [(0.225 * s, 0.645 * s), (0.215 * s, 0.68 * s), (0.09 * s, 0.73 * s), (0.05 * s, 0.77 * s), (0.0, 0.775 * s)], 'stone', 14, tuple(c * rng.uniform(0.75, 1.0) for c in PAINT('48291c')))
def t2_jars():
    mb = MB(); platform(mb, JX - 0.62, JX + 0.42, JY - 1.25, JY + 1.25, 0.2, 0.7); node('T2S5_a_terrace', mb)
    mb = MB()
    for y, s in ((-0.95, 1.05), (-0.25, 1.2), (0.5, 1.1), (1.0, 0.75)): jar(mb, JX - 0.3, JY + y, 0.19, s)
    node('T2S5_b_jars', mb)
    mb = MB()
    for y, s in ((-0.75, 0.72), (-0.2, 0.62), (0.25, 0.75), (0.75, 0.55)): jar(mb, JX + 0.18, JY + y, 0.19, s)
    node('T2S5_c_jars', mb)

# ================================================================ tier 3: the pavilion, the wall, the garden
QX, QY, QH = -3.35, -3.75, 0.86        # the pavilion's middle, half its posts' square
QF = 0.56
QR = Roof(QX, QY, QH + 0.62, QH + 0.62, 2.62, None, lift=0.19, push=0.08, reach=1.45, k=(0.5, 0.16))
def t3_pav():
    mb = MB(); platform(mb, QX - QH - 0.36, QX + QH + 0.36, QY - QH - 0.36, QY + QH + 0.36, 0.14, 1.0); node('T3S1_a_stones', mb)
    mb = MB()
    for sx in (-1, 1):
        for sy in (-1, 1):
            hexa(mb, [V(QX + sx * QH + a * 0.15, QY + sy * QH + b * 0.15, 0.12) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))] + [V(QX + sx * QH + a * 0.11, QY + sy * QH + b * 0.11, 0.3) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 'granite', tone(0.95, 1.05))
            tube(mb, [(QX + sx * QH, QY + sy * QH, 0.3), (QX + sx * QH, QY + sy * QH, 2.6)], [0.085, 0.078], 'timber', seg=10, col=wood())
    node('T3S1_b_posts', mb)
    mb = MB()
    for s in (-1, 1):
        beam(mb, (QX - QH - 0.2, QY + s * QH, 2.5), (QX + QH + 0.2, QY + s * QH, 2.5), 0.11, 0.17, 'timber', wood()); beam(mb, (QX + s * QH, QY - QH - 0.2, 2.5), (QX + s * QH, QY + QH + 0.2, 2.5), 0.11, 0.17, 'timber', wood())
        tube(mb, [(QX - QH - 0.24, QY + s * QH, 2.66), (QX + QH + 0.24, QY + s * QH, 2.66)], 0.08, 'timber', seg=8, col=wood(), caps=True); tube(mb, [(QX + s * QH, QY - QH - 0.24, 2.66), (QX + s * QH, QY + QH + 0.24, 2.66)], 0.08, 'timber', seg=8, col=wood(), caps=True)
        for t in (-1, 1): beam(mb, (QX + s * QH, QY + t * QH, 2.32), (QX + s * (QH - 0.26), QY + t * QH, 2.42), 0.05, 0.12, 'timber', wood(0.8, 0.9)); beam(mb, (QX + s * QH, QY + t * QH, 2.32), (QX + s * QH, QY + t * (QH - 0.26), 2.42), 0.05, 0.12, 'timber', wood(0.8, 0.9))
    node('T3S1_c_beams', mb)
    mb = MB(); maru(mb, QX - QH - 0.08, QX + QH + 0.08, QY - QH - 0.08, QY + QH + 0.08, QF); 
    for y in (QY + QH + 0.1,): beam(mb, (QX - QH - 0.1, y, QF - 0.08), (QX + QH + 0.1, y, QF - 0.08), 0.09, 0.2, 'timber', wood(0.92, 1.0))
    slab(mb, QX + QH + 0.12, QX + QH + 0.46, QY - 0.4, QY + 0.4, 0.13, 0.34); node('T3S2_a_floor', mb)
    mb = MB(); q = QH + 0.06
    nangan(mb, [(QX - q, QY + q), (QX - q, QY - q)], QF, 0.36); nangan(mb, [(QX - q, QY - q), (QX + q, QY - q)], QF, 0.36); node('T3S2_b_rail', mb)
    mb = MB(); nangan(mb, [(QX + q, QY + q), (QX - q, QY + q)], QF, 0.36); node('T3S2_c_rail', mb)
    sh, rf = MB(), MB()
    for s in range(4): under(QR, s, sh, rf, 0.62, 0.62 + 0.4, fan=0.45)
    hips(QR, rf); node('T3S3_a_rafters', rf); node('T3S3_b_soffit', sh)
    bed, tp, en = MB(), MB(), MB()
    for s in range(4): tiles(QR, s, bed, tp, en)
    node('T3S3_c_bed', bed); node('T3S3_d_round', tp); node('T3S3_d_plugs', en)
    mb = MB(); ridges(QR, mb, False)
    ztop = QR.at(0, 0, QR.b).z
    lathe(mb, (QX, QY, ztop - 0.04), [(0.22, 0), (0.2, 0.1), (0.12, 0.14), (0.15, 0.22), (0.17, 0.3), (0.12, 0.4), (0.05, 0.46), (0.045, 0.52), (0, 0.6)], 'tile', 12, tone(0.75, 0.85), tile=0.6)   # the finial (절병통)
    node('T3S3_e_ridges', mb)
def wall_run(mb, a, b, z0=-0.7, h=1.12):
    """a garden wall: stones in white mortar, a little tiled roof along its top"""
    a, b = V(*a, 0), V(*b, 0); d = b - a; L = d.length; d.normalize(); n = V(-d.y, d.x, 0); rot = Matrix.Rotation(math.atan2(d.y, d.x), 3, 'Z')
    c = (a + b) / 2
    box(mb, c + V(0, 0, (z0 + h) / 2), (L, 0.26, h - z0), 'white', rot=rot, col=(0.9, 0.86, 0.78), tile=1.4)
    for sg in (-1, 1):                                                   # the stones showing in it
        for r in range(3):
            t = rng.uniform(0.05, 0.2) + (r % 2) * 0.12
            while t < L - 0.12:
                w = rng.uniform(0.18, 0.34)
                if t + w > L - 0.04: break
                z = 0.08 + r * 0.24
                hh = 0.17
                q = [a + d * (t + w * f) + n * sg * 0.13 + V(0, 0, z + hh * g) for f, g in ((0.1, 0), (0.9, 0), (1, 0.5), (0.88, 1), (0.12, 1), (0, 0.5))]
                o = n * sg * 0.02
                mb.add([p + o for p in q], [(p.x + p.y, p.z) for p in q], 'granite', tone(0.62, 0.95, rng.uniform(-0.02, 0.05)), out=n * sg)
                t += w + 0.035
        for k in range(2): beam(mb, a + n * sg * 0.135 + V(0, 0, 0.86 + k * 0.1), b + n * sg * 0.135 + V(0, 0, 0.86 + k * 0.1), 0.02, 0.05, 'tile', tone(0.7, 0.85), tile=0.6)
    k = round(L / 0.27)
    for sg in (-1, 1):                                                   # its tiles
        e0, e1 = h + 0.02, h + 0.2
        loft(mb, [[a + n * sg * 0.27 + V(0, 0, e0), b + n * sg * 0.27 + V(0, 0, e0)], [a + V(0, 0, e1), b + V(0, 0, e1)]], 'tile', (0.62, 0.62, 0.62), tile=0.6, toward=(0, 0, 1))
        loft(mb, [[a + n * sg * 0.27 + V(0, 0, e0 - 0.03), b + n * sg * 0.27 + V(0, 0, e0 - 0.03)], [a + n * sg * 0.1 + V(0, 0, e0 - 0.03), b + n * sg * 0.1 + V(0, 0, e0 - 0.03)]], 'timber', (0.7, 0.7, 0.7), toward=(0, 0, -1))
        for i in range(k + 1):
            p = a + d * (0.03 + (L - 0.06) * i / k)
            rows = [[p + n * sg * o + d * math.cos(m) * r + V(0, 0, z + math.sin(m) * r) for m in (math.pi * q / 4 for q in range(5))] for o, z, r in ((0.285, e0, 0.055), (0.0, e1, 0.05))]
            loft(mb, rows, 'tile', tone(0.78, 1.1), tile=0.6, toward=(0, 0, 1))
            mb.add([q + n * sg * 0.003 for q in rows[0]], [(0.5, 0.5)] * 5, 'white', tone(0.92, 1.0), out=n * sg)
    ridge(mb, [a + d * (L * i / 5) + V(0, 0, h + 0.19) for i in range(6)], 0.14, 0.08, 2, 0.06)
def t3_wall():
    mb = MB(); wall_run(mb, (0.15, -5.7), (1.7, -5.55)); node('T3S4_a_wall', mb)
    mb = MB(); wall_run(mb, (3.4, -5.1), (4.75, -4.2)); wall_run(mb, (4.75, -4.2), (5.55, -2.6)); node('T3S4_b_wall', mb)
    # the gate: two posts, a beam, its own small roof (일각문)
    mb = MB(); g0, g1 = V(1.82, -5.52, 0), V(3.28, -5.17, 0); d = (g1 - g0).normalized(); n = V(-d.y, d.x, 0); ang = math.atan2(d.y, d.x)
    for p in (g0, g1): slab(mb, p.x - 0.16, p.x + 0.16, p.y - 0.16, p.y + 0.16, -0.8, 0.12); beam(mb, p + V(0, 0, 0.1), p + V(0, 0, 2.05), 0.17, 0.17, 'timber', wood(), up=(0, 1, 0))
    beam(mb, g0 - d * 0.25 + V(0, 0, 2.05), g1 + d * 0.25 + V(0, 0, 2.05), 0.13, 0.18, 'timber', wood()); beam(mb, g0 + V(0, 0, 1.82), g1 + V(0, 0, 1.82), 0.08, 0.1, 'timber', wood())
    node('T3S4_c_gate', mb)
    mb = MB(); c = (g0 + g1) / 2; L = (g1 - g0).length + 0.9; h = 2.24
    for sg in (-1, 1):
        k = 8; bow = lambda f: 0.1 * abs(2 * f - 1) ** 2.2
        E0 = [c + d * L * (i / k - 0.5) + n * sg * 0.55 + V(0, 0, h + bow(i / k)) for i in range(k + 1)]; E1 = [c + d * L * (i / k - 0.5) + V(0, 0, h + 0.36 + bow(i / k) * 0.6) for i in range(k + 1)]
        loft(mb, [E0, E1], 'tile', (0.62, 0.62, 0.62), tile=0.6, toward=(0, 0, 1)); loft(mb, [[p - V(0, 0, 0.05) for p in E0], [p - V(0, 0, 0.05) for p in E1]], 'white', (0.88, 0.85, 0.78), toward=(0, 0, -1))
        m = round(L / 0.27)
        for i in range(m + 1):
            f = 0.012 + 0.976 * i / m; p, q = c + d * L * (f - 0.5) + n * sg * 0.56 + V(0, 0, h + bow(f)), c + d * L * (f - 0.5) + V(0, 0, h + 0.36 + bow(f) * 0.6)
            rows = [[o + d * math.cos(a) * r + V(0, 0, math.sin(a) * r) for a in (math.pi * j / 4 for j in range(5))] for o, r in ((p, 0.062), (q, 0.055))]
            loft(mb, rows, 'tile', tone(0.78, 1.1), tile=0.6, toward=(0, 0, 1)); mb.add([x + n * sg * 0.003 for x in rows[0]], [(0.5, 0.5)] * 5, 'white', tone(0.92, 1.0), out=n * sg)
            if i % 2 == 0: r0 = p - V(0, 0, 0.09) - n * sg * 0.03; tube(mb, [r0, q - V(0, 0, 0.12)], 0.035, 'timber', seg=5, col=wood())
    ridge(mb, [c + d * (L * 0.98) * (i / 8 - 0.5) + V(0, 0, h + 0.33 + 0.06 * abs(2 * i / 8 - 1) ** 2.2) for i in range(9)], 0.17, 0.15, 3, 0.07)
    node('T3S4_d_gateroof', mb)
def t3_garden():
    # flower steps along the wall (화계), a stone basin on its foot, stepping stones from the gate
    mb = MB(); 
    for i, (x, y) in enumerate(((2.35, -4.75), (2.15, -4.1), (1.8, -3.5), (1.5, -2.9), (1.2, -2.35))): stone(mb, (x, y, 0.0), (0.62, 0.46, 0.12), col=tone(0.85, 1.0), m='granite')
    for i, (x, y) in enumerate(((0.55, -3.3), (-0.15, -3.6), (-0.9, -3.75), (-1.6, -3.78))): stone(mb, (x, y, 0.0), (0.5, 0.42, 0.12), col=tone(0.85, 1.0), m='granite')
    node('T3S5_a_stepping', mb)
    mb = MB()
    slab(mb, 4.15, 5.3, -2.2, -1.95, -0.4, 0.22); slab(mb, 5.1, 5.35, -1.95, 0.2, -0.4, 0.22); 
    node('T3S5_b_bed', mb)
    mb = MB()
    for i in range(34):
        k = i % 3; x, y = (rng.uniform(4.3, 5.0), rng.uniform(-3.2, -2.3)) if i < 16 else (rng.uniform(5.45, 5.75), rng.uniform(-1.8, 0.1))
        h = rng.uniform(0.25, 0.55); tip = V(x + rng.uniform(-0.08, 0.08), y + rng.uniform(-0.08, 0.08), h)
        tube(mb, [(x, y, -0.1), tip], [0.012, 0.007], 'stone', seg=3, col=PAINT('4f7038'))
        for j in range(3):
            a = rng.uniform(0, 6.3); l = rng.uniform(0.1, 0.18); b = V(x, y, h * rng.uniform(0.15, 0.6)); e = b + V(math.cos(a) * l, math.sin(a) * l, 0.05); s = V(-math.sin(a), math.cos(a), 0) * 0.035
            mb.add([b, (b + e) / 2 - s + V(0, 0, 0.03), e, (b + e) / 2 + s + V(0, 0, 0.03)], [(0, 0)] * 4, 'stone', PAINT('5b8040', rng.uniform(0.8, 1.3)))
        c = PAINT(('d8608a', 'f0ead8', 'c23b4c')[k], 1.2)
        n = 6
        for j in range(n):
            a = j / n * math.tau; e = tip + V(math.cos(a) * 0.065, math.sin(a) * 0.065, 0.02); s = V(-math.sin(a), math.cos(a), 0) * 0.036
            mb.add([tip, (tip + e) / 2 - s, e, (tip + e) / 2 + s], [(0, 0)] * 4, 'stone', c)
        lathe(mb, tip, [(0.018, 0.0), (0.0, 0.02)], 'stone', 5, PAINT('e0b040'))
    node('T3S5_c_flowers', mb)
    mb = MB(); lathe(mb, (3.45, -2.75, 0), [(0.3, -0.2), (0.28, 0.1), (0.22, 0.2), (0.3, 0.32), (0.4, 0.42), (0.4, 0.5), (0.33, 0.5), (0.27, 0.42), (0, 0.4)], 'granite', 14, tone(0.95, 1.05), tile=0.9)
    mb.add([V(3.45 + math.cos(a) * 0.3, -2.75 + math.sin(a) * 0.3, 0.46) for a in (math.tau * i / 14 for i in range(14))], [(0, 0)] * 14, 'stone', PAINT('4d6d74')); node('T3S5_d_basin', mb)

t1_stones(); t1_frame(); t1_rafters(); t1_walls(); t1_tiles(); t1_floor()
t2_rail(); t2_chimney(); t2_doors(); t2_lanterns(); t2_jars()
t3_pav(); t3_wall(); t3_garden()

finish('house-hanok.glb', shots=[
    ('t1s2', (8.5, -11.5, 4.4), (0, 0.6, 1.9), 1, 2), ('t1s3', (8.5, -11.5, 4.4), (0, 0.6, 1.9), 1, 3),
    ('t1', (8.5, -11.5, 4.4), (0, 0.6, 2.0), 1, 5), ('t1front', (0.4, -13, 1.9), (0, 0.6, 2.1), 1, 5),
    ('t2', (9.0, -11.0, 5.2), (0, 0.4, 2.0), 2, 5), ('t3', (7.5, -14, 5.4), (0, -0.8, 1.8), 3, 5), ('t3left', (-12, -11.5, 4.6), (-0.5, -0.8, 1.7), 3, 5),
    ('back', (-9.5, 12.0, 5.2), (0, 1.2, 1.9), 3, 5), ('hall', (-0.4, -4.4, 1.75), (-0.8, 1.5, 1.75), 2, 5, 24), ('eave', (6.4, -5.2, 1.8), (3.6, 0.2, 3.0), 2, 5, 30), ('top', (3, -9, 11), (0, 0.4, 2.0), 3, 5)])
