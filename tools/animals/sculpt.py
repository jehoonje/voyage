# The sculptor behind the wild animals (kinds.py holds each one's anatomy; build.py runs both).
#
# A body is a list of simple solids (tapered limbs, muscle masses, hollows cut out) melted into one another as a
# signed distance field, each of them belonging to a bone. From that one description come:
#   · the skin, by marching cubes on a grid that is finer over the head, thinned to three levels of detail (the far
#     ones keep the outline; the near one spends its triangles on the face, the joints and the feet);
#   · normals straight from the field, so even the far mesh is shaded like the full sculpt;
#   · the weights, from how near each solid is, spread over the skin so joints bend softly;
#   · shade in the creases (under the belly, between the legs, round the eyes), painted into the coat;
#   · which way the hair lies and how long it is, all over (the game grows the tufts from it: animalCoat.js).
# Metres; x to the animal's left, y up, z the way it faces. Every bone rests unturned, so the game turns them about
# the body's own axes.
import json, struct
import numpy as np
from scipy import sparse
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes
import ctypes
import meshoptimizer as mo
from meshoptimizer import simplifier as _ms
_z, _p = ctypes.c_size_t, ctypes.c_void_p
_ms.lib.meshopt_simplifyWithAttributes.argtypes = [_p, _p, _z, _p, _z, _z, _p, _z, _p, _z, _p, _z, ctypes.c_float, ctypes.c_uint, _p]
_ms.lib.meshopt_simplifyWithAttributes.restype = _z

def lin(h):
    return np.array([(int(h[i:i + 2], 16) / 255) ** 2.2 for i in (0, 2, 4)])
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t):
    t = np.clip(np.asarray(t), 0, 1)[..., None]; return a + (b - a) * t

def _h(i, j, k):
    n = (i * 374761393 + j * 668265263 + k * 2147483647 + 1013904223) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535.0
def noise(p, f=1.0, seed=0):
    """smooth value noise, -1..1"""
    q = p * f + seed * 17.3 + 1000.0
    i = np.floor(q).astype(np.int64); u = q - i; u = u * u * (3 - 2 * u); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
                r = r + w * _h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c)
    return r * 2 - 1

def rotm(rx=0.0, ry=0.0, rz=0.0):
    cx, sx, cy, sy, cz, sz = np.cos(rx), np.sin(rx), np.cos(ry), np.sin(ry), np.cos(rz), np.sin(rz)
    X = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]]); Y = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]]); Z = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Y @ X @ Z

class Body:
    """the solids, in the order they are melted together"""
    def __init__(s): s.p = []; s.floor = True; s.lump = []
    def _add(s, q):
        s.p.append(q)
        if q.get('m', True) and abs(q['c'][0]) > 1e-6:
            r = dict(q); r['c'] = q['c'] * [-1, 1, 1]
            if 'b' in q: r['b'] = q['b'] * [-1, 1, 1]
            if 'R' in q: F = np.diag([-1., 1, 1]); r['R'] = F @ q['R'] @ F
            r['bone'] = q['bone'].replace('_L', '_R'); s.p.append(r)
    def limb(s, a, b, ra, rb, bone, k=.03, cut=False):
        """a tapered limb from a to b"""
        s._add(dict(t='rc', c=np.array(a, float), b=np.array(b, float), ra=ra, rb=rb, bone=bone, k=k, cut=cut))
    def mass(s, c, r, bone, pitch=0., yaw=0., roll=0., k=.04, cut=False):
        """a muscle or a mass: an ellipsoid (pitch > 0 tips its front down)"""
        s._add(dict(t='el', c=np.array(c, float), r=np.array(r, float), R=rotm(pitch, yaw, roll), bone=bone, k=k, cut=cut))
    @staticmethod
    def dist(q, P):
        if q['t'] == 'rc':
            ba = q['b'] - q['c']; pa = P - q['c']; l2 = ba @ ba; h = np.clip(pa @ ba / l2, 0, 1)
            return np.linalg.norm(pa - h[..., None] * ba, axis=-1) - (q['ra'] + (q['rb'] - q['ra']) * h)
        v = (P - q['c']) @ q['R']; r = q['r']
        k0 = np.linalg.norm(v / r, axis=-1); k1 = np.linalg.norm(v / (r * r), axis=-1)
        return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))
    @staticmethod
    def melt(D, d, k, cut):
        if cut: d = -d; h = np.maximum(k - np.abs(D - d), 0) / k; return np.maximum(D, d) + h * h * k * .25
        h = np.maximum(k - np.abs(D - d), 0) / k; return np.minimum(D, d) - h * h * k * .25
    def lumps(s, P):
        return sum(a(P) * noise(P * st, f, i + 3) for i, (a, f, st) in enumerate(s.lump)) if s.lump else 0
    def field(s, P):
        D = np.full(P.shape[:-1], .5)
        for q in s.p: D = s.melt(D, s.dist(q, P), q['k'], q['cut'])
        D = D + s.lumps(P)
        return np.maximum(D, -P[..., 1]) if s.floor else D
    def grid(s, ax):
        D = np.full([len(a) for a in ax], .5, np.float32)
        for q in s.p:
            if q['t'] == 'rc': lo = np.minimum(q['c'] - q['ra'], q['b'] - q['rb']); hi = np.maximum(q['c'] + q['ra'], q['b'] + q['rb'])
            else: e = np.sqrt(((q['R'] * q['r']) ** 2).sum(1)); lo, hi = q['c'] - e, q['c'] + e
            m = q['k'] + .03
            sl = [slice(max(0, np.searchsorted(a, lo[i] - m) - 1), np.searchsorted(a, hi[i] + m) + 1) for i, a in enumerate(ax)]
            G = np.stack(np.meshgrid(*[a[c] for a, c in zip(ax, sl)], indexing='ij'), -1)
            if G.size: D[tuple(sl)] = s.melt(D[tuple(sl)], s.dist(q, G), q['k'], q['cut'])
        near = np.abs(D) < .05
        P = np.stack([ax[0][np.nonzero(near)[0]], ax[1][np.nonzero(near)[1]], ax[2][np.nonzero(near)[2]]], -1)
        if s.lump: D[near] += s.lumps(P)
        return np.maximum(D, -ax[1][None, :, None]) if s.floor else D
    def skin(s, ax):
        V, F, _, _ = marching_cubes(s.grid(ax), 0.0)
        P = np.stack([np.interp(V[:, i], np.arange(len(ax[i])), ax[i]) for i in range(3)], -1)
        return P, F[:, ::-1].astype(np.uint32)
    def normals(s, P, e=.002):
        N = np.stack([s.field(P + e * np.eye(3)[i]) - s.field(P - e * np.eye(3)[i]) for i in range(3)], -1)
        return N / np.maximum(np.linalg.norm(N, axis=-1, keepdims=True), 1e-9)
    def shade(s, P, N, size=1.0):
        """how open to the sky each spot is, 0..1 (creases and undersides darker)"""
        a = 0
        for h, w in ((.012, .3), (.035, .35), (.09, .35)):
            h *= size; a = a + w * np.clip(s.field(P + N * h) / h, 0, 1)
        return a

def axis(lo, hi, step, fine=None):
    """grid planes from lo to hi, closer together inside each (a, b, step) of fine"""
    out = [lo]
    while out[-1] < hi:
        d = step
        for a, b, st in (fine or []):
            k = ss(a - .06, a, out[-1]) * (1 - ss(b, b + .06, out[-1])); d = min(d, step + (st - step) * k)
        out.append(out[-1] + d)
    return np.array(out)

def smooth_weights(P, F, W, n):
    """spread the weights over the skin"""
    N = len(P); e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]])
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(N, N)).tocsr(); A = ((A + A.T) > 0).astype(np.float32)
    A = sparse.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for _ in range(n): W = .4 * W + .6 * (A @ W)
    return W

def thin(P, F, N, C, imp, tris, wn=.35, wc=.6):
    """fewer triangles, spent where the shape, the shading and the colours need them (imp: more of them there)"""
    at = np.concatenate([N * imp[:, None] * wn, np.sqrt(np.clip(C, 0, 1)) * imp[:, None] * wc], 1).astype(np.float32)
    dst = np.zeros(F.size, np.uint32)
    n = mo.simplify_with_attributes(dst, F.ravel().astype(np.uint32), P.astype(np.float32), at, np.ones(6, np.float32),
                                    vertex_attributes_stride=24, attribute_count=6, target_index_count=int(tris * 3), target_error=1.0)
    G = dst[:n].reshape(-1, 3); u, inv = np.unique(G, return_inverse=True)
    return u, inv.reshape(-1, 3).astype(np.uint32)

class Mesh:
    """triangles with everything the game wants at each corner"""
    def __init__(s): s.P = []; s.N = []; s.C = []; s.U = []; s.J = []; s.W = []; s.H = []; s.F = []; s.n = 0
    def add(s, P, N, C, U, J, W, H, F):
        for l, a in ((s.P, P), (s.N, N), (s.C, C), (s.U, U), (s.J, J), (s.W, W), (s.H, H)): l.append(np.asarray(a, float))
        s.F.append(np.asarray(F, np.int64) + s.n); s.n += len(P)
    def done(s): return {k: np.concatenate(getattr(s, k)) for k in 'PNCUJWHF'}
    def part(s, P, F, C, bone, gloss=0., U=None, N=None, H=None):
        """a piece that rides on one bone (an antler, an ear, an eye)"""
        P = np.asarray(P, float); F = np.asarray(F, int)
        if N is None:
            n = np.zeros_like(P); f = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            for i in range(3): np.add.at(n, F[:, i], f)
            N = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
        C = np.broadcast_to(np.asarray(C, float), (len(P), 3)); g = np.broadcast_to(np.asarray(gloss, float), (len(P),))
        J = np.zeros((len(P), 4)); J[:, 0] = bone; W = np.zeros((len(P), 4)); W[:, 0] = 1
        s.add(P, N, np.concatenate([C, g[:, None]], 1), np.zeros((len(P), 2)) if U is None else U, J, W, np.zeros((len(P), 4)) if H is None else H, F)

def tube(path, rad, sides=6, cap=True):
    """a bent tapering rod (a tine, a tusk, a claw)"""
    p = np.array(path, float); r = np.array(rad, float); n = len(p); P = []; F = []
    t = np.gradient(p, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u = np.cross(t[0], [0.3, .2, 1.]); u /= np.linalg.norm(u)
    for i in range(n):
        u = u - t[i] * (u @ t[i]); u /= np.linalg.norm(u); v = np.cross(t[i], u)
        for k in range(sides): a = 2 * np.pi * k / sides; P.append(p[i] + r[i] * (np.cos(a) * u + np.sin(a) * v))
    for i in range(n - 1):
        for k in range(sides):
            a, b = i * sides + k, i * sides + (k + 1) % sides; F += [[a, b, a + sides], [b, b + sides, a + sides]]
    if cap:
        P.append(p[-1] + t[-1] * r[-1]); e = len(P) - 1
        for k in range(sides): F.append([(n - 1) * sides + k, (n - 1) * sides + (k + 1) % sides, e])
    return np.array(P), np.array(F)

def leaf(base, along, face, length, width, cup=.4, nu=6, nv=4, shape=lambda t: np.sin(np.pi * np.clip(t, 0, 1) ** .7) ** .8, thick=.004, bend=0.):
    """an ear: a cupped leaf, skin on both sides. along: the way it points; face: the way its hollow looks.
    Returns P, F, u (0 at the root to 1 at the tip), inner (1 on the hollow side), v (-1..1 across)"""
    A = np.array(along, float); A /= np.linalg.norm(A); f = np.array(face, float); f -= A * (f @ A); f /= np.linalg.norm(f); S = np.cross(A, f)
    P = []; F = []; T = []; I = []; Vv = []
    for side in (0, 1):
        for i in range(nu + 1):
            t = i / nu; w = width * shape(np.float64(t)) * .5 if 0 < i < nu else width * (.5 * shape(np.float64(.12)) if i == 0 else .02)
            for j in range(nv + 1):
                x = j / nv * 2 - 1; a = x * cup * np.pi * .5
                P.append(np.array(base) + A * length * t + S * w * np.sin(a) / np.sin(max(cup * np.pi * .5, 1e-3)) + f * (w * (1 - np.cos(a)) / np.sin(max(cup * np.pi * .5, 1e-3)) * 1.1 - bend * t * t * length - (0 if side else thick * (1 - x * x) * (1 - t * .6))))
                T.append(t); I.append(side); Vv.append(x)
    m = nv + 1; o = (nu + 1) * m
    for i in range(nu):
        for j in range(nv):
            a = i * m + j; b = a + 1; c = a + m; d = c + 1
            F += [[a, c, b], [b, c, d]]; F += [[o + a, o + b, o + c], [o + b, o + d, o + c]]
    P = np.array(P); F = np.array(F)
    # the hollow side looks along `face`
    q = np.cross(P[F[2, 1]] - P[F[2, 0]], P[F[2, 2]] - P[F[2, 0]])
    if q @ f < 0: F = F[:, ::-1]
    return P, F, np.array(T), np.array(I), np.array(Vv)

def eyeball(c, r, out, iris, pupil=.42, slot=1.0, white='1a120c', seg=12):
    """an eye: rings round the way it looks out (pupil, iris, its dark rim, the rest); glossy"""
    o = np.array(out, float); o /= np.linalg.norm(o); u = np.cross([0, 1, 0], o); u /= np.linalg.norm(u); v = np.cross(o, u)
    dk = lin('040303'); ir = lin(iris); P = [c + o * r]; C = [dk]; F = []
    rings = [(pupil * .92, dk), (pupil * 1.08, ir * 1.15), (.80, ir * .8), (.92, dk), (1.35, lin(white)), (1.9, lin(white))]
    for a, col in rings:
        for k in range(seg):
            t = 2 * np.pi * k / seg; y = np.sin(t); x = np.cos(t)
            if a < pupil * 1.2: y = y * slot
            q = np.array([np.sin(a) * x, np.sin(a) * y]); z = np.sqrt(max(0, 1 - q @ q)) * (1 if a < np.pi / 2 else -1)
            P.append(c + r * (q[0] * u + q[1] * v + z * o)); C.append(col * (.75 + .5 * (y < 0)) if col is ir else col)
    for k in range(seg): F.append([0, 1 + k, 1 + (k + 1) % seg])
    for i in range(len(rings) - 1):
        for k in range(seg):
            a = 1 + i * seg + k; b = 1 + i * seg + (k + 1) % seg; F += [[a, a + seg, b], [b, a + seg, b + seg]]
    P = np.array(P); return P, np.array(F), np.array(C), (P - c) / r

# ------------------------------------------------------------------------------------------------------------------
def make(spec, log=print):
    """one animal, all its levels of detail. spec: see kinds.py"""
    B = spec['body']; bones = spec['bones']; names = [b[0] for b in bones]; ix = {n: i for i, n in enumerate(names)}
    P, F = B.skin(spec['axes']); 
    N = B.normals(P, .0012 * spec.get('size', 1.0))
    # weights: nearest solids' bones, spread out over the skin
    W = np.zeros((len(P), len(names)), np.float32); ds = np.stack([B.dist(q, P) for q in B.p if not q['cut']], 1); bq = [ix[q['bone']] for q in B.p if not q['cut']]
    m = ds.min(1, keepdims=True); w = np.exp(-(ds - m) / (spec['soft']))
    for i, b in enumerate(bq): W[:, b] += w[:, i]
    W /= W.sum(1, keepdims=True); W = smooth_weights(P, F, W, spec['spread'])
    if 'weigh' in spec: W = spec['weigh'](P, W, ix)
    A = B.shade(P, N, spec.get('size', 1.0)); C = np.clip(spec['coat'](P, N, A), 0, 1)
    imp = spec['imp'](P); G = spec['gloss'](P, N) if 'gloss' in spec else np.zeros(len(P))
    hair, hlen = spec['hair'](P, N); hair = hair - N * (hair * N).sum(1, keepdims=True); hair /= np.maximum(np.linalg.norm(hair, axis=1, keepdims=True), 1e-9)
    lods = []
    for lv, tris in enumerate(spec['tris']):
        u, f = thin(P, F, N, C, imp if lv == 0 else imp ** (.6 if lv == 1 else .3), tris)
        M = Mesh(); p, n, c, w4 = P[u], N[u], C[u], W[u]
        if lv: p = p + n * (hlen[u] * spec.get('fluff', .25))[:, None]  # (further off the hair is part of the outline)
        o = np.argsort(-w4, 1)[:, :4]; q = np.take_along_axis(w4, o, 1); q[q < .02] = 0; q /= q.sum(1, keepdims=True)
        # the hair's own map, unrolled along each part of the body; a corner on a seam is doubled
        dom = np.argmax(w4, 1); ch = np.array([spec['chart'][names[b]] for b in range(len(names))])[dom]
        fc = ch[f]; tc = np.where(fc[:, 1] == fc[:, 2], fc[:, 1], fc[:, 0]); keys = {}; uu = []; idx = []; uv = []
        def unroll(ci, pt):
            a0, a1, r = spec['charts'][ci]; ax = np.array(a1) - np.array(a0); L = np.linalg.norm(ax); ax = ax / L; d = pt - np.array(a0); v = d @ ax; d = d - v * ax
            sx = np.array([1., 0, 0]); up = np.cross(ax, sx); return np.arctan2(d @ sx, d @ up), v, r
        f2 = np.zeros_like(f)
        for t in range(len(f)):
            an = [unroll(tc[t], p[f[t, k]]) for k in range(3)]; ref = an[0][0]
            for k in range(3):
                g = an[k][0]; wrap = 0
                if g - ref > np.pi: g -= 2 * np.pi; wrap = -1
                elif g - ref < -np.pi: g += 2 * np.pi; wrap = 1
                key = (f[t, k], tc[t], wrap)
                if key not in keys: keys[key] = len(uu); uu.append(f[t, k]); uv.append((g * an[k][2] / spec['tile'], an[k][1] / spec['tile']))
                f2[t, k] = keys[key]
        s = np.array(uu)
        M.add(p[s], n[s], np.concatenate([c[s], G[u][s, None]], 1), np.array(uv), o[s], q[s], np.concatenate([hair[u][s], hlen[u][s, None]], 1), f2)
        spec['parts'](M, ix, lv)
        d = M.done()
        g = d['F'].astype(np.uint32); opt = np.zeros(g.size, np.uint32); mo.optimize_vertex_cache(opt, g.ravel(), g.size, len(d['P'])); d['F'] = opt.reshape(-1, 3)
        lods.append(d)
    log(f"{spec['name']}: {len(P)} sculpted, " + ', '.join(f"{len(d['F'])} tris / {len(d['P'])} corners" for d in lods))
    return dict(name=spec['name'], bones=bones, lods=lods, info=spec.get('info', {}))

def write_glb(path, animals):
    """small and plain: one skin per animal, its levels as <name>_lod0..2; colours carry the gloss in their alpha;
    _HAIR (lod 0): which way the hair lies and its length"""
    J = dict(asset=dict(version='2.0', generator='voyage tools/animals'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], skins=[], accessors=[], bufferViews=[], buffers=[],
             materials=[dict(name='coat', pbrMetallicRoughness=dict(metallicFactor=0, roughnessFactor=.9))])
    buf = bytearray()
    def acc(a, comp, typ, norm=False, target=None, mm=False):
        while len(buf) % 4: buf.append(0)
        v = dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes)
        if target: v['target'] = target
        buf.extend(a.tobytes()); J['bufferViews'].append(v)
        d = dict(bufferView=len(J['bufferViews']) - 1, componentType=comp, count=len(a), type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'] = [float(x) for x in np.atleast_1d(a.min(0))]; d['max'] = [float(x) for x in np.atleast_1d(a.max(0))]
        J['accessors'].append(d); return len(J['accessors']) - 1
    for an in animals:
        first = len(J['nodes']) + 1; bs = an['bones']; ix = {b[0]: i for i, b in enumerate(bs)}; kids = {i: [] for i in range(len(bs))}
        root = dict(name=an['name'], children=[], extras=an['info']); J['nodes'].append(root); J['scenes'][0]['nodes'].append(first - 1)
        for i, (n, par, pos) in enumerate(bs):
            o = np.array(pos, float) - (np.array(bs[ix[par]][2], float) if par else 0)
            J['nodes'].append(dict(name=an['name'] + '_' + n, translation=[round(float(x), 5) for x in o]))
            (kids[ix[par]] if par else root['children']).append(first + i)
        for i in kids:
            if kids[i]: J['nodes'][first + i]['children'] = kids[i]
        ib = np.zeros((len(bs), 16), np.float32)
        for i, b in enumerate(bs): ib[i, [0, 5, 10, 15]] = 1; ib[i, 12:15] = -np.array(b[2], float)
        J['skins'].append(dict(joints=list(range(first, first + len(bs))), inverseBindMatrices=acc(ib, 5126, 'MAT4')))
        for lv, d in enumerate(an['lods']):
            W = np.round(d['W'] * 255).astype(int); W[:, 0] += 255 - W.sum(1)
            nrm = np.zeros((len(d['N']), 4), np.int8); nrm[:, :3] = np.round(d['N'] * 127)
            at = dict(POSITION=acc(d['P'].astype(np.float32), 5126, 'VEC3', target=34962, mm=True),
                      NORMAL=acc(d['N'].astype(np.float32), 5126, 'VEC3', target=34962),
                      TEXCOORD_0=acc(d['U'].astype(np.float32), 5126, 'VEC2', target=34962),
                      COLOR_0=acc(np.round(np.clip(d['C'], 0, 1) * 65535).astype(np.uint16), 5123, 'VEC4', True, 34962),
                      JOINTS_0=acc(d['J'].astype(np.uint8), 5121, 'VEC4', target=34962), WEIGHTS_0=acc(W.astype(np.uint8), 5121, 'VEC4', True, 34962))
            if lv == 0:
                h = np.zeros((len(d['H']), 4), np.int8); h[:, :3] = np.round(d['H'][:, :3] * 127); h[:, 3] = np.round(np.clip(d['H'][:, 3] / .15, 0, 1) * 127)
                at['_HAIR'] = acc(h, 5120, 'VEC4', True, 34962)
            idx = acc(d['F'].ravel().astype(np.uint16), 5123, 'SCALAR', target=34963)
            J['meshes'].append(dict(name=f"{an['name']}_lod{lv}", primitives=[dict(attributes=at, indices=idx, material=0)]))
            J['nodes'].append(dict(name=f"{an['name']}_lod{lv}", mesh=len(J['meshes']) - 1, skin=len(J['skins']) - 1)); root['children'].append(len(J['nodes']) - 1)
    while len(buf) % 4: buf.append(0)
    J['buffers'].append(dict(byteLength=len(buf))); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(buf))); fh.write(struct.pack('<II', len(js), 0x4E4F534A)); fh.write(js)
        fh.write(struct.pack('<II', len(buf), 0x004E4942)); fh.write(bytes(buf))
    return 12 + 16 + len(js) + len(buf)
