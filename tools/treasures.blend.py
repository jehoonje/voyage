# The treasures the Book of the Listeners leads to (src/treasures.js), and the things they are hidden in: sculpted here
# as solids of soft-blended shapes (distance fields, numpy), skinned (marching cubes), thinned and packed. Run with bpy:
#
#     python3 tools/treasures.blend.py [--preview DIR] [--only name,name]
#
# writes public/assets/models/treasures.glb: nodes tre_<id>, each a little figure one unit tall standing on y = 0 and
# facing +z, and hide_<id>, what it is hidden in, at its real size (m). Colours lie in the vertices (with the shade of
# their folds), no pictures. All of it our own work.
import sys, os, math, numpy as np
import bpy
from mathutils import Vector
from skimage.measure import marching_cubes

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'public', 'assets', 'models', 'treasures.glb')
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def hexc(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return c
def lin(c): return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)

# ---------------------------------------------------------------- shapes: f(p) → distance, p (n, 3)
L2 = lambda v: np.sqrt((v * v).sum(-1))
def rot(ax, a):
    c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax])
def ball(c, r): c = np.array(c, float); return lambda p: L2(p - c) - r
def egg(c, r, R=None):
    c, r = np.array(c, float), np.array(r, float)
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        k0, k1 = L2(q / r), L2(q / (r * r)); return k0 * (k0 - 1) / np.maximum(k1, 1e-9)
    return f
def cap(a, b, r0, r1=None):
    a, b = np.array(a, float), np.array(b, float); r1 = r0 if r1 is None else r1; ab = b - a; l2 = ab @ ab
    def f(p):
        t = np.clip(((p - a) @ ab) / l2, 0, 1); return L2(p - a - t[:, None] * ab) - (r0 + (r1 - r0) * t)
    return f
def box(c, h, r=0.02, R=None):
    c, h = np.array(c, float), np.array(h, float) - r
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        q = np.abs(q) - h; return L2(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
    return f
def torus(c, R0, r, ax='y', sq=(1, 1)):
    c = np.array(c, float); i = 'xyz'.index(ax); o = [k for k in range(3) if k != i]
    def f(p):
        q = p - c; a = np.sqrt((q[:, o[0]] / sq[0]) ** 2 + (q[:, o[1]] / sq[1]) ** 2) - R0; return np.sqrt(a * a + q[:, i] ** 2) - r
    return f
def lathe(prof, c=(0, 0, 0), r=0.0, R=None):
    """turned: prof [(radius, height)...], a closed outline"""
    c = np.array(c, float); V = np.array(prof, float)
    def f(p):
        q = p - c
        if R is not None: q = q @ R
        P = np.stack([np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2), q[:, 1]], -1)
        d = np.full(len(P), 1e9); s = np.ones(len(P)); n = len(V)
        for i in range(n):
            a, b = V[i], V[i - 1]; e, w = b - a, P - a
            t = np.clip((w @ e) / (e @ e + 1e-12), 0, 1); k = w - t[:, None] * e; d = np.minimum(d, (k * k).sum(-1))
            c1, c2, c3 = P[:, 1] >= a[1], P[:, 1] < b[1], e[0] * w[:, 1] > e[1] * w[:, 0]
            s = np.where((c1 & c2 & c3) | (~c1 & ~c2 & ~c3), -s, s)
        return s * np.sqrt(d) - r
    return f
def cut(f, g, k=0.0):
    def h(p):
        a, b = f(p), -g(p)
        if k <= 0: return np.maximum(a, b)
        t = np.clip(0.5 - 0.5 * (b - a) / k, 0, 1); return a * (1 - (1 - t)) * 1 + b * (1 - t) + k * t * (1 - t)
    return h
def join(*fs): return lambda p: np.minimum.reduce([f(p) for f in fs])
def path(pts, r):
    P = [np.array(q, float) for q in pts]; rs = r if hasattr(r, '__len__') else [r] * len(P)
    return join(*[cap(P[i], P[i + 1], rs[i], rs[i + 1]) for i in range(len(P) - 1)])
def n3(p, s=0):
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f)
    def h(a, b, c): v = np.sin((a * 127.1 + b * 311.7 + c * 74.7 + s * 19.19) % 6283.18) * 43758.5453; return v - np.floor(v)
    r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): r = r + h(i[:, 0] + a, i[:, 1] + b, i[:, 2] + c) * np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(c, f[:, 2], 1 - f[:, 2])
    return r
def rough(f, amp, freq, s=0, oct=2):
    """a worn, lumpy surface"""
    def g(p):
        d = f(p); n = 0; a, k = 1, freq
        for o in range(oct): n = n + a * (n3(p * k, s + o) - 0.5); a *= 0.5; k *= 2.1
        return d - n * 2 * amp
    return g

class Fig:
    """parts: soft ones run into each other (k), each with its colour; bits: small hard things set on the skin"""
    shade = 1.0
    def __init__(s, k=0.05): s.k = k; s.parts = []; s.bits = []
    def add(s, f, col, k=None): s.parts.append((f, hexc(col) if isinstance(col, str) else col, s.k if k is None else k)); return s
    def field(s, p):
        d = None
        for f, c, k in s.parts:
            v = f(p)
            if d is None: d = v
            elif k <= 0: d = np.minimum(d, v)
            else: h = np.clip(0.5 + 0.5 * (d - v) / k, 0, 1); d = d * (1 - h) + v * h - k * h * (1 - h)
        return d
    def colour(s, p, soft=0.012):
        D = np.stack([f(p) for f, c, k in s.parts]); m = D.min(0); w = np.exp(-(D - m) / soft); w /= w.sum(0)
        C = [c(p) if callable(c) else np.broadcast_to(c, (len(p), 3)) for f, c, k in s.parts]
        return sum(w[i][:, None] * C[i] for i in range(len(C)))
    def skin(s, o, d, far=2.0):
        """the first point of the skin coming from o + d·far toward o; and its normal"""
        o, d = np.array(o, float), np.array(d, float); d = d / np.linalg.norm(d); t = far
        for _ in range(90):
            v = float(s.field((o + d * t)[None])[0]); t -= max(v * 0.8, 0.0006)
            if v < 0.0008: break
        p = o + d * t; return p, s.normal(p[None])[0]
    def normal(s, p, e=0.002):
        n = np.stack([s.field(p + np.eye(3)[i] * e) - s.field(p - np.eye(3)[i] * e) for i in range(3)], -1); return n / np.maximum(L2(n)[:, None], 1e-9)
    def bit(s, o, d, r, col, flat=0.5, lift=0.0, roll=0.0, sx=1.0):
        """a button on the skin: an eye, a cheek, a nose"""
        p, n = s.skin(o, d); s.bits.append((p + n * lift, n, r, hexc(col), flat, roll, sx)); return s
    def line(s, pts, r, col): s.bits.append((pts, r, hexc(col))); return s

MATS = {}
def material(name, rough=0.75, metal=0.0):
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    a = m.node_tree.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; m.node_tree.links.new(a.outputs['Color'], b.inputs['Base Color'])
    MATS[name] = m; return m

def build(name, fig, lo, hi, cell, tris, unit=True, mat='treasure_vc', shade=1.0, aoR=0.12):
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / cell).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([fig.field(G[i:i + 400000]) for i in range(0, len(G), 400000)]).reshape(n)
    D = np.pad(D, 1, constant_values=cell * 4)
    v, f, _, _ = marching_cubes(D, 0.0); v = lo + (v - 1) * cell
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in v], [], [tuple(int(a) for a in q) for q in f]); me.update()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    if len(f) > tris:
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(f)
        dg = bpy.context.evaluated_depsgraph_get(); m2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data = m2; me = m2
    v = np.array([q.co[:] for q in me.vertices]); f = [tuple(p.vertices) for p in me.polygons]
    nr = fig.normal(v, cell * 0.7); col = fig.colour(v, cell * 0.8)
    ao = np.ones(len(v)); scale = aoR
    for q in (0.25, 0.6, 1.0): ao = np.minimum(ao, 0.35 + 0.65 * np.clip(fig.field(v + nr * scale * q) / (scale * q), 0, 1))
    shade *= fig.shade; ao = 1 - (1 - ao) * 0.75 * shade
    if unit or True: ao = ao * (1 - 0.28 * shade * np.clip(1 - (v[:, 1] - v[:, 1].min()) / (0.18 * (v[:, 1].max() - v[:, 1].min()) + 1e-6), 0, 1) * np.clip(0.4 - nr[:, 1], 0, 1))
    V, F, N, C = [tuple(q) for q in v], list(f), [tuple(q) for q in nr], [tuple(q) for q in col * ao[:, None]]
    # the small things on it
    for b in fig.bits:
        if len(b) == 3: # a drawn line (a closed eye, a smile, a string)
            pts, r, c = b; P = [np.array(q, float) for q in pts]; M = 6; base = len(V)
            for i, q in enumerate(P):
                t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t = t / (np.linalg.norm(t) + 1e-9)
                a = np.cross(t, [0, 1, 0] if abs(t[1]) < 0.9 else [1, 0, 0]); a /= np.linalg.norm(a); bb = np.cross(t, a)
                rr = r * (0.55 if i in (0, len(P) - 1) else 1)
                for k in range(M): u = a * math.cos(k * 2 * math.pi / M) + bb * math.sin(k * 2 * math.pi / M); V.append(tuple(q + u * rr)); N.append(tuple(u)); C.append(tuple(c))
            for i in range(len(P) - 1):
                for k in range(M): a0, a1 = base + i * M + k, base + i * M + (k + 1) % M; F.append((a0, a1, a1 + M, a0 + M))
            for e, s in ((0, -1), (len(P) - 1, 1)): F.append(tuple(base + e * M + k for k in (range(M) if s < 0 else range(M - 1, -1, -1)))[::-1] if False else tuple(base + e * M + k for k in (range(M - 1, -1, -1) if s < 0 else range(M))))
            continue
        p, nn, r, c, flat, roll, sx = b; up = np.array([0, 1.0, 0]) if abs(nn[1]) < 0.95 else np.array([0, 0, 1.0])
        x = np.cross(up, nn); x /= np.linalg.norm(x); y = np.cross(nn, x); x, y = x * math.cos(roll) + y * math.sin(roll), y * math.cos(roll) - x * math.sin(roll)
        A, B = 14, 6; base = len(V)
        for j in range(B + 1):
            th = math.pi * j / B
            for i in range(A):
                ph = 2 * math.pi * i / A; l = np.array([math.sin(th) * math.cos(ph) * sx, math.sin(th) * math.sin(ph), math.cos(th) * flat])
                V.append(tuple(p + (x * l[0] + y * l[1] + nn * l[2]) * r)); q = x * l[0] / sx + y * l[1] + nn * l[2] / max(flat, 0.05) ; N.append(tuple(q / (np.linalg.norm(q) + 1e-9))); C.append(tuple(c))
        for j in range(B):
            for i in range(A): a0, a1 = base + j * A + i, base + j * A + (i + 1) % A; F.append((a0, a0 + A, a1 + A, a1))
    V = np.array(V)
    if unit:
        y0, y1 = V[:, 1].min(), V[:, 1].max(); V = (V - [0, y0, 0]) / (y1 - y0)
    V2 = [(q[0], -q[2], q[1]) for q in V]; N2 = [(q[0], -q[2], q[1]) for q in N] # (Blender's z up)
    m3 = bpy.data.meshes.new(name); m3.from_pydata(V2, [], F); m3.validate(); m3.update()
    ca = m3.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); Cl = np.clip(np.array(C), 0, 1); Cl = lin(Cl) if PREVIEW else Cl # (the game takes a corner's colour as it is written, with no conversion)
    ca.data.foreach_set('color', np.concatenate([Cl, np.ones((len(Cl), 1))], 1).astype(np.float32).ravel())
    m3.polygons.foreach_set('use_smooth', [True] * len(m3.polygons)); m3.normals_split_custom_set_from_vertices(N2)
    bpy.data.objects.remove(ob); o = bpy.data.objects.new(name, m3); scene.collection.objects.link(o); m3.materials.append(material(mat)); return o

INK = '2b2430'
BLUSH = 'f2a0a0'
def face(g, c, z, w=0.09, h=0.0, r=0.018, cheeks=True, eye='open', col=INK, dy=0.0, far=2.0):
    """two eyes, two cheeks and a small mouth on the front of what stands round c, w apart, seen from +z"""
    c = np.array(c, float)
    for s in (-1, 1):
        p0, _ = g.skin(c, np.array([s * w, h, z], float), far)
        near = lambda ox, oy: p0 + np.array([ox, oy, 0]) - c # (a point of the skin a little way off)
        if eye == 'open': g.bit(c, near(0, 0), r, col, 0.5); g.bit(c, near(r * 0.34, r * 0.4), r * 0.3, 'ffffff', 0.5, r * 0.42)
        elif eye in ('shut', 'happy'):
            up = -1 if eye == 'shut' else 1; pts = []
            for i in range(9): a = -1 + i / 4; p, n = g.skin(c, near(a * r * 1.25, up * (1 - a * a) * r * 0.75), far); pts.append(p + n * r * 0.08)
            g.line(pts, r * 0.2, col)
        if cheeks: g.bit(c, near(s * r * 1.5, -r * 1.75), r * 0.95, BLUSH, 0.12, 0, 0, 1.25)
    return g
def mouth(g, c, d, w=0.02, col=INK, r=0.0045, smile=1.0, far=2.0):
    c = np.array(c, float); p0, _ = g.skin(c, d, far); pts = []
    for i in range(9): a = -1 + i / 4; p, n = g.skin(c, p0 + np.array([a * w, -(1 - a * a) * w * 0.55 * smile, 0]) - c, far); pts.append(p + n * r * 0.3)
    return g.line(pts, r, col)

# ================================================================ the treasures
T = {}
def treasure(f): T[f.__name__] = f; return f

@treasure
def pearl():
    # a pearl in a nightcap, yawning
    sheen = lambda p: hexc('f3eadf') + (np.clip(p[:, 1:2] - 0.2, -0.3, 0.4)) * np.array([0.05, 0.02, 0.12]) + (n3(p * 5)[:, None] - 0.5) * np.array([0.05, -0.02, 0.05])
    stripe = lambda p: np.where((np.sin((p[:, 1] * 1.0 + p[:, 0] * 0.35) * 44) > 0)[:, None], hexc('7fa6c9'), hexc('f1ecdf'))
    g = Fig(0.02); g.add(ball((0, 0.36, 0), 0.36), sheen)
    g.add(cut(egg((0, 0.62, -0.02), (0.29, 0.2, 0.29)), box((0, 0.4, 0), (1, 0.18, 1), 0)), stripe, 0.0)
    g.add(path([(0.02, 0.74, -0.02), (0.14, 0.88, -0.03), (0.29, 0.86, -0.02), (0.36, 0.72, 0.02)], [0.16, 0.1, 0.065, 0.045]), stripe, 0.05)
    g.add(torus((0, 0.585, -0.02), 0.275, 0.042), 'f6f1e6', 0.0); g.add(rough(ball((0.37, 0.66, 0.03), 0.065), 0.008, 22), 'f6f1e6', 0.0)
    face(g, (0, 0.36, 0), 1, 0.42, 0.14, 0.05, eye='shut')
    g.bit((0, 0.36, 0), (0, -0.22, 1), 0.062, '8c4a55', 0.35); g.bit((0, 0.36, 0), (0, -0.255, 1), 0.036, 'e58c93', 0.3, 0.014)
    return g, (-0.45, -0.03, -0.42), (0.5, 1.02, 0.42), 0.0085, 11000

@treasure
def hedgehog():
    fur, skin = '8a6a4c', 'ecd3b0'
    g = Fig(0.05); g.add(egg((0, 0.27, -0.03), (0.29, 0.27, 0.31)), fur)
    rng = np.random.default_rng(4); sp = []
    for i in range(150): # its spines, lying back
        z = 1 - 2 * (i + 0.5) / 150; a = i * 2.39996; r = math.sqrt(1 - z * z); d = np.array([r * math.cos(a), z, r * math.sin(a)])
        if d[2] > 0.35 or d[1] < -0.45: continue
        b = np.array([0, 0.27, -0.03]) + d * np.array([0.27, 0.25, 0.29]); t = b + (d * 0.6 + np.array([0, 0.18, -0.65])) * 0.105; sp.append(cap(b, t, 0.026, 0.006))
    tips = lambda p: hexc('6b4e38') + np.clip(n3(p * 30) - 0.3, 0, 1)[:, None] * 0.28
    g.add(join(*sp), tips, 0.012)
    g.add(egg((0, 0.25, 0.2), (0.2, 0.2, 0.17)), skin, 0.05); g.add(egg((0, 0.21, 0.38), (0.07, 0.06, 0.1)), skin, 0.06)
    for s in (-1, 1): g.add(ball((s * 0.17, 0.42, 0.16), 0.055), 'c99f79', 0.02); g.add(egg((s * 0.12, 0.04, 0.24), (0.055, 0.045, 0.075)), skin, 0.02); g.add(cap((s * 0.17, 0.2, 0.27), (s * 0.07, 0.16, 0.37), 0.036), skin, 0.02)
    # the mushroom it wears
    capc = lambda p: np.where((np.minimum.reduce([L2((p - np.array([0, 0.5, 0])) / L2(p - np.array([0, 0.5, 0]))[:, None] - np.array(q) / np.linalg.norm(q)) - r for q, r in (((0.1, 0.75, 0.75), 0.2), ((-0.75, 0.6, 0.45), 0.17), ((0.85, 0.5, 0.35), 0.19), ((-0.2, 1, -0.1), 0.2), ((0.5, 0.8, -0.6), 0.18), ((-0.6, 0.5, -0.7), 0.2), ((-0.35, 0.3, 0.95), 0.12), ((0.55, 0.28, 0.9), 0.13), ((0.2, 0.4, -1), 0.17), ((-1, 0.25, -0.1), 0.13), ((1, 0.25, -0.35), 0.12))]) < 0)[:, None], hexc('fbf3e4'), hexc('d5584a'))
    dome = cut(egg((0, 0.5, 0.0), (0.33, 0.3, 0.33), rot('x', 0.0)), box((0, 0.3, 0), (1, 0.2, 1), 0), 0.03)
    g.add(dome, capc, 0.0); g.add(cap((0, 0.42, 0), (0, 0.52, 0), 0.2), 'f3e6cf', 0.0)
    face(g, (0, 0.27, 0.14), 1, 0.52, 0.2, 0.034); g.bit((0, 0.21, 0.3), (0, 0.25, 1), 0.034, INK, 0.8)
    return g, (-0.4, -0.02, -0.45), (0.4, 0.84, 0.54), 0.0088, 12000

@treasure
def bunny():
    fur = lambda p: hexc('fdfbf8') - (n3(p * 16)[:, None] - 0.5) * 0.03
    red = lambda p: np.where((np.sin(p[:, 1] * 150) > 0.2)[:, None], hexc('d6605c'), hexc('c9504e'))
    g = Fig(0.05); g.shade = 0.42; g.add(egg((0, 0.2, 0), (0.22, 0.21, 0.2)), fur); g.add(egg((0, 0.47, 0.02), (0.205, 0.18, 0.18)), fur, 0.03)
    for s in (-1, 1):
        a, b = (s * 0.075, 0.6, 0.0), (s * 0.12, 0.9, -0.03)
        g.add(egg((s * 0.1, 0.76, -0.015), (0.058, 0.19, 0.036), rot('z', s * -0.14)), fur, 0.03); g.add(egg((s * 0.1, 0.76, 0.012), (0.03, 0.145, 0.018), rot('z', s * -0.14)), 'f3bcbc', 0.004)
        g.add(cap((s * 0.17, 0.29, 0.06), (s * 0.13, 0.24, 0.17), 0.05), fur, 0.02)
        g.add(egg((s * 0.115, 0.235, 0.215), (0.068, 0.066, 0.06)), red, 0.0); g.add(ball((s * 0.06, 0.27, 0.22), 0.028), red, 0.012); g.add(torus((s * 0.135, 0.245, 0.165), 0.046, 0.017, 'z'), 'f5efe2', 0.0)
        g.add(egg((s * 0.11, 0.035, 0.13), (0.075, 0.045, 0.11)), fur, 0.03)
    g.add(rough(ball((0, 0.14, -0.2), 0.075), 0.01, 20), fur, 0.02)
    g.line([(-0.135, 0.265, 0.17), (-0.17, 0.34, 0.1), (-0.13, 0.385, 0.02), (0, 0.375, -0.14), (0.13, 0.385, 0.02), (0.17, 0.34, 0.1), (0.135, 0.265, 0.17)], 0.011, 'd6605c')
    face(g, (0, 0.47, 0.02), 1, 0.42, 0.1, 0.027); g.bit((0, 0.47, 0.02), (0, -0.08, 1), 0.019, 'e79a9c', 0.7, 0, 0, 1.3); mouth(g, (0, 0.47, 0.02), (0, -0.2, 1), 0.022, r=0.0052)
    return g, (-0.3, -0.03, -0.32), (0.3, 1.0, 0.32), 0.0095, 8000

@treasure
def octopus():
    skin = lambda p: hexc('e58a72') + (n3(p * 9)[:, None] - 0.5) * 0.1 + np.clip(0.3 - p[:, 1:2], 0, 0.3) * 0.35
    g = Fig(0.05); g.add(egg((0, 0.46, 0), (0.27, 0.28, 0.26)), skin); g.add(egg((0, 0.24, 0), (0.2, 0.14, 0.2)), skin, 0.08)
    for i in range(8):
        a = (i + 0.5) * math.pi / 4; c, s = math.cos(a), math.sin(a); w = 0.3 if i % 2 else -0.3
        P, r = [], []
        for t in np.linspace(0, 1, 10): # out along the floor, and its tip curled up
            aa = a + w * t * t * 1.5; rr = 0.12 + 0.33 * math.sin(min(t, 0.86) / 0.86 * 1.45) - max(0, t - 0.7) * 0.25
            P.append((math.cos(aa) * rr, 0.045 + 0.15 * (1 - t) ** 3 + max(0, t - 0.62) * 0.26, math.sin(aa) * rr)); r.append(0.088 * (1 - t) + 0.024)
        g.add(path(P, r), skin, 0.03)
    # a captain's hat, a size too big
    navy, R = '2f3f63', rot('z', 0.16) @ rot('x', 0.1)
    c0 = np.array([0.02, 0.73, -0.01])
    g.add(egg(c0 + [0, 0.065, 0], (0.27, 0.09, 0.27), R), 'f6f2e8', 0.0); g.add(lathe([(0, -0.05), (0.205, -0.05), (0.215, 0.045), (0, 0.045)], c0, 0.006, R), navy, 0.0)
    g.add(cut(egg(c0 + [0.0, -0.055, 0.13], (0.2, 0.026, 0.19), R), box((0, 0.7, -0.22), (1, 1, 0.24), 0)), '1f2740', 0.0)
    g.add(lathe([(0, -0.012), (0.219, -0.012), (0.219, 0.006), (0, 0.006)], c0 + [0, -0.03, 0], 0.003, R), 'e3b650', 0.0)
    g.bit(c0, (0.0, 0.02, 1), 0.042, 'e3b650', 0.4)
    face(g, (0, 0.43, 0), 1, 0.42, 0.06, 0.046); mouth(g, (0, 0.43, 0), (0, -0.16, 1), 0.034, r=0.0075)
    return g, (-0.5, -0.03, -0.5), (0.5, 0.95, 0.5), 0.0125, 5600

@treasure
def fennec():
    fur, pale = '#e3b37a'[1:], 'f8ecd6'
    f = lambda p: hexc(fur) + (n3(p * 14)[:, None] - 0.5) * 0.06
    g = Fig(0.03); g.add(egg((0.06, 0.2, -0.08), (0.4, 0.215, 0.3)), f); g.add(egg((0.27, 0.2, 0.04), (0.2, 0.195, 0.21)), f, 0.02); g.add(egg((-0.24, 0.17, 0.02), (0.17, 0.17, 0.2)), f, 0.05)
    tl = [(0.42, 0.13, -0.08), (0.5, 0.12, 0.08), (0.44, 0.12, 0.25), (0.28, 0.12, 0.36), (0.1, 0.11, 0.41), (-0.06, 0.1, 0.42), (-0.16, 0.09, 0.41)]
    g.add(path(tl, [0.06, 0.09, 0.115, 0.12, 0.11, 0.08, 0.03]), lambda p: np.where((p[:, 0] < 0.08 + 0.03 * np.sin(p[:, 1] * 60))[:, None], hexc(pale), hexc('d9a468')), 0.0)
    g.add(egg((-0.3, 0.045, 0.33), (0.07, 0.045, 0.1)), pale, 0.02)
    g.add(egg((-0.19, 0.3, 0.24), (0.175, 0.145, 0.155)), f, 0.015); g.add(egg((-0.2, 0.245, 0.39), (0.06, 0.05, 0.085)), pale, 0.04)
    for s in (-1, 1): # the ears, awake
        c = np.array([-0.19 + s * 0.13, 0.53, 0.18]); R = rot('z', -s * 0.36)
        g.add(egg(c, (0.1, 0.23, 0.04), R), f, 0.03); g.add(egg(c + [0, -0.01, 0.03], (0.062, 0.175, 0.022), R), 'f2c9b4', 0.004)
        g.add(egg((-0.19 + s * 0.1, 0.245, 0.31), (0.07, 0.055, 0.06)), pale, 0.03)
    face(g, (-0.19, 0.31, 0.24), 1, 0.55, 0.14, 0.036, eye='shut'); g.bit((-0.2, 0.255, 0.34), (0, 0.15, 1), 0.022, INK, 0.8)
    return g, (-0.55, -0.03, -0.5), (0.66, 0.84, 0.58), 0.0115, 7500

@treasure
def lamb():
    wool = lambda p: hexc('fbfbfd') - np.clip(0.42 - p[:, 1:2], 0, 0.4) * np.array([0.32, 0.22, 0.08])
    g = Fig(0.03); rng = np.random.default_rng(2); B = []
    for i in range(58): # cloud, all of it
        z = 1 - 2 * (i + 0.5) / 58; a = i * 2.39996; r = math.sqrt(1 - z * z); d = np.array([r * math.cos(a), z, r * math.sin(a)])
        B.append(ball(np.array([0, 0.46, -0.05]) + d * np.array([0.27, 0.22, 0.31]), 0.085 + rng.random() * 0.045))
    g.add(join(egg((0, 0.46, -0.05), (0.29, 0.24, 0.33)), *B), wool)
    fc = 'e9d6c6'
    g.add(egg((0, 0.6, 0.3), (0.125, 0.145, 0.12), rot('x', 0.25)), fc, 0.012)
    for s in (-1, 1):
        g.add(egg((s * 0.185, 0.63, 0.25), (0.095, 0.04, 0.05), rot('z', -s * 0.35)), fc, 0.02)
        for z in (-0.2, 0.12): g.add(cap((s * 0.13, 0.3, z), (s * 0.13, 0.05, z), 0.045, 0.05), 'b79f92', 0.01)
    for q in ((0, 0.76, 0.24, 0.085), (0.08, 0.73, 0.22, 0.07), (-0.08, 0.73, 0.22, 0.07), (0.0, 0.72, 0.32, 0.055)): g.add(ball(q[:3], q[3]), wool, 0.02)
    # a last tuft of it in its mouth
    g.add(join(ball((0.05, 0.52, 0.45), 0.045), ball((0.1, 0.53, 0.46), 0.036), ball((0.14, 0.545, 0.45), 0.026)), 'ffffff', 0.01)
    face(g, (0, 0.6, 0.28), 1, 0.45, 0.22, 0.026, eye='happy'); g.bit((0, 0.58, 0.3), (0, 0.0, 1), 0.016, '9c7f78', 0.6, 0, 0, 1.4)
    return g, (-0.46, -0.02, -0.48), (0.46, 0.9, 0.53), 0.0122, 5200

@treasure
def droplet():
    water = lambda p: hexc('8fd0e6') + np.clip(p[:, 1:2] - 0.35, -0.4, 0.6) * np.array([0.3, 0.16, 0.08]) + np.clip(p[:, 0:1] * -0.25, -0.05, 0.08)
    g = Fig(0.12); g.add(egg((0, 0.32, 0), (0.33, 0.32, 0.32)), water); g.add(cap((0, 0.5, 0), (0.0, 0.8, 0), 0.19, 0.055), water, 0.14); g.add(path([(0, 0.8, 0), (0.035, 0.9, 0), (0.1, 0.945, 0)], [0.055, 0.035, 0.016]), water, 0.05)
    for s in (-1, 1): # its hands over its face
        g.add(cap((s * 0.3, 0.25, 0.12), (s * 0.14, 0.33, 0.33), 0.052, 0.058), 'a9deee', 0.02)
        for k in range(3): g.add(cap((s * 0.14, 0.33, 0.335), (s * (0.075 - k * 0.0) + s * k * 0.045 - s * 0.0, 0.415 - abs(k - 1) * 0.012, 0.325), 0.03, 0.022), 'a9deee', 0.012)
        g.add(egg((s * 0.13, 0.02, 0.1), (0.09, 0.045, 0.12)), 'a9deee', 0.03)
    face(g, (0, 0.32, 0), 1, 0.33, 0.32, 0.034, cheeks=False)
    for s in (-1, 1): g.bit((0, 0.32, 0), (s * 0.78, 0.1, 1), 0.055, 'f3a9b4', 0.14, 0, 0, 1.2)
    g.bit((0, 0.5, 0), (-0.55, 0.5, 0.75), 0.05, 'f4fcff', 0.2, 0, 0.7, 0.55); g.bit((0, 0.5, 0), (-0.68, 0.18, 0.7), 0.02, 'f4fcff', 0.2)
    return g, (-0.42, -0.04, -0.4), (0.42, 1.0, 0.46), 0.0115, 3600

@treasure
def bell():
    gold = lambda p: hexc('dba94a') + (n3(p * 7)[:, None] - 0.5) * 0.14 + np.clip(p[:, 1:2] - 0.5, -0.5, 0.3) * 0.18
    prof = [(0, 0.13), (0.34, 0.13), (0.37, 0.165), (0.335, 0.23), (0.27, 0.36), (0.235, 0.54), (0.2, 0.66), (0.11, 0.74), (0, 0.76)]
    g = Fig(0.02); g.add(lathe(prof, (0, 0, 0), 0.012), gold)
    g.add(torus((0, 0.235, 0), 0.337, 0.016), 'b9822f', 0.006); g.add(torus((0, 0.655, 0), 0.198, 0.014), 'b9822f', 0.006)
    g.add(torus((0, 0.83, 0), 0.075, 0.028, 'z'), 'b9822f', 0.02)
    g.add(ball((0, 0.11, 0), 0.085), '8a6a38', 0.0)
    for s in (-1, 1): g.add(cap((s * 0.13, 0.14, 0.05), (s * 0.13, 0.05, 0.05), 0.03), '8a5a3a', 0.0); g.add(egg((s * 0.13, 0.035, 0.09), (0.062, 0.04, 0.09)), '8a5a3a', 0.01)
    bow = '5f8f8a'
    g.add(join(egg((-0.085, 0.735, 0.16), (0.075, 0.05, 0.035), rot('z', 0.3)), egg((0.085, 0.735, 0.16), (0.075, 0.05, 0.035), rot('z', -0.3)), ball((0, 0.73, 0.17), 0.032)), bow, 0.01)
    face(g, (0, 0.45, 0), 1, 0.36, 0.06, 0.036); g.bit((0, 0.45, 0), (0, -0.2, 1), 0.026, '7a3b30', 0.5)
    # the hiccup
    for (x, y, z, r) in ((0.33, 0.62, 0.14, 0.036), (0.4, 0.73, 0.12, 0.026), (0.44, 0.82, 0.1, 0.018)): g.add(ball((x, y, z), r), 'dff1f2', 0.0)
    return g, (-0.42, -0.02, -0.42), (0.5, 0.95, 0.42), 0.0115, 4400

@treasure
def frog():
    skin = lambda p: hexc('86b45a') + (n3(p * 8)[:, None] - 0.5) * 0.1
    g = Fig(0.05); g.add(egg((0, 0.18, -0.02), (0.22, 0.18, 0.21)), skin); g.add(egg((0, 0.35, 0.03), (0.215, 0.135, 0.175)), skin, 0.06)
    g.add(egg((0, 0.16, 0.12), (0.155, 0.13, 0.1)), 'e9ecc2', 0.02)
    for s in (-1, 1):
        g.add(ball((s * 0.125, 0.47, 0.06), 0.072), skin, 0.02)
        g.add(egg((s * 0.215, 0.1, -0.02), (0.085, 0.1, 0.15)), skin, 0.03); g.add(egg((s * 0.225, 0.028, 0.13), (0.085, 0.03, 0.085)), skin, 0.02)
    g.add(path([(-0.15, 0.24, 0.12), (-0.2, 0.17, 0.2), (-0.13, 0.14, 0.26)], [0.045, 0.036, 0.04]), skin, 0.02)
    g.add(path([(0.16, 0.25, 0.12), (0.25, 0.25, 0.2), (0.24, 0.32, 0.24)], [0.045, 0.036, 0.042]), skin, 0.02)
    # a leaf for an umbrella
    stem = [(0.235, 0.22, 0.255), (0.24, 0.45, 0.24), (0.2, 0.68, 0.15), (0.1, 0.83, 0.04)]
    leaf = lambda p: np.where((np.abs(np.sin(np.arctan2(p[:, 2] - 0.03, p[:, 0] - 0.08) * 5)) < 0.09)[:, None], hexc('b9cf78'), hexc('4f8a4a') + (n3(p * 11)[:, None] - 0.5) * 0.08)
    g.add(path(stem, 0.018), '6d8f45', 0.0)
    g.add(cut(egg((0.08, 0.74, 0.03), (0.44, 0.17, 0.4), rot('z', 0.12)), egg((0.08, 0.7, 0.03), (0.46, 0.17, 0.42), rot('z', 0.12))), leaf, 0.0)
    for s in (-1, 1): g.bit((s * 0.125, 0.47, 0.06), (s * 0.15, 0.1, 1), 0.044, 'f7f4e2', 0.35); g.bit((s * 0.125, 0.47, 0.06), (s * 0.1, 0.08, 1), 0.026, INK, 0.5, 0.018); g.bit((0, 0.35, 0.03), (s * 0.68, -0.08, 1), 0.034, BLUSH, 0.15, 0, 0, 1.3)
    mouth(g, (0, 0.36, 0.03), (0, -0.1, 1), 0.07, r=0.0065, smile=0.6)
    return g, (-0.42, -0.02, -0.42), (0.56, 0.96, 0.48), 0.0095, 9000

@treasure
def crab():
    shell = lambda p: np.where((np.abs(np.sin(p[:, 1] * 34)) > 0.93)[:, None], hexc('5b86a8'), hexc('f4efe4'))
    red = lambda p: hexc('e27a5c') + (n3(p * 10)[:, None] - 0.5) * 0.1
    R = rot('x', -0.5) @ rot('z', 0.12); c = np.array([0, 0.36, -0.1])
    cup = [(0, 0), (0.15, 0), (0.17, 0.03), (0.26, 0.14), (0.31, 0.3), (0.335, 0.44), (0.3, 0.44), (0.27, 0.3), (0.22, 0.16), (0, 0.07)]
    g = Fig(0.03); tilt = rot('x', 0.95) # (on its side: its mouth forward)
    g.add(lathe(cup, (0, 0.3, -0.24), 0.012, tilt), lambda p: shell((p - np.array([0, 0.3, -0.24])) @ tilt), 0.0)
    H = tilt @ np.array([[0, 0, 0], [0.0, 0, 0], [0, 0, 0]])
    g.add(path([(0.27 + 0.17 * math.sin(a), 0.5 + 0.06 * math.cos(a) * -1 + 0.0 * a, -0.1 - 0.11 * math.cos(a) * -1) for a in np.linspace(0, math.pi, 11)], 0.03), 'f4efe4', 0.0)
    g.add(egg((0, 0.26, 0.14), (0.2, 0.17, 0.2)), red, 0.0)
    for s in (-1, 1):
        g.add(cap((s * 0.08, 0.38, 0.2), (s * 0.1, 0.53, 0.26), 0.026, 0.022), red, 0.02); g.add(ball((s * 0.1, 0.56, 0.265), 0.046), 'f7f4ea', 0.0); g.bit((s * 0.1, 0.56, 0.265), (0, 0.05, 1), 0.03, INK, 0.5)
        big = 1.25 if s > 0 else 0.95
        g.add(path([(s * 0.16, 0.2, 0.22), (s * 0.29, 0.16, 0.3), (s * 0.27, 0.2, 0.4)], [0.045, 0.04, 0.05]), red, 0.02)
        g.add(cut(egg((s * 0.24, 0.24, 0.47), (0.075 * big, 0.065 * big, 0.1 * big), rot('y', -s * 0.35)), cap((s * 0.215, 0.25, 0.49), (s * 0.17, 0.29, 0.66), 0.008, 0.06)), red, 0.02)
        for k in range(3): z = 0.2 - k * 0.09; g.add(path([(s * 0.14, 0.18, z), (s * (0.31 + k * 0.02), 0.2, z + 0.04 - k * 0.05), (s * (0.4 + k * 0.01), 0.02, z + 0.06 - k * 0.09)], [0.036, 0.03, 0.014]), red, 0.015)
    mouth(g, (0, 0.27, 0.14), (0, 0.02, 1), 0.04, r=0.0075); g.bit((0, 0.27, 0.14), (0.42, 0.06, 1), 0.026, BLUSH, 0.15, 0, 0, 1.3); g.bit((0, 0.27, 0.14), (-0.42, 0.06, 1), 0.026, BLUSH, 0.15, 0, 0, 1.3)
    return g, (-0.52, -0.02, -0.46), (0.54, 0.88, 0.66), 0.0105, 8500

@treasure
def star():
    gold = lambda p: hexc('ffdf8a') + np.clip(p[:, 1:2] - 0.5, -0.5, 0.4) * 0.12
    def five(p):
        q = p - np.array([0, 0.52, 0]); a = np.arctan2(q[:, 0], q[:, 1]); k = 2 * math.pi / 5; a = np.abs((a + k / 2) % k - k / 2); r = np.sqrt(q[:, 0] ** 2 + q[:, 1] ** 2)
        x, y = r * np.cos(a), r * np.sin(a); ra, rb = 0.44, 0.23; A = np.array([ra, 0]); B = np.array([rb * math.cos(k / 2), rb * math.sin(k / 2)]); e = B - A
        n = np.array([e[1], -e[0]]); n = n / np.linalg.norm(n); n = n if n @ A > 0 else -n
        d2 = (x - A[0]) * n[0] + (y - A[1]) * n[1]; return np.sqrt(np.maximum(d2 + 0.05, 0) ** 2 + np.maximum(np.abs(q[:, 2]) - 0.05, 0) ** 2) + np.minimum(np.maximum(d2 + 0.05, np.abs(q[:, 2]) - 0.05), 0) - 0.085
    g = Fig(0.03); g.add(five, gold)
    # its blanket: round its shoulders, held shut
    check = lambda p: np.where((p[:, 1] < 0.1)[:, None], hexc('f3efe2'), hexc('8ba4cf') + (n3(p * 9)[:, None] - 0.5) * 0.07) # (soft blue wool, a cream hem)
    bl = lathe([(0, 0.0), (0.33, 0.0), (0.36, 0.05), (0.33, 0.22), (0.28, 0.36), (0.24, 0.45), (0.21, 0.45), (0.25, 0.34), (0.29, 0.2), (0.3, 0.06), (0, 0.04)], (0, 0, 0), 0.02)
    g.add(cut(lambda p: bl(p * np.array([0.92, 1, 1.25])) * 0.8, cap((0, 0.62, 0.34), (0, 0.36, 0.42), 0.2, 0.03)), check, 0.0)
    g.add(ball((0, 0.315, 0.225), 0.035), gold, 0.02)
    face(g, (0, 0.57, 0), 1, 0.72, 0.12, 0.034, eye='shut'); mouth(g, (0, 0.57, 0), (0, -0.2, 1), 0.026, r=0.006, smile=1.2)
    return g, (-0.5, -0.03, -0.4), (0.5, 1.08, 0.42), 0.009, 11000

@treasure
def whale():
    blue = lambda p: np.where((p[:, 1] < 0.24 + 0.05 * np.sin(p[:, 2] * 5))[:, None], hexc('f0ece2') - (np.sin(p[:, 0] * 95) > 0.55)[:, None] * 0.09, hexc('5f86ae') + (n3(p * 7)[:, None] - 0.5) * 0.09)
    g = Fig(0.07); g.add(egg((0, 0.34, 0.08), (0.34, 0.31, 0.4)), blue); g.add(path([(0, 0.33, -0.18), (0, 0.38, -0.42), (0, 0.55, -0.56)], [0.2, 0.11, 0.055]), blue, 0.1)
    for s in (-1, 1): g.add(egg((s * 0.13, 0.63, -0.6), (0.15, 0.035, 0.085), rot('z', s * 0.45) @ rot('y', s * 0.5)), '5f86ae', 0.04); g.add(egg((s * 0.37, 0.2, 0.1), (0.15, 0.035, 0.085), rot('z', s * -0.5) @ rot('y', s * 0.4)), '557a9f', 0.03)
    # a little lantern hat, lit
    g.add(lathe([(0, 0), (0.15, 0), (0.155, 0.02), (0.1, 0.03), (0.095, 0.03), (0.095, 0.15), (0.12, 0.155), (0, 0.23)], (0, 0.63, 0.06), 0.008), lambda p: np.where(((p[:, 1] > 0.665) & (p[:, 1] < 0.775))[:, None], hexc('ffe7a0'), hexc('8a5a3a')), 0.0)
    g.add(torus((0, 0.885, 0.06), 0.026, 0.009, 'z'), '8a5a3a', 0.004)
    face(g, (0, 0.34, 0.08), 1, 0.5, 0.14, 0.036); mouth(g, (0, 0.34, 0.08), (0, -0.1, 1), 0.055, r=0.0075)
    return g, (-0.55, -0.02, -0.74), (0.55, 0.95, 0.53), 0.0105, 7500

# ================================================================ what they are hidden in (real size, m)
Hd = {}
def hiding(f): Hd[f.__name__] = f; return f
def stone(a='8d8b84', b='6f6e6a', f=1.4, s=0): return lambda p: hexc(a) + (hexc(b) - hexc(a)) * np.clip(n3(p * f, s) * 1.6 - 0.3, 0, 1)[:, None] + (n3(p * f * 9, s + 3)[:, None] - 0.5) * 0.07
def mossy(base, m='6d7f45', lo=0.35, k=3.0):
    def c(p, base=base): w = np.clip((n3(p * 1.9, 9) - lo) * k, 0, 1)[:, None]; return base(p) * (1 - w) + hexc(m) * w
    return c

@hiding
def clam():
    # a giant clam standing open on the floor: two scalloped halves, a ruffled blue-green mantle inside the lips
    g = Fig(0.03); A = 0.5; cA, sA = math.cos(A), math.sin(A) # (each half leans out this far from the hinge along the floor)
    wv = lambda x: 0.075 * np.cos(x * 8.2)
    def half(s):
        def f(p):
            x, y, z = p[:, 0], p[:, 1] * cA + s * p[:, 2] * sA, -p[:, 1] * sA + s * p[:, 2] * cA # up the valve, and out from its open side
            w = wv(x) * np.clip(y / 0.9, 0, 1.2); z = z - w * 0.9; y = y - 0.3 * w
            o = (L2(np.stack([x / 1.0, (y - 0.42) / 0.62, z / 0.34], -1)) - 1) * 0.34; i = (L2(np.stack([x / 0.93, (y - 0.44) / 0.565, z / 0.275], -1)) - 1) * 0.275
            return np.maximum(np.maximum(o, -i), -(z + 0.015))
        return f
    out = lambda p: hexc('d9cdb8') - (np.clip(np.sin(p[:, 1] * 26 + n3(p * 3) * 3), 0, 1) * 0.16)[:, None] * np.array([0.6, 0.8, 1]) - np.clip(n3(p * 2.2, 5) - 0.55, 0, 1)[:, None] * np.array([0.5, 0.3, 0.45])
    for s in (-1, 1): g.add(half(s), out, 0.0)
    man = lambda p: hexc('2f8f96') + (np.clip(np.sin(p[:, 0] * 30 + n3(p * 9) * 6), 0, 1))[:, None] * np.array([0.12, 0.28, 0.3])
    for s in (-1, 1):
        P = []
        for th in np.linspace(0.12, math.pi - 0.12, 25):
            x = math.cos(th) * 0.9; w = float(wv(x)); y = 0.42 + 0.54 * math.sin(th) + 0.3 * w; z = w * 0.9 + 0.05; P.append((x, y * cA - z * sA, s * (y * sA + z * cA)))
        g.add(path(P, 0.07), man, 0.02)
    g.add(egg((0, 0.13, 0), (0.7, 0.14, 0.2)), 'e9b9a6', 0.05)
    return g, (-1.15, -0.12, -0.95), (1.15, 1.1, 0.95), 0.028, 9000

@hiding
def stump():
    bark = lambda p: mossy(lambda q: hexc('6b5138') + (n3(np.stack([np.arctan2(q[:, 2], q[:, 0]) * 9, q[:, 1] * 1.6, q[:, 1] * 0], -1), 2)[:, None] - 0.5) * 0.3, '5f7a3a', 0.42)(p)
    def rings(p):
        r = np.sqrt(p[:, 0] ** 2 + p[:, 2] ** 2) + n3(p * 3) * 0.05; return hexc('c79f6c') - (np.sin(r * 75) > 0.35)[:, None] * np.array([0.12, 0.12, 0.1])
    g = Fig(0.12); body = lathe([(0, -0.2), (0.62, -0.2), (0.5, 0.12), (0.45, 0.42), (0.46, 0.62), (0, 0.62)], (0, 0, 0), 0.0)
    lob = lambda p: body(p) - 0.035 * np.sin(np.arctan2(p[:, 2], p[:, 0]) * 9 + p[:, 1] * 2) - (n3(np.stack([p[:, 0] * 6, p[:, 1] * 1.4, p[:, 2] * 6], -1)) - 0.5) * 0.06
    g.add(lob, bark)
    for i in range(6): a = i * 1.047 + 0.3; g.add(path([(math.cos(a) * 0.4, 0.14, math.sin(a) * 0.4), (math.cos(a) * 0.75, 0.02, math.sin(a) * 0.75), (math.cos(a + 0.15) * 1.05, -0.09, math.sin(a + 0.15) * 1.05)], [0.15, 0.1, 0.05]), bark, 0.12)
    g.add(lathe([(0, 0.6), (0.415, 0.6), (0.415, 0.635), (0, 0.635)], (0, 0, 0), 0.0), rings, 0.0)
    # the hollow in its side, a door to somebody
    H = Fig(0); inner = lambda p: g.field(p)
    k = Fig(0.0); hole = egg((0, 0.24, 0.46), (0.19, 0.25, 0.34))
    k.add(cut(g.field, hole, 0.03), lambda p: np.where((hole(p) < 0.03)[:, None], hexc('2c2118'), g.colour(p, 0.03)))
    # the little roofs all round
    rng = np.random.default_rng(8)
    for i in range(15):
        a = i * 2 * math.pi / 15 + rng.random() * 0.2; r = 1.42 + rng.random() * 0.14; s = 0.7 + rng.random() * 0.75; x, z = math.cos(a) * r, math.sin(a) * r
        k.add(cap((x, -0.1, z), (x + 0.01, 0.13 * s, z), 0.03 * s, 0.024 * s), 'efe3cc', 0.0)
        k.add(cut(egg((x, 0.12 * s, z), (0.1 * s, 0.085 * s, 0.1 * s)), box((x, 0.12 * s - 0.2, z), (0.3, 0.2, 0.3), 0)), 'c8503f' if i % 4 else 'd98a45', 0.0)
    return k, (-1.75, -0.12, -1.75), (1.75, 0.72, 1.75), 0.032, 9000

@hiding
def snowman():
    snow = lambda p: hexc('f4f7fb') - np.clip(n3(p * 5) - 0.45, 0, 1)[:, None] * np.array([0.16, 0.11, 0.04])
    g = Fig(0.05); g.add(rough(egg((0, 0.42, 0), (0.56, 0.5, 0.54)), 0.012, 4), snow); g.add(rough(ball((0, 1.07, 0), 0.37), 0.01, 5), snow, 0.04); g.add(rough(ball((0, 1.56, 0.01), 0.265), 0.008, 6), snow, 0.03)
    g.add(rough(egg((0, -0.02, 0), (0.85, 0.12, 0.8)), 0.02, 3), snow, 0.12)
    kn = lambda p: np.where((np.sin((p[:, 0] + p[:, 2] + p[:, 1] * 0.5) * 46) > 0)[:, None], hexc('557f8c'), hexc('e9e1cd'))
    g.add(torus((0, 1.33, 0.01), 0.235, 0.066), kn, 0.0); g.add(path([(0.15, 1.31, 0.2), (0.2, 1.12, 0.33), (0.19, 0.95, 0.37)], [0.06, 0.06, 0.07]), kn, 0.02)
    g.add(lathe([(0, 0), (0.29, 0), (0.29, 0.025), (0.19, 0.03), (0.175, 0.25), (0, 0.25)], (0.0, 1.76, 0), 0.012, rot('z', 0.12)), '3a3a44', 0.0); g.add(lathe([(0, 0.035), (0.196, 0.035), (0.192, 0.085), (0, 0.085)], (0, 1.76, 0), 0.005, rot('z', 0.12)), 'a8574c', 0.0)
    for s in (-1, 1): # twig arms, both behind its back
        g.add(path([(s * 0.3, 1.15, -0.08), (s * 0.58, 0.98, -0.26), (s * 0.34, 0.86, -0.52)], [0.026, 0.022, 0.016]), '5a4330', 0.0); g.add(path([(s * 0.42, 0.9, -0.44), (s * 0.3, 0.98, -0.5)], [0.012, 0.008]), '5a4330', 0.0)
    for s in (-1, 1): g.bit((0, 1.57, 0), (s * 0.32, 0.18, 1), 0.034, '26262c', 0.6)
    for i in range(5): a = -0.42 + i * 0.21; g.bit((0, 1.57, 0), (a, -0.3 - 0.1 * (1 - (a / 0.42) ** 2), 1), 0.017, '26262c', 0.6)
    for y in (1.16, 1.0): g.bit((0, y, 0), (0, 0, 1), 0.028, '26262c', 0.6)
    return g, (-0.95, -0.12, -0.9), (0.95, 2.08, 0.9), 0.027, 6500

@hiding
def wreck():
    # a small rowing boat gone down by the head, half full of sand, a plank out of its side
    wood = lambda p: hexc('6d5b46') + (n3(np.stack([p[:, 0] * 1.3, p[:, 1] * 15, p[:, 2] * 15], -1))[:, None] - 0.5) * 0.2 + np.clip(n3(p * 2.4, 4) - 0.5, 0, 1)[:, None] * np.array([-0.25, 0.12, -0.02])
    R = rot('x', 0.34) @ rot('z', 0.1)
    def hull(p):
        q = (p - np.array([0, 0.42, 0])) @ R; x = q[:, 0] / 1.9; w = 0.74 * np.sqrt(np.clip(1 - np.clip(np.abs(x), 0, 1) ** 2.6, 0.0004, 1)); dep = 0.55 - 0.16 * x * x
        y = q[:, 1] + 0.12 * x * x * -1; o = np.sqrt((q[:, 2] / w) ** 2 + (np.minimum(y - 0.18, 0) / dep) ** 2) - 1; o = np.maximum(o * 0.42, np.abs(q[:, 0]) - 1.86)
        return np.maximum(np.maximum(o, -(o + 0.055)), y - 0.2)
    def st(p): return (p - np.array([0, 0.42, 0])) @ R
    planks = lambda p: hull(p) + 0.008 * (np.sin(st(p)[:, 1] * 44) > 0.93)
    g = Fig(0.0); hole = egg((0.5, 0.3, 0.75), (0.34, 0.15, 0.35)); g.add(cut(planks, hole), wood)
    for x in (-0.85, 0.05, 0.95): g.add(cut(lambda p, x=x: box((x, 0.06, 0), (0.12, 0.022, 0.7), 0.006)(st(p)), lambda p: hull(p) * 0 + np.where(np.abs(st(p)[:, 2]) > 0.74 * np.sqrt(np.clip(1 - np.clip(np.abs(st(p)[:, 0] / 1.9), 0, 1) ** 2.6, 0, 1)), -1, 1)), wood, 0.0)
    for x in (-1.3, -0.45, 0.45, 1.3): g.add(lambda p, x=x: np.maximum(np.maximum(np.abs(st(p)[:, 0] - x) - 0.03, hull(p) - 0.02), -(hull(p) + 0.075)) , wood, 0.0)
    g.add(rough(egg((-0.35, 0.1, 0.0), (1.25, 0.2, 0.5), R), 0.02, 4), 'd9cba4', 0.0)
    g.add(cap((1.0, 0.66, -0.35), (2.0, 0.02, -1.15), 0.03, 0.03), wood, 0.0); g.add(box((2.02, 0.03, -1.17), (0.3, 0.015, 0.09), 0.01, rot('y', 0.67)), wood, 0.0) # an oar let go
    rng = np.random.default_rng(3)
    for i in range(16): # barnacles
        a = rng.random() * 6.28; p, n = Fig(0).add(hull, 'ffffff').skin((rng.random() * 2 - 1, 0.35, 0), (0.2 * math.cos(a), math.sin(a) * 0.3, math.cos(a)), 1.6)
        if p[1] > 0.05 and abs(p[2]) < 1: g.bits.append((p, n, 0.03 + rng.random() * 0.035, hexc('d8d2c2'), 0.8, 0, 1))
    return g, (-2.1, -0.15, -1.35), (2.4, 1.35, 1.2), 0.034, 9000

@hiding
def ribs():
    bone = lambda p: hexc('efe5cf') - np.clip(n3(p * 1.6) - 0.4, 0, 1)[:, None] * np.array([0.16, 0.2, 0.26]) - (n3(p * 9)[:, None] - 0.5) * 0.07
    g = Fig(0.05); sp = [(x, 0.12 + 0.05 * math.sin(x * 1.3), 0.06 * math.sin(x)) for x in np.linspace(-3.4, 3.6, 22)]
    for i, q in enumerate(sp[:-3]): r = 0.17 * (1 - 0.6 * i / 22); g.add(egg((q[0], q[1], q[2]), (0.12, r, r * 1.15)), bone, 0.03); g.add(cap((q[0], q[1], q[2]), (q[0] + 0.1, q[1] + r * 2.0, q[2]), 0.045, 0.02), bone, 0.04)
    for i in range(8): # the great ribs, standing up out of the sand and leaning in
        x = -2.1 + i * 0.52; h = 1.75 * (1 - ((i - 2.6) / 7.5) ** 2); w = 1.15 * (1 - ((i - 2.6) / 8.5) ** 2)
        for s in (-1, 1):
            if (i, s) in ((5, 1),): h2 = h * 0.45
            else: h2 = h
            P = [(x + 0.12 * k, -0.05 + h2 * math.sin(min(k, 3.3) / 4 * math.pi * 0.62) , s * (w * math.sin((k + 1.2) / 5.2 * math.pi) * 0.95 + 0.12)) for k in np.linspace(0, 4, 7)]
            g.add(path(P, [0.085, 0.09, 0.085, 0.075, 0.066, 0.05, 0.03]), bone, 0.03)
    # the skull, long as a door, chin in the sand
    g.add(egg((-4.1, 0.34, 0), (0.62, 0.44, 0.58)), bone, 0.12); g.add(cap((-4.3, 0.36, 0), (-6.1, 0.06, 0), 0.32, 0.09), bone, 0.2)
    for s in (-1, 1): g.add(path([(-3.9, 0.12, s * 0.62), (-4.9, 0.08, s * 0.66), (-6.1, 0.02, s * 0.16)], [0.12, 0.1, 0.05]), bone, 0.04)
    k = Fig(0.0); eyes = join(ball((-4.25, 0.4, 0.56), 0.17), ball((-4.25, 0.4, -0.56), 0.17)); k.add(cut(g.field, eyes, 0.04), lambda p: g.colour(p, 0.05))
    return k, (-6.4, -0.12, -1.6), (3.9, 2.05, 1.6), 0.062, 11000

@hiding
def cairn():
    rng = np.random.default_rng(12); g = Fig(0.0); y = 0.0; r = 0.52; i = 0
    while y < 1.05: # flat stones, one on another, not much taller than a child
        h = 0.11 + rng.random() * 0.07; a = rng.random() * 6; c = (rng.normal() * 0.03, y + h * 0.9, rng.normal() * 0.03)
        g.add(rough(egg(c, (r * (0.92 + rng.random() * 0.2), h, r * (0.8 + rng.random() * 0.25)), rot('y', a) @ rot('z', rng.normal() * 0.05)), 0.016, 5, i), stone('9a968c', '77756f', 2, i) if i % 3 else stone('a89c88', '857b6a', 2, i), 0.0); y += h * 1.72; r *= 0.84; i += 1
    for k in range(9): a = k * 0.7 + rng.random() * 0.4; q = 0.72 + rng.random() * 0.45; g.add(rough(egg((math.cos(a) * q, 0.03, math.sin(a) * q), (0.15 + rng.random() * 0.12, 0.09, 0.14 + rng.random() * 0.1), rot('y', a * 3)), 0.012, 7, k), mossy(stone('97948b', '73716b', 3, k)), 0.0)
    # a string of faded flags from its top
    g.add(cap((0, y, 0), (0.03, y + 0.5, 0), 0.018, 0.014), '6b5138', 0.0)
    return g, (-1.4, -0.1, -1.4), (1.4, 1.75, 1.4), 0.034, 7000

@hiding
def shelf():
    # a ledge of wet rock behind the falling water, moss along it, and a bowl worn in it
    g = Fig(0.1); g.add(rough(egg((0, -0.28, 0), (1.5, 0.5, 0.95)), 0.05, 1.7), mossy(stone('6c6f6e', '4d5050', 1.6), '6f9147', 0.3)); g.add(rough(egg((-0.95, -0.05, -0.35), (0.6, 0.5, 0.5)), 0.05, 2), mossy(stone('6c6f6e', '4d5050', 1.6), '6f9147', 0.3)); g.add(rough(egg((0.85, 0.0, -0.5), (0.7, 0.62, 0.45)), 0.05, 2, 3), mossy(stone('6c6f6e', '4d5050', 1.6), '6f9147', 0.3))
    return g, (-1.8, -0.75, -1.1), (1.8, 0.75, 1.1), 0.045, 5200

@hiding
def seabell():
    bronze = lambda p: hexc('6d7f6a') + (n3(p * 2.2)[:, None] - 0.5) * np.array([0.42, 0.2, 0.1]) + (n3(p * 11, 3)[:, None] - 0.5) * 0.1
    R = rot('x', -1.18) @ rot('z', 0.2); prof = [(0.78, 0), (0.92, 0.0), (0.9, 0.12), (0.76, 0.4), (0.66, 0.85), (0.6, 1.15), (0.42, 1.34), (0, 1.4), (0, 1.3), (0.38, 1.25), (0.52, 1.1), (0.58, 0.82), (0.68, 0.38)]
    c = np.array([0, 0.62, 0.45]); g = Fig(0.02); g.add(rough(lathe(prof, c, 0.012, R), 0.012, 5), bronze)
    q = lambda v: c + R @ np.array(v, float)
    for h, r in ((0.14, 0.885), (1.12, 0.615)):
        pts = [tuple(q((math.cos(a) * r, h, math.sin(a) * r))) for a in np.linspace(0, 2 * math.pi, 25)]; g.add(path(pts, 0.026), bronze, 0.01)
    g.add(path([tuple(q((-0.16, 1.36, 0))), tuple(q((-0.14, 1.6, 0))), tuple(q((0.14, 1.6, 0))), tuple(q((0.16, 1.36, 0)))], 0.06), bronze, 0.03)
    rng = np.random.default_rng(5); f0 = Fig(0).add(lathe(prof, c, 0.012, R), 'ffffff')
    for i in range(22):
        a = rng.random() * 6.28; p, n = f0.skin(tuple(q((0, 0.3 + rng.random() * 0.8, 0))), tuple(R @ np.array([math.cos(a), 0, math.sin(a)])), 1.6)
        if p[1] > 0.2: g.bits.append((p, n, 0.03 + rng.random() * 0.045, hexc(['d9d0bd', 'c98a7a', 'e2d9c8'][i % 3]), 0.8, 0, 1))
    return g, (-1.6, -0.15, -1.75), (1.6, 1.75, 1.6), 0.036, 8000

@hiding
def log():
    bark = lambda p: mossy(lambda q: hexc('57483a') + (n3(np.stack([q[:, 0] * 1.4, q[:, 1] * 9, q[:, 2] * 9], -1))[:, None] - 0.5) * 0.22, '6b8a42', 0.36)(p)
    ax = lambda p: np.sqrt((p[:, 1] - 0.42 - 0.03 * np.sin(p[:, 0] * 1.4)) ** 2 + (p[:, 2] - 0.06 * np.sin(p[:, 0])) ** 2)
    def tube(p):
        th = np.arctan2(p[:, 1] - 0.42, p[:, 2]); r = 0.52 + 0.035 * np.sin(th * 7 + p[:, 0] * 0.6) + (n3(np.stack([p[:, 0] * 1.2, th * 2.5, th * 0], -1)) - 0.5) * 0.08; a = ax(p); e = 1.75 + (n3(np.stack([th * 2, th * 0, p[:, 0] * 0], -1), 4) - 0.5) * 0.35
        return np.maximum(np.maximum(a - r, -(a - (r - 0.1))), np.abs(p[:, 0]) - e) * 0.85
    g = Fig(0.05); g.add(tube, lambda p: np.where((ax(p) < 0.455)[:, None], hexc('3a2c20') + (n3(p * 8)[:, None] - 0.5) * 0.06, bark(p)))
    g.add(path([(0.6, 0.85, 0.1), (0.85, 1.2, 0.22), (1.05, 1.42, 0.2)], [0.12, 0.085, 0.04]), bark, 0.08); g.add(path([(-0.9, 0.7, -0.35), (-1.1, 0.95, -0.62)], [0.09, 0.05]), bark, 0.06)
    for i, (x, a) in enumerate(((-0.4, 0.75), (-0.15, 0.95), (0.15, 0.7), (1.15, 1.0))): g.add(cut(egg((x, 0.42 + math.sin(a) * 0.55, math.cos(a) * 0.55), (0.17, 0.05, 0.15)), box((x, 0.36 + math.sin(a) * 0.55 - 0.1, math.cos(a) * 0.55), (0.4, 0.1, 0.4), 0)), 'd9a05c' if i % 2 else 'c98a50', 0.0)
    return g, (-2.1, -0.14, -0.95), (2.1, 1.52, 0.95), 0.038, 7600

@hiding
def head():
    # a great stone face lying on its cheek on the sea floor, eyes shut, listening
    st = mossy(stone('90938c', '6c706c', 0.9), '7c8a62', 0.5, 2.4)
    R = rot('x', -1.18) @ rot('y', 0.42); up = lambda v: R @ np.array(v, float)
    W = lambda f: (lambda p: f(p @ R)) # (sculpted upright, then laid down)
    b = Fig(0.22); b.add(egg((0, 0, 0), (1.15, 1.6, 1.25)), st); b.add(egg((0, -0.95, 0.35), (0.85, 0.72, 0.85)), st, 0.4)
    b.add(cap((0, 0.35, 1.12), (0, -0.28, 1.48), 0.13, 0.24), st, 0.2) # nose
    for s in (-1, 1):
        b.add(cap((s * 0.22, 0.52, 1.08), (s * 0.85, 0.42, 0.78), 0.13, 0.1), st, 0.16); b.add(egg((s * 0.46, 0.14, 1.0), (0.27, 0.14, 0.17)), st, 0.06) # brows, shut lids
        b.add(cut(egg((s * 1.14, 0.02, 0.05), (0.17, 0.52, 0.36)), egg((s * 1.3, 0.05, 0.08), (0.13, 0.33, 0.2)), 0.06), st, 0.06) # ears
        b.add(egg((s * 0.5, -0.42, 0.95), (0.35, 0.3, 0.25)), st, 0.3)
    b.add(cap((-0.24, -0.72, 1.2), (0.24, -0.72, 1.2), 0.085), st, 0.05); b.add(cap((-0.2, -0.9, 1.17), (0.2, -0.9, 1.17), 0.1), st, 0.05)
    lids = join(*[cap((s * 0.23, 0.07, 1.19), (s * 0.68, 0.07, 1.04), 0.025) for s in (-1, 1)]); crack = path([(0.3, 1.5, 0.9), (0.52, 1.1, 0.95), (0.42, 0.75, 1.05), (0.7, 0.4, 0.95)], 0.028)
    g = Fig(0.0); g.add(rough(cut(W(b.field), W(join(lids, crack)), 0.03), 0.02, 2.2), lambda p: st(p))
    off = np.array([0, 0.75, 0]); f = g.parts[0][0]; h = Fig(0.1); h.add(lambda p: f(p - off), lambda p: st(p))
    return h, (-2.5, -0.15, -2.1), (2.5, 2.25, 2.1), 0.058, 9500

@hiding
def salt():
    # a bed of salt grown up in cubes, white and faintly rose
    rng = np.random.default_rng(21); g = Fig(0.0); c = lambda p: hexc('f3efee') - np.clip(n3(p * 2.4) - 0.5, 0, 1)[:, None] * np.array([0.02, 0.16, 0.12]) + (n3(p * 13)[:, None] - 0.5) * 0.04
    for i in range(46):
        a = i * 2.39996; r = 0.42 + 0.115 * i ** 0.62; s = (0.3 - 0.0045 * i) * (0.7 + rng.random() * 0.6); R = rot('y', rng.random() * 6) @ rot('x', rng.normal() * 0.35) @ rot('z', rng.normal() * 0.35)
        g.add(box((math.cos(a) * r, s * 0.45 * (1.25 - r * 0.35), math.sin(a) * r), (s * 0.62, s * 0.62, s * 0.62), 0.012, R), c, 0.0)
    g.add(egg((0, -0.03, 0), (1.9, 0.1, 1.9)), c, 0.05)
    return g, (-2.0, -0.08, -2.0), (2.0, 0.62, 2.0), 0.034, 8000

@hiding
def hut():
    # a house the size of a lamb, a lamp over the door, round the back where nobody looks
    wall = lambda p: np.where((np.abs(((p[:, 1] * 7.4) % 1) - 0.5) > 0.44)[:, None], hexc('b9ad98'), hexc('e6dcc8') + (n3(np.stack([p[:, 0] * 3, p[:, 1] * 22, p[:, 2] * 3], -1))[:, None] - 0.5) * 0.09)
    roof = lambda p: hexc('4f7f86') + (np.sin(p[:, 0] * 30) > 0.6)[:, None] * -0.08 + (n3(p * 6)[:, None] - 0.5) * 0.09
    def body(p): q = np.abs(p[:, 0]); g = (p[:, 1] - 0.98) * 0.72 + q * 0.7; return np.maximum(np.maximum(q - 0.5, np.maximum(-(p[:, 1] + 0.1), g)), np.abs(p[:, 2]) - 0.55)
    door = lambda p: np.maximum(np.maximum(np.where(p[:, 1] > 0.42, np.sqrt(p[:, 0] ** 2 + (p[:, 1] - 0.42) ** 2) - 0.27, np.abs(p[:, 0]) - 0.27), -(p[:, 1] - 0.05)), -(p[:, 2] + 0.35))
    g = Fig(0.0); g.add(cut(body, door), lambda p: np.where(((p[:, 2] < 0.5) & (np.abs(p[:, 0]) < 0.29) & (p[:, 1] < 0.72) & (p[:, 1] > 0.03) & (p[:, 2] > -0.38))[:, None], hexc('8c5a34'), wall(p)))
    for s in (-1, 1): g.add(box((s * 0.33, 0.83, 0.02), (0.47, 0.035, 0.7), 0.012, rot('z', s * -0.77)), roof, 0.0)
    g.add(cap((0, 1.13, -0.68), (0, 1.13, 0.72), 0.045), '3f666c', 0.0); g.add(box((0, 0.02, 0.72), (0.36, 0.045, 0.16), 0.01), '8f8a80', 0.0)
    g.add(path([(0, 0.86, 0.55), (0, 0.9, 0.68), (0, 0.84, 0.72)], 0.014), '3a3a40', 0.0); g.add(ball((0, 0.8, 0.72), 0.052), 'ffe3a0', 0.0)
    g.add(box((0.7, 0.2, 0.55), (0.03, 0.32, 0.03), 0.006), '8c5a34', 0.0); g.add(box((0.7, 0.56, 0.58), (0.13, 0.1, 0.17), 0.02), 'c8604f', 0.0)
    return g, (-0.92, -0.12, -0.8), (0.92, 1.25, 0.95), 0.0225, 7000

# ================================================================ run
made = []
for table, pre, unit in ((T, 'tre_', True), (Hd, 'hide_', False)):
    for nm, f in table.items():
        if ONLY and nm not in ONLY: continue
        fig, lo, hi, cell, tris = f(); o = build(pre + nm, fig, lo, hi, cell, tris, unit, 'treasure_vc' if unit else 'hide_vc', 1.0, 0.12 if unit else 0.28); made.append(o)
        print(pre + nm, len(o.data.vertices), 'verts', sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris', flush=True)
if not ONLY and not PREVIEW:
    bpy.ops.object.select_all(action='DESELECT')
    for o in made: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_apply=True, export_yup=True, export_vertex_color='ACTIVE' if False else 'MATERIAL', export_texcoords=False, export_normals=True)
    print(os.path.getsize(OUT) / 1024, 'KB')
if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun); sun.data.energy = 2.6; sun.data.angle = 0.2; sun.rotation_euler = (math.radians(44), math.radians(-14), math.radians(28))
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.62, 0.7, 0.82, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.75
    gm = bpy.data.meshes.new('g'); gm.from_pydata([(-90, -90, 0), (90, -90, 0), (90, 90, 0), (-90, 90, 0)], [], [(0, 1, 2, 3)]); gg = bpy.data.objects.new('g', gm); scene.collection.objects.link(gg)
    mm = bpy.data.materials.new('gm'); mm.use_nodes = True; mm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.55, 0.5, 0.44, 1); gm.materials.append(mm)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.device = 'CPU'; scene.view_settings.view_transform = 'Standard'
    def shoot(name, objs, cols, gap, h, size, deep=1.1):
        for o in made: o.hide_render = o not in objs
        rows = (len(objs) + cols - 1) // cols
        for i, o in enumerate(objs): o.location = ((i % cols - (cols - 1) / 2) * gap, (i // cols) * gap * deep, 0)
        W = cols * gap; cy = (rows - 1) * gap * deep / 2; cam.data.type = 'ORTHO'; cam.data.ortho_scale = max(W * 1.04, 0.1)
        look = Vector((0, cy, h * 0.45)); cam.location = look + Vector((0, -math.cos(0.5), math.sin(0.5))) * 40; cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.resolution_x = size; scene.render.resolution_y = int(size * (rows * deep * math.sin(0.5) * gap + h * math.cos(0.5) + 0.2 * gap) / W); scene.render.filepath = os.path.join(PREVIEW, name); bpy.ops.render.render(write_still=True)
    a = [o for o in made if o.name.startswith('tre_')]; b = [o for o in made if o.name.startswith('hide_')]
    if a: [setattr(o, 'rotation_euler', (0, 0, 0.35)) for o in a]; shoot('treasures.png', a, min(4, len(a)), 1.5, 1.0, 1400, 2.3)
    for i in range(0, len(b), 4): shoot(f'hides{i // 4}.png', b[i:i + 4], 2, 5.2 if not any(o.name == 'hide_ribs' for o in b[i:i + 4]) else 11, 1.6, 1200)
