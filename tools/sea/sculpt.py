# The sculptor behind the sea's animals (kinds.py holds each one's anatomy; build.py runs both), a sister of the land
# animals' (tools/animals/sculpt.py). A body is a list of solids melted into one another as a signed distance field:
# lofts (a body drawn by its outline from the side and from above), foils (fins: a drawn outline with a rounded front
# edge and a thin rear one), limbs and arms, masses, hollows cut out. From that one description come
#   · the skin (marching cubes), thinned to three levels of detail;
#   · normals straight from the field, so the lighter ones are shaded like the full sculpt;
#   · a picture of its skin, painted dot by dot at the very spot each dot lies on (rules in kinds.py), with the shade of
#     the creases in it;
#   · what the game's swimming shader wants at each corner (_RIG): how far along a limb it is, that limb's own beat,
#     which kind of limb, and how much it goes with the jaw.
# One unit from nose to tail; nose at -X, back up +Y, z to the side. Only the half with z > 0 is sculpted and painted;
# the other is its mirror, so a picture holds twice the detail.
import io, json, struct, sys, os
import numpy as np
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
from PIL import Image
import xatlas
import importlib.util
_l = importlib.util.spec_from_file_location('landsculpt', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'animals', 'sculpt.py')); land = importlib.util.module_from_spec(_l); _l.loader.exec_module(land)
noise, rotm, ss, axis, mo = land.noise, land.rotm, land.ss, land.axis, land.mo

def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
def mix(a, b, t): t = np.clip(np.asarray(t, float), 0, 1)[..., None]; return a + (b - a) * t
def fbm(p, f, n=4, seed=0):
    r = 0; a = .5
    for i in range(n): r = r + a * noise(p, f * 2 ** i, seed + i); a *= .5
    return r
def cells(p, f, seed=0):
    """distance to the nearest and the next of points strewn one to a cell (f cells to a unit), and which it was: (d1, d2, id)"""
    q = p * f + 500.; i0 = np.floor(q).astype(np.int64); d1 = np.full(p.shape[:-1], 9.); d2 = d1.copy(); who = np.zeros(p.shape[:-1])
    def h(i, j, k, s): n = (i * 374761393 + j * 668265263 + k * 2147483647 + s * 1274126177 + seed * 97) & 0xffffffff; n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff; return ((n ^ (n >> 16)) & 0xffff) / 65535.
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            for c in (-1, 0, 1):
                i = i0[..., 0] + a; j = i0[..., 1] + b; k = i0[..., 2] + c
                c3 = np.stack([i + h(i, j, k, 1), j + h(i, j, k, 2), k + h(i, j, k, 3)], -1); d = np.linalg.norm(q - c3, axis=-1)
                n = d < d1; d2 = np.where(n, d1, np.minimum(d2, d)); who = np.where(n, h(i, j, k, 4), who); d1 = np.where(n, d, d1)
    return d1, d2, who
def curve(rows, c):
    """a smooth line through [x, …] rows (monotone, so it never bulges past them)"""
    from scipy.interpolate import PchipInterpolator
    r = np.array(rows, float); f = PchipInterpolator(r[:, 0], r[:, c]); a, b = r[0, 0], r[-1, 0]
    return lambda x: f(np.clip(x, a, b))
def closed(pts, n=10):
    """a smooth closed outline through the points (a point given twice stays a corner)"""
    p = np.array(pts, float); m = len(p); out = []
    for i in range(m):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % m], p[(i + 2) % m]
        if np.allclose(b, c): continue
        if np.allclose(a, b): a = b - (c - b) * .0001
        if np.allclose(c, d): d = c + (c - b) * .0001
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        ta = np.linalg.norm(b - a) ** .5 + 1e-9; tb = np.linalg.norm(c - b) ** .5 + 1e-9; tc = np.linalg.norm(d - c) ** .5 + 1e-9
        m1 = (c - b) + tb * ((b - a) / ta - (c - a) / (ta + tb)); m2 = (c - b) + tb * ((d - c) / tc - (d - b) / (tb + tc))
        out.append((2 * t ** 3 - 3 * t ** 2 + 1) * b + (t ** 3 - 2 * t ** 2 + t) * m1 + (-2 * t ** 3 + 3 * t ** 2) * c + (t ** 3 - t ** 2) * m2)
    return np.concatenate(out)

class Sea:
    def __init__(s): s.p = []; s.lump = []; s.half = True
    def _add(s, q):
        q.setdefault('rig', None); q.setdefault('jaw', 0.); s.p.append(q); return q
    def limb(s, a, b, ra, rb, k=.02, cut=False, **o):
        a, b = np.array(a, float), np.array(b, float); m = max(ra, rb)
        return s._add(dict(t='rc', c=a, b=b, ra=ra, rb=rb, k=k, cut=cut, lo=np.minimum(a - ra, b - rb), hi=np.maximum(a + ra, b + rb), **o))
    def arm(s, pts, rad, k=.01, n=5, flat=1., **o):
        """a bent, tapering arm through the points; rig counts along it"""
        from scipy.interpolate import CubicSpline
        p = np.array(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d /= d[-1]; f = CubicSpline(d, p); r = np.interp(np.linspace(0, 1, n * (len(p) - 1) + 1), d, rad); t = np.linspace(0, 1, n * (len(p) - 1) + 1); q = f(t)
        lo = (q - r[:, None]).min(0); hi = (q + r[:, None]).max(0)
        return s._add(dict(t='arm', q=q, r=r, tt=t, k=k, cut=False, lo=lo, hi=hi, **o))
    def mass(s, c, r, k=.02, pitch=0., yaw=0., roll=0., cut=False, **o):
        """an ellipsoid; pitch > 0: nose up"""
        c, r = np.array(c, float), np.array(r, float); R = rotm(roll, yaw, pitch); e = np.sqrt(((R * r) ** 2).sum(1))
        return s._add(dict(t='el', c=c, r=r, R=R, k=k, cut=cut, lo=c - e, hi=c + e, **o))
    def loft(s, rows, n=2., k=.02, cut=False, nb=None, **o):
        """a body along x: rows of [x, top, bottom, half width]; n: how boxy (2 an ellipse), nb: below its widest line"""
        r = np.array(rows, float)
        return s._add(dict(t='lo', T=curve(rows, 1), B=curve(rows, 2), W=curve(rows, 3), x0=r[0, 0], x1=r[-1, 0], n=n, nb=nb or n, k=k, cut=cut, lo=np.array([r[0, 0], r[:, 2].min(), -r[:, 3].max()]), hi=np.array([r[-1, 0], r[:, 1].max(), r[:, 3].max()]), **o))
    def foil(s, pts, at, U, V, thick, k=.012, nose=.06, **o):
        """a fin: outline pts [u, v] in the plane through `at` spanned by U (backward) and V (outward); thick: half its
        thickness at the root, thinning to the tip; nose: how far in from the edge it is full (m)"""
        U, V = np.array(U, float), np.array(V, float); U /= np.linalg.norm(U); V -= U * (V @ U); V /= np.linalg.norm(V); at = np.array(at, float); P = closed(pts, 24); P = P[np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-7]]; g = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[P, P[:1]], axis=0), axis=1))]; g_ = np.linspace(0, g[-1], int(g[-1] / .0022), endpoint=False); P = np.stack([np.interp(g_, g, np.r_[P[:, i], P[:1, i]]) for i in (0, 1)], -1); W = np.cross(U, V)
        q = at + P[:, :1] * U + P[:, 1:] * V; vm = P[:, 1].max()
        return s._add(dict(t='fo', P=P, tree=cKDTree(P), at=at, U=U, V=V, N=W, thick=thick, nose=nose, vm=vm, k=k, cut=False, lo=q.min(0) - thick, hi=q.max(0) + thick, **o))
    @staticmethod
    def dist(q, P, along=False):
        """how far from the solid (and, with along, how far along it: 0 at its root … 1 at its tip)"""
        t = q['t']; h = np.zeros(P.shape[:-1])
        if t == 'rc':
            ba = q['b'] - q['c']; pa = P - q['c']; h = np.clip(pa @ ba / (ba @ ba), 0, 1); d = np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (q['ra'] + (q['rb'] - q['ra']) * h)
        elif t == 'arm':
            d = np.full(P.shape[:-1], 9.); S = q['q']
            for i in range(len(S) - 1):
                ba = S[i + 1] - S[i]; pa = P - S[i]; g = np.clip(pa @ ba / (ba @ ba), 0, 1); e = np.linalg.norm(pa - g[..., None] * ba, axis=-1) - (q['r'][i] + (q['r'][i + 1] - q['r'][i]) * g)
                m = e < d; d = np.where(m, e, d); h = np.where(m, q['tt'][i] + (q['tt'][i + 1] - q['tt'][i]) * g, h)
        elif t == 'el':
            v = (P - q['c']) @ q['R']; r = q['r']; k0 = np.linalg.norm(v / r, axis=-1); k1 = np.linalg.norm(v / (r * r), axis=-1); d = np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
        elif t == 'lo':
            x = np.clip(P[..., 0], q['x0'], q['x1']); T, B, W = q['T'](x), q['B'](x), np.maximum(q['W'](x), 1e-4); cy = (T + B) / 2; hy = np.maximum((T - B) / 2, 1e-4); y = P[..., 1] - cy; n = np.where(y >= 0, q['n'], q['nb'])
            a = np.abs(P[..., 2]) / W; b = np.abs(y) / hy; g = np.maximum(a ** n + b ** n, 1e-12) ** (1 / n)
            # (scaled by the slope there, so it is near a true distance)
            gx = (np.maximum(a, 1e-6) ** (n - 1)) * g ** (1 - n) / W; gy = (np.maximum(b, 1e-6) ** (n - 1)) * g ** (1 - n) / hy; d = (g - 1) / np.maximum(np.hypot(gx, gy), 1e-6)
            dx = P[..., 0] - x; d = np.where(dx == 0, d, np.sqrt(np.maximum(d, 0) ** 2 + dx * dx)); h = (x - q['x0']) / (q['x1'] - q['x0'])
        else:
            v = P - q['at']; u = v @ q['U']; w = v @ q['V']; n = v @ q['N']; uw = np.stack([u, w], -1); sd, _ = q['tree'].query(uw.reshape(-1, 2)); sd = sd.reshape(u.shape); L = q['P']; ins = np.zeros(u.shape, bool); j = np.roll(np.arange(len(L)), 1)
            for i in range(len(L)):
                a, b = L[i], L[j[i]]; c = (a[1] > w) != (b[1] > w)
                if c.any(): ins ^= c & (u < (b[0] - a[0]) * (w - a[1]) / (b[1] - a[1] + 1e-12) + a[0])
            sd = np.where(ins, -sd, sd); h = np.clip(w / q['vm'], 0, 1); th = q['thick'] * (1 - .72 * h) * np.sqrt(np.clip(-sd / q['nose'], 0, 1) * (2 - np.clip(-sd / q['nose'], 0, 1)) + .0) + .002
            d = np.where(sd < 0, np.abs(n) - th, np.hypot(np.maximum(sd, 0), np.maximum(np.abs(n) - .002, 0)))
        return (d, h) if along else d
    def oncut(s, P, tag, e=.0035):
        """1 on the walls of a hollow (the cuts with that tag)"""
        r = np.zeros(len(P), bool)
        for q in s.p:
            if q['cut'] and q.get('tag') == tag: r |= np.abs(s.dist(q, P)) < e
        return r
    def over(s, P, tags):
        """which face of a fin a spot is on: + on the side its plane looks to (the first fin with one of the tags nearest it)"""
        r = np.zeros(len(P)); best = np.full(len(P), 9.)
        for q in s.p:
            if q['t'] == 'fo' and q.get('tag') in tags: d = np.abs(s.dist(q, P)); m = d < best; best = np.where(m, d, best); r = np.where(m, (P - q['at']) @ q['N'], r)
        return r
    @staticmethod
    def melt(D, d, k, cut):
        if cut: d = -d; h = np.maximum(k - np.abs(D - d), 0) / k; return np.maximum(D, d) + h * h * k * .25
        h = np.maximum(k - np.abs(D - d), 0) / k; return np.minimum(D, d) - h * h * k * .25
    def lumps(s, P): return sum(f(P) for f in s.lump) if s.lump else 0
    def field(s, P):
        D = np.full(P.shape[:-1], .5)
        for q in s.p:
            m = q['k'] + .08; w = np.all((P > q['lo'] - m) & (P < q['hi'] + m), -1)
            if w.any(): D[w] = s.melt(D[w], s.dist(q, P[w]), q['k'], q['cut'])
        return D + s.lumps(P)
    def grid(s, ax):
        D = np.full([len(a) for a in ax], .5, np.float32)
        for q in s.p:
            m = q['k'] + .025; sl = [slice(max(0, np.searchsorted(a, q['lo'][i] - m) - 1), np.searchsorted(a, q['hi'][i] + m) + 1) for i, a in enumerate(ax)]
            G = np.stack(np.meshgrid(*[a[c] for a, c in zip(ax, sl)], indexing='ij'), -1)
            if G.size: D[tuple(sl)] = s.melt(D[tuple(sl)], s.dist(q, G), q['k'], q['cut'])
        if s.lump:
            near = np.abs(D) < .04; i = np.nonzero(near); D[near] += s.lumps(np.stack([ax[j][i[j]] for j in range(3)], -1))
        return D
    def normals(s, P, e=.0015):
        Q = P.copy(); N = np.stack([s.field(Q + e * np.eye(3)[i]) - s.field(Q - e * np.eye(3)[i]) for i in range(3)], -1); return N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    def shade(s, P, N, size=1.):
        a = 0
        for h, w in ((.006, .3), (.018, .35), (.05, .35)): h *= size; a = a + w * np.clip(s.field(P + N * h) / h, 0, 1)
        return a
    def near(s, P, only=None):
        """the solid each spot belongs to, and how far along it is: (index in s.p, along)"""
        best = np.full(len(P), 9.); who = np.zeros(len(P), int); al = np.zeros(len(P))
        for i, q in enumerate(s.p):
            if q['cut'] or (only and not only(q)): continue
            d, h = s.dist(q, P, True); m = d < best; best = np.where(m, d, best); who = np.where(m, i, who); al = np.where(m, h, al)
        return who, al, best

def ball(c, r, out=(0, 0, 1), seg=14, rings=8):
    """an eye: a ball, poles along the way it looks. P, N, F, t (0 at the middle of the pupil … 1 at the back)"""
    o = np.array(out, float); o /= np.linalg.norm(o); u = np.cross([0, 1, 0], o); u /= np.linalg.norm(u); v = np.cross(o, u); P = [o]; T = [0.]; F = []
    for i in range(1, rings):
        a = np.pi * i / rings * .8
        for k in range(seg): b = 2 * np.pi * k / seg; P.append(np.cos(a) * o + np.sin(a) * (np.cos(b) * u + np.sin(b) * v)); T.append(i / rings)
    for k in range(seg): F.append([0, 1 + k, 1 + (k + 1) % seg])
    for i in range(rings - 2):
        for k in range(seg): a = 1 + i * seg + k; b = 1 + i * seg + (k + 1) % seg; F += [[a, a + seg, b], [b, a + seg, b + seg]]
    N = np.array(P); return np.array(c) + N * r, N, np.array(F), np.array(T)

def simplify(P, F, N, U, tris, imp=None, lock=False):
    at = N * (.35 if imp is None else .35 * imp[:, None]); at = np.concatenate([at, U * 1.5], 1) if U is not None else at
    dst = np.zeros(F.size, np.uint32); k = at.shape[1]
    n = mo.simplify_with_attributes(dst, F.ravel().astype(np.uint32), P.astype(np.float32), at.astype(np.float32), np.ones(k, np.float32), vertex_attributes_stride=4 * k, attribute_count=k, target_index_count=int(tris * 3), target_error=1.0)
    return dst[:n].reshape(-1, 3)

def tidy(F):
    u, i = np.unique(F, return_inverse=True); return u, i.reshape(-1, 3)

def make(spec, log=print):
    """one animal: { name, lods: [{ P, N, U, R, F }], image, info }"""
    B = spec['body']; ax = spec['axes']; S = spec.get('size', 1.)
    V, F, _, _ = marching_cubes(B.grid(ax), 0.); P = np.stack([np.interp(V[:, i], np.arange(len(ax[i])), ax[i]) for i in range(3)], -1); F = F.astype(np.int64)
    P[np.abs(P[:, 2]) < 1e-6, 2] = 0
    N = B.normals(P); ncorn = len(P); a, b, c = F[::50].T
    if ((np.cross(P[b] - P[a], P[c] - P[a]) * N[a]).sum(1) > 0).mean() < .5: F = F[:, ::-1].copy()
    imp = spec['imp'](P) if 'imp' in spec else None
    u, f = tidy(simplify(P, F, N, None, spec['tris'][0], imp)); p, n = P[u], N[u]
    n[p[:, 2] == 0, 2] = 0; n /= np.linalg.norm(n, axis=1, keepdims=True)
    # the pieces that are not melted in (eyes, teeth): { P, N, F, paint(P, N) or colour, jaw }
    who = np.zeros(len(p), int); extra = spec['parts']() if 'parts' in spec else []; jaw = [None]; pp, nn, ff = [p], [n], [f]; o = len(p)
    for i, e in enumerate(extra): pp.append(e['P']); nn.append(e['N']); ff.append(e['F'] + o); o += len(e['P']); who = np.r_[who, np.full(len(e['P']), i + 1)]
    p, n, f = np.concatenate(pp), np.concatenate(nn), np.concatenate(ff)
    # its picture, laid out flat
    co = xatlas.ChartOptions(); co.max_iterations = 2; co.normal_deviation_weight = spec.get('ndw', 1.2); co.max_cost = spec.get('cost', 6.); W = H = spec['px']; po = xatlas.PackOptions(); po.padding = 3; po.bilinear = True; po.resolution = W
    e1, e2 = p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]; area = np.linalg.norm(np.cross(e1, e2), axis=1).sum() / 2; hi = (W * H / area) ** .5; lo = 0; good = None; d = hi * .8
    for i in range(9): # (square: as many dots to a unit as the picture has room for)
        po.texels_per_unit = d; A = xatlas.Atlas(); A.add_mesh(p.astype(np.float32), f.astype(np.uint32), n.astype(np.float32)); A.generate(co, po)
        if A.atlas_count <= 1: good = (A, d); lo = d
        else: hi = d
        d = (lo + hi) / 2 if lo else d * .8
    A, d = good; vm, f2, uv = A[0]; f2 = f2.astype(np.int64); p, n, who = p[vm], n[vm], who[vm]; uv = np.asarray(uv, float)
    # painted dot by dot
    img = np.zeros((H, W, 3)); hit = np.zeros((H, W), bool); tp = np.zeros((H, W, 3)); tn = np.zeros((H, W, 3)); tw = np.zeros((H, W), int); T = uv * [W, H]
    for a, b, c in f2:
        A3 = T[[a, b, c]]; x0, y0 = np.floor(A3.min(0) - 1).astype(int); x1, y1 = np.ceil(A3.max(0) + 1).astype(int); x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W), min(y1, H)
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5); e1, e2 = A3[1] - A3[0], A3[2] - A3[0]; det = e1[0] * e2[1] - e1[1] * e2[0]
        if abs(det) < 1e-9: continue
        dx, dy = X - A3[0, 0], Y - A3[0, 1]; v = (dx * e2[1] - dy * e2[0]) / det; w = (dy * e1[0] - dx * e1[1]) / det; g = 1 - v - w; inn = (g > -.02) & (v > -.02) & (w > -.02); edge = (g > -.6) & (v > -.6) & (w > -.6) & ~inn & ~hit[y0:y1, x0:x1] & (tw[y0:y1, x0:x1] == 0) if False else np.zeros_like(inn)
        m = inn | edge; yy, xx = np.nonzero(m); q = np.stack([g[m], v[m], w[m]], -1); tp[yy + y0, xx + x0] = q @ p[[a, b, c]]; tn[yy + y0, xx + x0] = q @ n[[a, b, c]]; tw[yy + y0, xx + x0] = who[a]; hit[yy + y0, xx + x0] = True
    q, m = tp[hit], tn[hit]; w = tw[hit]; m /= np.maximum(np.linalg.norm(m, axis=1, keepdims=True), 1e-9); col = np.zeros_like(q); sk = w == 0
    Q = q[sk]
    for _ in range(2): nq = B.normals(Q); Q = Q - nq * np.clip(B.field(Q), -.01, .01)[:, None]
    M = B.normals(Q); ao = B.shade(Q, M, S); col[sk] = spec['paint'](Q, M, ao, B)
    for i, e in enumerate(extra): k = w == i + 1; col[k] = e['paint'](q[k], m[k]) if callable(e['paint']) else e['paint']
    img[hit] = np.clip(col, 0, 1)
    from scipy.ndimage import distance_transform_edt
    _, (iy, ix) = distance_transform_edt(~hit, return_indices=True); img = img[iy, ix]
    # what swims how
    wi, al, _ = B.near(p); R = np.zeros((len(p), 4))
    for i, q_ in enumerate(B.p):
        k = (wi == i) & (who == 0); r = q_['rig']
        if r: R[k, 0] = r.get('a', 0) + (r.get('b', 1) - r.get('a', 0)) * al[k]; R[k, 1] = r.get('ph', 0); R[k, 2] = r.get('kind', 0)
        R[k, 3] = q_['jaw']
    if 'rig' in spec: R = spec['rig'](p, n, R, who)
    for i, e in enumerate(extra): k = who == i + 1; R[k] = e.get('rig', (0, 0, 0, 0)); 
    lods = []
    for lv, t in enumerate(spec['tris']):
        g = f2 if lv == 0 else simplify(p, f2, n, uv, t, None)
        u, g = tidy(g); P0, N0, U0, R0 = p[u], n[u], uv[u], R[u]
        # and its mirror: the corners of the middle line are shared
        mid = np.abs(P0[:, 2]) < 1e-7; ix2 = np.where(mid, np.arange(len(u)), np.cumsum(~mid) - 1 + len(u)); o = ~mid; F2 = np.concatenate([g, ix2[g][:, ::-1]])
        Pm, Nm, Rm = P0[o] * [1, 1, -1], N0[o] * [1, 1, -1], R0[o].copy(); Rm[:, 1] = (Rm[:, 1] + spec.get('mirror', 0.)) % 1
        L = dict(P=np.concatenate([P0, Pm]), N=np.concatenate([N0, Nm]), U=np.concatenate([U0, U0[o]]), R=np.concatenate([R0, Rm]), F=F2.astype(np.uint32))
        i = np.zeros(L['F'].size, np.uint32); mo.optimize_vertex_cache(i, L['F'].ravel(), L['F'].size, len(L['P'])); L['F'] = i.reshape(-1, 3)
        uu, ff = np.unique(i, return_index=True); order = uu[np.argsort(ff)]; inv = np.zeros(len(L['P']), np.uint32); inv[order] = np.arange(len(order)); L['F'] = inv[L['F']]; L = {k: (v if k == 'F' else v[order]) for k, v in L.items()}
        lods.append(L)
    log(f"{spec['name']}: {ncorn} sculpted, " + ' / '.join(str(len(l['F'])) for l in lods) + f" triangles, {W}x{H} at {d:.0f} dots a unit")
    return dict(name=spec['name'], lods=lods, image=(img * 255 + .5).astype(np.uint8), info=spec.get('info', {}), quality=spec.get('quality', 82))

def write_glb(path, animals, log=print):
    """plain and small: <name>_lod0..2, places as 16 bits over the animal's own box (the node scales them back), normals and
    _RIG as bytes; one webp each"""
    J = dict(asset=dict(version='2.0', generator='voyage tools/sea'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[], materials=[], textures=[], images=[], samplers=[dict(magFilter=9729, minFilter=9987, wrapS=33071, wrapT=33071)],
             extensionsUsed=['KHR_mesh_quantization', 'EXT_texture_webp', 'EXT_meshopt_compression'], extensionsRequired=['KHR_mesh_quantization', 'EXT_texture_webp', 'EXT_meshopt_compression'])
    buf = bytearray(); full = [0]; mo.encode_vertex_version(0)
    def view(b, target=None, stride=None, a=None):
        while len(buf) % 4: buf.append(0)
        v = dict(buffer=0, byteOffset=len(buf), byteLength=len(b))
        if a is not None: # (packed as the game's other models are: glb.js unpacks it; the plain one is only spoken of)
            n = len(b); tri = target == 34963; e = mo.encode_index_buffer(a.astype(np.uint32), len(a)) if tri else mo.encode_vertex_buffer(a, len(a), a.nbytes // len(a))
            full[0] += -full[0] % 4; v = dict(buffer=1, byteOffset=full[0], byteLength=n, extensions=dict(EXT_meshopt_compression=dict(buffer=0, byteOffset=len(buf), byteLength=len(e), byteStride=a.nbytes // len(a), count=len(a), mode='TRIANGLES' if tri else 'ATTRIBUTES'))); full[0] += n; b = e
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        buf.extend(b); J['bufferViews'].append(v); return len(J['bufferViews']) - 1
    def acc(a, comp, typ, norm=False, target=34962, mm=False, stride=None):
        d = dict(bufferView=view(a.tobytes(), target, stride, a), componentType=comp, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'] = [int(x) for x in a[:, :3].min(0)]; d['max'] = [int(x) for x in a[:, :3].max(0)]
        J['accessors'].append(d); return len(J['accessors']) - 1
    for an in animals:
        f = io.BytesIO(); Image.fromarray(an['image']).save(f, 'WEBP', quality=an['quality'], method=6); im = f.getvalue(); J['images'].append(dict(mimeType='image/webp', bufferView=view(im), name=an['name']))
        J['textures'].append(dict(sampler=0, extensions=dict(EXT_texture_webp=dict(source=len(J['images']) - 1)))); J['materials'].append(dict(name=an['name'], pbrMetallicRoughness=dict(baseColorTexture=dict(index=len(J['textures']) - 1), metallicFactor=0)))
        root = dict(name=an['name'], children=[], extras=an['info']); J['nodes'].append(root); J['scenes'][0]['nodes'].append(len(J['nodes']) - 1); allP = np.concatenate([l['P'] for l in an['lods']]); q = float(np.abs(allP).max()); n0 = len(buf)
        for lv, l in enumerate(an['lods']):
            p = np.zeros((len(l['P']), 4), np.int16); p[:, :3] = np.round(l['P'] / q * 32767); nr = np.zeros((len(l['P']), 4), np.int8); nr[:, :3] = np.round(l['N'] * 127); uv = np.round(np.clip(l['U'], 0, 1) * 65535).astype(np.uint16); r = np.round(np.clip(l['R'], 0, 1) * 255).astype(np.uint8)
            at = dict(POSITION=acc(p, 5122, 'VEC3', True, mm=True, stride=8), NORMAL=acc(nr, 5120, 'VEC3', True, stride=4), TEXCOORD_0=acc(uv, 5123, 'VEC2', True), _RIG=acc(r, 5121, 'VEC4', True))
            ix = acc(l['F'].ravel().astype(np.uint16), 5123, 'SCALAR', target=34963); J['meshes'].append(dict(name=f"{an['name']}_lod{lv}", primitives=[dict(attributes=at, indices=ix, material=len(J['materials']) - 1)]))
            J['nodes'].append(dict(name=f"{an['name']}_lod{lv}", mesh=len(J['meshes']) - 1, scale=[q, q, q])); root['children'].append(len(J['nodes']) - 1)
        log(f"  {an['name']:14s} picture {len(im) // 1024} KB, shape {(len(buf) - n0) // 1024} KB")
    while len(buf) % 4: buf.append(0)
    J['buffers'] += [dict(byteLength=len(buf)), dict(byteLength=full[0], extensions=dict(EXT_meshopt_compression=dict(fallback=True)))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf))); fh.write(struct.pack('<II', len(js), 0x4E4F534A)); fh.write(js); fh.write(struct.pack('<II', len(buf), 0x004E4942)); fh.write(bytes(buf))
    return 28 + len(js) + len(buf)
