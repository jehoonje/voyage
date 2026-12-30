# The hidden treasures as pets (src/pets/): the same little figures as tools/treasures.blend.py makes for their hiding places
# and the museum, sculpted again to move: on their feet (or in the water) and with bones inside. Run with bpy:
#
#     python3 tools/pets.blend.py OUTDIR [--only fennec,frog]     then     node tools/pack-pets.mjs OUTDIR
#
# Solids of soft-blended shapes as there (its helpers are read from it). Every part says which bones carry it; a corner's
# weights go by how near it lies to each of them, softly, so that a joint bends as skin does. In metres, standing on y = 0
# (the whale: its middle at 0), facing +z, +x its left. The pose here is the bones' rest: limbs held a little away from
# the body and from themselves, so that nothing grows together that has to come apart. All of it our own work.
import sys, os, json, struct
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, 'treasures.blend.py')).read()
_av = sys.argv; sys.argv = [os.path.join(HERE, 'treasures.blend.py')]
exec(SRC.split('# ================================================================ the treasures')[0]) # the shapes, Fig, face, mouth, …
sys.argv = _av
OUTDIR = sys.argv[1]
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None

def seg(p, a, b):
    a, b = np.array(a, float), np.array(b, float); ab = b - a; l2 = float(ab @ ab)
    t = np.clip(((p - a) @ ab) / l2, 0, 1) if l2 > 1e-12 else np.zeros(len(p)); return L2(p - a - t[:, None] * ab)

class Pet(Fig):
    """bones: name → (parent, its place, the end of what it carries). add(…, bones='a b'): who carries this part; soft (m): over how much two of them share it"""
    def __init__(s, k=0.05): super().__init__(k); s.bones = {}; s.own = []; s.bitbone = []; s.sheets = []; s.layers = []
    def bone(s, name, parent, at, to=None): s.bones[name] = (parent, tuple(at), tuple(to if to is not None else at)); return s
    def add(s, f, col, k=None, bones='', soft=0.02, weigh=None): super().add(f, col, k); s.own.append((bones.split(), soft, weigh)); return s
    def layer(s, lo, hi, tris, cell=None, k=0.02): # (a solid of its own on the same bones, not grown together with the rest: a hat that comes off)
        q = Pet(k); q.bones = s.bones; s.layers.append((q, lo, hi, tris, cell)); return q
    def on(s, bone, fn): # (what fn sets on the skin goes with this bone alone)
        n = len(s.bits); fn(); s.bitbone += [bone] * (len(s.bits) - n); return s
    def weights(s, p, soft=0.014):
        names = list(s.bones); D = np.stack([f(p) for f, c, k in s.parts]); m = D.min(0); w = np.exp(-(D - m) / soft); w /= w.sum(0); W = np.zeros((len(p), len(names)))
        for i, (bs, sf, weigh) in enumerate(s.own):
            if weigh is not None:
                for n, v in weigh(p).items(): W[:, names.index(n)] += w[i] * v
                continue
            d = np.stack([seg(p, s.bones[b][1], s.bones[b][2]) for b in bs]); q = np.exp(-(d - d.min(0)) / sf); q /= q.sum(0)
            for j, b in enumerate(bs): W[:, names.index(b)] += w[i] * q[j]
        return W

def lidded(g, c, w, h, z, r, head, far=2.0, col=INK, up=-1, white=True):
    """a pair of eyes that open and shut: each eye a bone (eye_L, eye_R) and each shut lid one (lid_L, lid_R), one drawn up to nothing while the other shows"""
    c = np.array(c, float)
    for s, n in ((1, 'L'), (-1, 'R')):
        p0, nn = g.skin(c, np.array([s * w, h, z], float), far); g.bone('eye_' + n, head, p0); g.bone('lid_' + n, head, p0)
        near = lambda ox, oy: p0 + np.array([ox, oy, 0]) - c
        def eye():
            g.bit(c, near(0, 0), r, col, 0.5)
            if white: g.bit(c, near(r * 0.34, r * 0.4), r * 0.3, 'ffffff', 0.5, r * 0.42)
        def lid():
            pts = []
            for i in range(9): a = -1 + i / 4; p, q = g.skin(c, near(a * r * 1.25, up * (1 - a * a) * r * 0.75), far); pts.append(p + q * r * 0.08)
            g.line(pts, r * 0.22, col)
        g.on('eye_' + n, eye); g.on('lid_' + n, lid)
    return g

def ear(root, tip, R, wide, thick, out=0.0):
    """a fox's ear: broad low down, drawn to a point; out: a hollow in its front, that much forward"""
    root, H = np.array(root, float), float(np.linalg.norm(np.array(tip) - np.array(root)))
    def f(p):
        q = (p - root) @ R; u = np.clip(q[:, 1] / H, -0.25, 1.2); k = np.clip(u, 0.0, 1.0); w = wide * (np.maximum(1 - k, 0) ** 0.72 * (0.62 + 1.25 * k) + 0.05); t = thick * (0.35 + 0.65 * (1 - k)) + 0.002
        z = q[:, 2] - out + 0.9 * q[:, 0] ** 2 / wide * -0.12; d = (np.sqrt((q[:, 0] / w) ** 2 + (z / t) ** 2) - 1) * np.minimum(w, t) * 0.9
        return np.maximum(np.maximum(d, (u - 1.0) * H), (-0.12 - u) * H)
    return f

def hoops(g, rings, cols, w, seg=20, R=None, o=(0, 0, 0), sq=(1, 1)):
    """a skin of rings, one after another: rings [(middle, radius, which way it faces)], cols: the colour of the band from each to the next, sharp at its edges
    (a stripe is a strip of its own, so its edge is a clean line). w: { bone: share } of a ring, or f(i) → that. Turned by R, moved to o; sq: drawn out in x and z. Listed upward it faces out; downward, in"""
    P, D = [], []
    for c, r_, d in rings:
        c, d = np.array(c, float), np.array(d, float); d = d / np.linalg.norm(d); x = np.cross([0, 0, 1.0], d) if abs(d[2]) < 0.9 else np.cross([0, 1.0, 0], d); x /= np.linalg.norm(x); z = np.cross(x, d)
        P.append([c + (x * math.cos(i * 2 * math.pi / seg) * sq[0] + z * math.sin(i * 2 * math.pi / seg) * sq[1]) * r_ for i in range(seg)])
    P = np.array(P); n = len(P); A = np.arange(seg); nn = np.zeros((n, seg, 3))
    for i in range(n):
        along = P[min(i + 1, n - 1)] - P[max(i - 1, 0)]; round_ = P[i][(A + 1) % seg] - P[i][(A - 1) % seg]; q = np.cross(along, round_); nn[i] = q / np.maximum(L2(q)[:, None], 1e-9)
    if R is not None: P, nn = P @ R.T, nn @ R.T
    P = P + np.array(o, float)
    for i in range(n - 1):
        c = hexc(cols[i]) if isinstance(cols[i], str) else cols[i]; F = []
        for k in range(seg): a, b = k, (k + 1) % seg; F += [(a, b + seg, b), (a, a + seg, b + seg)]
        w0, w1 = (w(i), w(i + 1)) if callable(w) else (w, w); ks = set(w0) | set(w1)
        g.sheets.append((np.concatenate([P[i], P[i + 1]]), np.concatenate([nn[i], nn[i + 1]]), np.tile(c, (2 * seg, 1)), F, {b: np.concatenate([np.full(seg, w0.get(b, 0.0)), np.full(seg, w1.get(b, 0.0))]) for b in ks}))
    return g
def turned(g, prof, cols, w, **k): return hoops(g, [((0, y, 0), max(x, 1e-4), (0, 1, 0)) for x, y in prof], cols, w, **k)
def ghost(g):
    """something to set eyes on that is itself drawn otherwise (hoops)"""
    q = Pet(0.02); q.bones, q.bits, q.bitbone = g.bones, g.bits, g.bitbone; return q

def cast(name, fig, lo, hi, cell, tris, scale=1.0, origin=(0, 0, 0), aoR=0.05):
    """to a .glb: one mesh, one skin"""
    V, N, C, F, WS = [], [], [], [], []; whole = [fig] + [q[0] for q in fig.layers]
    def skin(g, lo, hi, tris, cell):
        lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / cell).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
        D = np.concatenate([g.field(G[i:i + 300000]) for i in range(0, len(G), 300000)]).reshape(n); D = np.pad(D, 1, constant_values=cell * 4)
        v, f, _, _ = marching_cubes(D, 0.0); v = lo + (v - 1) * cell
        me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in v], [], [tuple(int(a) for a in q) for q in f]); me.update()
        ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
        if len(f) > tris:
            md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(f); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
        me.calc_loop_triangles(); v = np.array([q.co[:] for q in me.vertices]); ff = [tuple(t.vertices) for t in me.loop_triangles]
        nr = g.normal(v, cell * 0.7); col = g.colour(v, cell * 0.8); WS.append(g.weights(v))
        ao = np.ones(len(v))
        for q in (0.25, 0.6, 1.0): ao = np.minimum(ao, 0.35 + 0.65 * np.clip(np.minimum.reduce([h.field(v + nr * aoR * q) for h in whole]) / (aoR * q), 0, 1))
        ao = 1 - (1 - ao) * 0.55 * fig.shade; base = len(V)
        V.extend(tuple(q) for q in v); N.extend(tuple(q) for q in nr); C.extend(tuple(q) for q in col * ao[:, None]); F.extend(tuple(i + base for i in t) for t in ff)
    skin(fig, lo, hi, tris, cell)
    for q, l, h, t, c in fig.layers: skin(q, l, h, t, c or cell); fig.bits += q.bits; fig.bitbone += q.bitbone; fig.sheets += q.sheets
    W = np.concatenate(WS); names = list(fig.bones); assert len(fig.bitbone) == len(fig.bits); own = []
    for b, bone in zip(fig.bits, fig.bitbone):
        base = len(V)
        if len(b) == 3:
            pts, r, c = b; P = [np.array(q, float) for q in pts]; M = 6
            for i, q in enumerate(P):
                t = P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]; t = t / (np.linalg.norm(t) + 1e-9); a = np.cross(t, [0, 1, 0] if abs(t[1]) < 0.9 else [1, 0, 0]); a /= np.linalg.norm(a); bb = np.cross(t, a); rr = r * (0.55 if i in (0, len(P) - 1) else 1)
                for k in range(M): u = a * math.cos(k * 2 * math.pi / M) + bb * math.sin(k * 2 * math.pi / M); V.append(tuple(q + u * rr)); N.append(tuple(u)); C.append(tuple(c))
            for i in range(len(P) - 1):
                for k in range(M): a0, a1 = base + i * M + k, base + i * M + (k + 1) % M; F += [(a0, a1, a1 + M), (a0, a1 + M, a0 + M)]
        else:
            p, nn, r, c, flat, roll, sx = b; up = np.array([0, 1.0, 0]) if abs(nn[1]) < 0.95 else np.array([0, 0, 1.0]); x = np.cross(up, nn); x /= np.linalg.norm(x); y = np.cross(nn, x); x, y = x * math.cos(roll) + y * math.sin(roll), y * math.cos(roll) - x * math.sin(roll); A, B = 12, 5
            for j in range(B + 1):
                th = math.pi * 0.62 * j / B # (the half that shows)
                for i in range(A):
                    ph = 2 * math.pi * i / A; l = np.array([math.sin(th) * math.cos(ph) * sx, math.sin(th) * math.sin(ph), math.cos(th) * flat]); V.append(tuple(p + (x * l[0] + y * l[1] + nn * l[2]) * r)); q = x * l[0] / sx + y * l[1] + nn * l[2] / max(flat, 0.05); N.append(tuple(q / (np.linalg.norm(q) + 1e-9))); C.append(tuple(c))
            for j in range(B):
                for i in range(A): a0, a1 = base + j * A + i, base + j * A + (i + 1) % A; F += [(a0, a0 + A, a1 + A), (a0, a1 + A, a1)]
        own.append((base, len(V), names.index(bone)))
    for sv, sn, sc, sf, sw in fig.sheets: # (laid out corner by corner: a leaf)
        base = len(V); V += [tuple(q) for q in sv]; N += [tuple(q) for q in sn]; C += [tuple(q) for q in sc]; F += [tuple(int(i) + base for i in t) for t in sf]; own.append((base, len(V), sw))
    V, N, C, F = np.array(V, np.float32), np.array(N, np.float32), np.clip(np.array(C, np.float32), 0, 1), np.array(F, np.uint32)
    WW = np.zeros((len(V), len(names))); WW[:len(W)] = W
    for a, b, j in own:
        if isinstance(j, dict):
            for bone, v in j.items(): WW[a:b, names.index(bone)] = v
        else: WW[a:b, j] = 1
    J = np.argsort(-WW, 1)[:, :4].astype(np.uint8); K = np.take_along_axis(WW, J.astype(int), 1); K[K < 0.02] = 0; K /= K.sum(1, keepdims=True); J[K == 0] = 0
    o = np.array(origin, float); V = ((V - o) * scale).astype(np.float32)
    at = {b: (np.array(fig.bones[b][1], float) - o) * scale for b in names}
    # the file
    blobs, views, accs = [], [], []
    def put(a, comp, typ, target=None, mm=False):
        raw = a.tobytes(); off = sum(len(x) for x in blobs); blobs.append(raw + b'\0' * (-len(raw) % 4)); views.append({'buffer': 0, 'byteOffset': off, 'byteLength': len(raw), **({'target': target} if target else {})})
        q = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a) if typ != 'SCALAR' else a.size, 'type': typ}
        if mm: q['min'] = a.min(0).tolist(); q['max'] = a.max(0).tolist()
        accs.append(q); return len(accs) - 1
    prim = {'attributes': {'POSITION': put(V, 5126, 'VEC3', 34962, True), 'NORMAL': put(N, 5126, 'VEC3', 34962), 'COLOR_0': put(C, 5126, 'VEC3', 34962), 'JOINTS_0': put(J, 5121, 'VEC4', 34962), 'WEIGHTS_0': put(K.astype(np.float32), 5126, 'VEC4', 34962)}, 'indices': put(F.ravel(), 5125, 'SCALAR', 34963), 'material': 0}
    ib = np.zeros((len(names), 16), np.float32)
    for i, b in enumerate(names): m = np.eye(4); m[3, :3] = -at[b]; ib[i] = m.ravel()
    nodes = [{'name': b, 'translation': (at[b] - (at[fig.bones[b][0]] if fig.bones[b][0] else 0)).tolist()} for b in names]
    for i, b in enumerate(names):
        kids = [names.index(q) for q in names if fig.bones[q][0] == b]
        if kids: nodes[i]['children'] = kids
    roots = [i for i, b in enumerate(names) if not fig.bones[b][0]]; assert len(roots) == 1
    nodes.append({'name': 'pet_' + name, 'mesh': 0, 'skin': 0})
    g = {'asset': {'version': '2.0', 'generator': 'voyage pets.blend.py'}, 'scene': 0, 'scenes': [{'nodes': roots + [len(nodes) - 1]}], 'nodes': nodes, 'meshes': [{'name': name, 'primitives': [prim]}],
         'materials': [{'name': 'pet_vc', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 0.75}}], 'skins': [{'joints': list(range(len(names))), 'inverseBindMatrices': put(ib, 5126, 'MAT4'), 'skeleton': roots[0]}], 'bufferViews': views, 'accessors': accs, 'buffers': [{'byteLength': sum(len(x) for x in blobs)}]}
    js = json.dumps(g).encode(); js += b' ' * (-len(js) % 4); bn = b''.join(blobs)
    out = os.path.join(OUTDIR, f'pet-{name}.glb'); open(out, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(bn)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(bn), 0x004E4942) + bn)
    print(name, len(V), 'corners', len(F), 'triangles', len(names), 'bones', 'size', (V.max(0) - V.min(0)).round(2).tolist())

# ================================================================ the pets
Pets = {}
def pet(f): Pets[f.__name__] = f; return f

@pet
def fennec():
    # up on its feet, ears and all; the brush of its tail carried up behind
    fur, pale, inner = 'e3b37a', 'f8ecd6', 'f2c9b4'
    base = lambda p: hexc(fur) + (n3(p * 26)[:, None] - 0.5) * 0.06
    def coat(p): # (paler beneath)
        w = np.clip((0.205 - p[:, 1] - 0.02 * np.sin(p[:, 2] * 30)) / 0.03, 0, 1)[:, None] * np.clip((0.062 - np.abs(p[:, 0])) / 0.03, 0, 1)[:, None]; return base(p) * (1 - w) + hexc(pale) * w
    sock = lambda p: base(p) * (1 - np.clip((0.05 - p[:, 1]) / 0.025, 0, 1)[:, None]) + hexc(pale) * np.clip((0.05 - p[:, 1]) / 0.025, 0, 1)[:, None]
    g = Pet(0.03)
    g.bone('hips', None, (0, 0.235, -0.115), (0, 0.235, -0.06)); g.bone('spine', 'hips', (0, 0.24, -0.03), (0, 0.24, 0.0)); g.bone('chest', 'spine', (0, 0.24, 0.045), (0, 0.25, 0.09))
    g.bone('neck', 'chest', (0, 0.285, 0.105), (0, 0.33, 0.14)); g.bone('head', 'neck', (0, 0.345, 0.15), (0, 0.4, 0.2))
    body = 'hips spine chest'
    g.add(egg((0, 0.236, -0.02), (0.084, 0.082, 0.145)), coat, bones=body, soft=0.03); g.add(egg((0, 0.238, -0.115), (0.086, 0.084, 0.08)), coat, 0.03, body, 0.03)
    g.add(egg((0, 0.245, 0.07), (0.08, 0.088, 0.08)), coat, 0.03, body, 0.03); g.add(egg((0, 0.262, 0.118), (0.05, 0.062, 0.046)), pale, 0.03, 'chest neck', 0.02)
    g.add(cap((0, 0.27, 0.09), (0, 0.365, 0.15), 0.066, 0.064), base, 0.045, 'chest neck head', 0.02)
    # the head
    H = 'head'
    g.add(egg((0, 0.39, 0.19), (0.1, 0.083, 0.088)), base, 0.02, H); g.add(egg((0, 0.352, 0.277), (0.033, 0.027, 0.048)), pale, 0.03, H)
    for s in (-1, 1): g.add(egg((s * 0.052, 0.36, 0.222), (0.046, 0.036, 0.04)), pale, 0.025, H)
    for s, n in ((1, 'L'), (-1, 'R')): # the ears
        root, tip = np.array([s * 0.056, 0.45, 0.172]), np.array([s * 0.142, 0.68, 0.142]); mid = (root + tip) / 2; R = rot('z', -s * 0.365) @ rot('x', -0.13)
        g.bone('ear_' + n, 'head', root, mid); g.bone('eartip_' + n, 'ear_' + n, mid, tip)
        E = f'ear_{n} eartip_{n}'
        g.add(ear(root, tip, R, 0.07, 0.024), base, 0.022, E, 0.03); g.add(ear(root + (tip - root) * 0.1, root + (tip - root) * 0.93, R, 0.048, 0.013, 0.0165), inner, 0.003, E, 0.03)
    # its legs, each on its own
    for s, n in ((1, 'L'), (-1, 'R')):
        sh, el, wr, pw = (s * 0.05, 0.212, 0.078), (s * 0.055, 0.125, 0.058), (s * 0.055, 0.038, 0.076), (s * 0.055, 0.014, 0.1)
        g.bone('arm_' + n, 'chest', sh, el); g.bone('fore_' + n, 'arm_' + n, el, wr); g.bone('hand_' + n, 'fore_' + n, wr, pw)
        g.add(cap(sh, el, 0.036, 0.026), sock, 0.03, f'arm_{n} fore_{n}', 0.012); g.add(cap(el, wr, 0.025, 0.02), sock, 0.012, f'arm_{n} fore_{n} hand_{n}', 0.012); g.add(egg((s * 0.055, 0.018, 0.09), (0.027, 0.0185, 0.037)), sock, 0.014, f'hand_{n}')
        hp, kn, hk, tp = (s * 0.052, 0.215, -0.12), (s * 0.064, 0.13, -0.092), (s * 0.06, 0.058, -0.152), (s * 0.06, 0.014, -0.115)
        g.bone('thigh_' + n, 'hips', hp, kn); g.bone('shin_' + n, 'thigh_' + n, kn, hk); g.bone('foot_' + n, 'shin_' + n, hk, tp)
        g.add(cap(hp, kn, 0.05, 0.033), sock, 0.03, f'thigh_{n} shin_{n}', 0.012); g.add(cap(kn, hk, 0.029, 0.02), sock, 0.012, f'thigh_{n} shin_{n} foot_{n}', 0.012)
        g.add(cap(hk, (s * 0.06, 0.024, -0.13), 0.019, 0.018), sock, 0.01, f'foot_{n} shin_{n}', 0.008); g.add(egg((s * 0.06, 0.018, -0.115), (0.027, 0.0185, 0.039)), sock, 0.014, f'foot_{n}')
    # the brush
    T = [(0, 0.262, -0.18), (0, 0.262, -0.255), (0, 0.292, -0.33), (0, 0.352, -0.385), (0, 0.425, -0.4)]
    for i in range(4): g.bone(f'tail{i}', 'hips' if i == 0 else f'tail{i - 1}', T[i], T[i + 1])
    g.add(path(T, [0.028, 0.045, 0.06, 0.052, 0.018]), lambda p: np.where((p[:, 1] - p[:, 2] * 0.5 > 0.535 + 0.008 * np.sin(p[:, 0] * 160))[:, None], hexc(pale), hexc('d9a468') + (n3(p * 24)[:, None] - 0.5) * 0.06), 0.016, 'tail0 tail1 tail2 tail3', 0.03)
    c = (0, 0.392, 0.19); lidded(g, c, 0.62, 0.16, 1, 0.0205, 'head')
    g.on('head', lambda: g.bit((0, 0.36, 0.27), (0, 0.3, 1), 0.0135, INK, 0.8, 0, 0, 1.15)); g.on('head', lambda: mouth(g, (0, 0.352, 0.25), (0, -0.28, 1), 0.012, r=0.0022))
    for s in (-1, 1): g.on('head', lambda: g.bit(c, (s * 0.95, -0.2, 1), 0.014, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.24, -0.012, -0.47), hi=(0.24, 0.71, 0.35), cell=0.0056, tris=5200)

@pet
def frog():
    # sitting up under its leaf; long hind legs, held out from the body here so that they can straighten in a leap
    skin = lambda p: hexc('86b45a') + (n3(p * 8)[:, None] - 0.5) * 0.1
    belly = 'e9ecc2'
    g = Pet(0.05)
    g.bone('hips', None, (0, 0.2, -0.07), (0, 0.2, -0.04)); g.bone('chest', 'hips', (0, 0.26, 0.0), (0, 0.3, 0.03)); g.bone('head', 'chest', (0, 0.36, 0.01), (0, 0.45, 0.06)); g.bone('throat', 'head', (0, 0.32, 0.13), (0, 0.32, 0.15))
    B = 'hips chest'
    g.add(egg((0, 0.24, -0.02), (0.2, 0.175, 0.185)), skin, bones=B, soft=0.06); g.add(egg((0, 0.42, 0.03), (0.215, 0.135, 0.175)), skin, 0.06, 'head chest', 0.04); g.add(egg((0, 0.225, 0.095), (0.15, 0.13, 0.1)), belly, 0.02, B, 0.06); g.add(egg((0, 0.335, 0.115), (0.12, 0.06, 0.085)), belly, 0.03, 'throat chest head', 0.05)
    for s, n in ((1, 'L'), (-1, 'R')):
        g.add(ball((s * 0.125, 0.54, 0.06), 0.074), skin, 0.02, 'head')
        hp, kn, an, to = (s * 0.13, 0.2, -0.08), (s * 0.335, 0.235, 0.05), (s * 0.35, 0.065, -0.12), (s * 0.385, 0.025, 0.07)
        g.bone('thigh_' + n, 'hips', hp, kn); g.bone('shin_' + n, 'thigh_' + n, kn, an); g.bone('foot_' + n, 'shin_' + n, an, to)
        g.add(cap(hp, kn, 0.09, 0.058), skin, 0.05, f'hips thigh_{n} shin_{n}', 0.03); g.add(cap(kn, an, 0.052, 0.034), skin, 0.02, f'thigh_{n} shin_{n} foot_{n}', 0.025); g.add(cap(an, to, 0.032, 0.026), skin, 0.018, f'shin_{n} foot_{n}', 0.02)
        for a in (-0.6, 0.0, 0.6): q = np.array(to) + np.array([math.sin(a + s * 0.18), -0.06, math.cos(a + s * 0.18)]) * 0.1; g.add(cap(to, q, 0.02, 0.019), skin, 0.014, f'foot_{n}')
    # one hand free, one round the stem
    ar = [(-0.165, 0.29, 0.09), (-0.265, 0.2, 0.12), (-0.25, 0.09, 0.215)]; al = [(0.165, 0.29, 0.09), (0.275, 0.235, 0.15), (0.275, 0.33, 0.255)]
    for n, P in (('R', ar), ('L', al)):
        g.bone('arm_' + n, 'chest', P[0], P[1]); g.bone('fore_' + n, 'arm_' + n, P[1], P[2]); g.add(cap(P[0], P[1], 0.05, 0.036), skin, 0.03, f'chest arm_{n} fore_{n}', 0.02); g.add(cap(P[1], P[2], 0.034, 0.032), skin, 0.014, f'arm_{n} fore_{n}', 0.018); g.add(ball(P[2], 0.043), skin, 0.02, f'fore_{n}')
        if n == 'R':
            for a in (-0.7, 0, 0.7): q = np.array(P[2]) + np.array([math.sin(a), -0.35, math.cos(a)]) * 0.062; g.add(cap(P[2], q, 0.018, 0.016), skin, 0.012, 'fore_R')
    # the leaf
    top = np.array([0.1, 0.985, 0.0]); hold = np.array(al[2]); stem = [hold - [0, 0.13, -0.02], hold, (0.262, 0.58, 0.225), (0.2, 0.8, 0.12), tuple(top)]
    g.bone('leaf', 'fore_L', hold, top); RR, HH = 0.37, 0.16; mid = top - [0, HH, 0]; NR = 8
    for i in range(NR): a = i * 2 * math.pi / NR; g.bone(f'rib{i}', 'leaf', top + np.array([math.sin(a), -0.02, math.cos(a)]) * 0.05, top + np.array([math.sin(a) * RR, -HH, math.cos(a) * RR]))
    def ribs(p):
        q = p - top; r = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2); a = (np.arctan2(q[:, 0], q[:, 2]) / (2 * math.pi / NR)) % NR; i = np.floor(a).astype(int) % NR; f = a - np.floor(a); f = f * f * (3 - 2 * f); k = np.clip((r - 0.03) / 0.07, 0, 1); k = k * k * (3 - 2 * k); out = {'leaf': 1 - k}
        for j in range(NR): out[f'rib{j}'] = k * (np.where(i == j, 1 - f, 0) + np.where((i + 1) % NR == j, f, 0))
        return out
    veins = lambda p: np.where((np.abs(np.sin(np.arctan2(p[:, 0] - top[0], p[:, 2] - top[2]) * NR / 2)) < 0.12)[:, None], hexc('b9cf78'), hexc('4f8a4a') + (n3(p * 11)[:, None] - 0.5) * 0.08)
    g.add(path(stem, 0.017), '6d8f45', 0.0, 'leaf')
    A, K = NR * 4, 7; P, U, Cc, Fc = [], [], [], []
    for side in (1, -1): # (its upper side, and under it the lower)
        for j in range(K + 1):
            for i in range(A):
                a = i * 2 * math.pi / A; t = j / K; edge = 1 - 0.09 * (1 - abs(math.cos(a * NR / 2))); r = RR * edge * math.sin(t * 1.32) / math.sin(1.32); y = -HH * (1 - math.cos(t * 1.32)) / (1 - math.cos(1.32)) - 0.012 * t * (1 - abs(math.cos(a * NR / 2)))
                P.append(top + np.array([math.sin(a) * r, y - (0 if side > 0 else 0.012 * (1 - t ** 4)), math.cos(a) * r * 0.95]))
                v = 1.0 if i % 4 == 0 else 0.0; w = hexc('4f8a4a') * (1 + 0.05 * math.sin(a * 3 + j)) * (1 - v) + hexc('a9c46c') * v; w = w * (1 - 0.1 * (i % 4 == 2)); Cc.append(w if side > 0 else hexc('8fb765') * (0.72 + 0.2 * t) * (1 - v) + hexc('c5d78e') * 0.8 * v)
        o = 0 if side > 0 else (K + 1) * A
        for j in range(K):
            for i in range(A):
                q = [o + j * A + i, o + j * A + (i + 1) % A, o + (j + 1) * A + (i + 1) % A, o + (j + 1) * A + i]; tr = [(q[0], q[3], q[2]), (q[0], q[2], q[1])]; Fc += tr if side > 0 else [(x, z, y_) for x, y_, z in tr]
    P = np.array(P); Nn = np.zeros_like(P)
    for x, y_, z in Fc: q = np.cross(P[y_] - P[x], P[z] - P[x]); Nn[x] += q; Nn[y_] += q; Nn[z] += q
    Nn /= np.maximum(L2(Nn)[:, None], 1e-9); h = (K + 1) * A
    for o, y_ in ((0, 1), (h, -1)): Nn[o:o + A] = (0, y_, 0)
    Fc = [t for t in Fc if len({tuple(np.round(P[i], 6)) for i in t}) == 3]
    g.sheets.append((P, Nn, np.array(Cc), Fc, ribs(P)))
    for s, n in ((1, 'L'), (-1, 'R')):
        e = np.array([s * 0.125, 0.54, 0.06]); d = np.array([s * 0.15, 0.1, 1.0]); p0, _ = g.skin(e, d); g.bone('eye_' + n, 'head', p0); g.bone('lid_' + n, 'head', p0)
        def eye(): g.bit(e, d, 0.047, 'f7f4e2', 0.42, -0.009); g.bit(e, (s * 0.1, 0.08, 1), 0.027, INK, 0.5, 0.008); g.bit(e, (s * 0.1 + 0.12, 0.2, 1), 0.008, 'ffffff', 0.5, 0.0215)
        def lid():
            pts = []
            for i in range(9): a = -1 + i / 4; p, q = g.skin(e, p0 + np.array([a * 0.042, -(1 - a * a) * 0.02, 0]) - e); pts.append(p + q * 0.003)
            g.line(pts, 0.0075, INK)
        g.on('eye_' + n, eye); g.on('lid_' + n, lid); g.on('head', lambda: g.bit((0, 0.42, 0.03), (s * 0.68, -0.1, 1), 0.034, BLUSH, 0.15, 0, 0, 1.3))
    g.on('head', lambda: mouth(g, (0, 0.43, 0.03), (0, -0.1, 1), 0.075, r=0.0065, smile=0.6))
    return dict(fig=g, lo=(-0.52, -0.012, -0.42), hi=(0.55, 1.03, 0.42), cell=0.0088, tris=5000, scale=0.6)

@pet
def whale():
    # the little one that minds the house, its lantern on: round in front, and a tail long enough to swim with
    blue = lambda p: np.where((p[:, 1] < 0.24 + 0.05 * np.sin(p[:, 2] * 5) + np.clip(-0.12 - p[:, 2], 0, 1) * 0.11)[:, None], hexc('f0ece2') - ((np.sin(p[:, 0] * 95) > 0.55) & (p[:, 2] > -0.2))[:, None] * 0.09, hexc('5f86ae') + (n3(p * 7)[:, None] - 0.5) * 0.09)
    g = Pet(0.07)
    T = [(0, 0.33, -0.2), (0, 0.335, -0.46), (0, 0.345, -0.72), (0, 0.35, -0.93)]
    g.bone('body', None, (0, 0.34, 0.02), (0, 0.34, 0.2)); g.bone('tail0', 'body', T[0], T[1]); g.bone('tail1', 'tail0', T[1], T[2]); g.bone('tail2', 'tail1', T[2], (0, 0.35, -0.86)); g.bone('fluke', 'tail2', (0, 0.35, -0.88), (0, 0.35, -1.0))
    A = 'body tail0 tail1 tail2'
    g.add(egg((0, 0.34, 0.06), (0.335, 0.305, 0.42)), blue, bones='body tail0', soft=0.09); [g.add(cap(a, b, r0, r1), blue, 0.12, A, 0.07) for a, b, r0, r1 in (((0, 0.335, -0.12), (0, 0.335, -0.36), 0.24, 0.155), ((0, 0.335, -0.36), (0, 0.342, -0.62), 0.155, 0.088), ((0, 0.342, -0.62), (0, 0.35, -0.9), 0.088, 0.046))]
    for s, n in ((1, 'L'), (-1, 'R')):
        g.add(egg((s * 0.15, 0.352, -1.0), (0.185, 0.026, 0.085), rot('y', s * 0.42)), '5f86ae', 0.04, 'fluke tail2', 0.05)
        r = (s * 0.27, 0.23, 0.16); q = (s * 0.52, 0.14, 0.04); g.bone('fin_' + n, 'body', r, q); g.add(egg((s * 0.4, 0.185, 0.1), (0.17, 0.03, 0.085), rot('z', s * -0.36) @ rot('y', s * 0.42)), '557a9f', 0.03, f'fin_{n}')
    g.bone('lamp', 'body', (0, 0.62, 0.05), (0, 0.8, 0.05))
    g.add(lathe([(0, 0), (0.15, 0), (0.155, 0.02), (0.1, 0.03), (0.095, 0.03), (0.095, 0.15), (0.12, 0.155), (0, 0.23)], (0, 0.625, 0.05), 0.008), lambda p: np.where(((p[:, 1] > 0.66) & (p[:, 1] < 0.77))[:, None], hexc('ffe7a0'), hexc('8a5a3a')), 0.0, 'lamp')
    g.add(torus((0, 0.88, 0.05), 0.026, 0.009, 'z'), '8a5a3a', 0.004, 'lamp')
    c = (0, 0.34, 0.08); lidded(g, c, 0.62, 0.14, 1, 0.04, 'body'); g.on('body', lambda: mouth(g, c, (0, -0.1, 1), 0.06, r=0.0075))
    for s in (-1, 1): g.on('body', lambda: g.bit(c, (s * 0.78, -0.09, 1), 0.036, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.62, -0.02, -1.14), hi=(0.62, 0.94, 0.52), cell=0.0125, tris=4800, scale=1.0, origin=(0, 0.34, 0), aoR=0.1)


def limbs(g, col, hoof, fore, hind, r, k=0.02):
    """four short legs for one that goes on all fours: fore, hind: shoulder, elbow, wrist, toe on its left side; r: how thick at each"""
    for s, n in ((1, 'L'), (-1, 'R')):
        for P, (a, b, c), top in ((fore, ('arm_', 'fore_', 'hand_'), 'chest'), (hind, ('thigh_', 'shin_', 'foot_'), 'hips')):
            A, B, C, D = [(s * q[0], q[1], q[2]) for q in P]; g.bone(a + n, top, A, B); g.bone(b + n, a + n, B, C); g.bone(c + n, b + n, C, D); w = f'{a}{n} {b}{n} {c}{n}'
            g.add(cap(A, B, r[0], r[1]), col, k, w, 0.012); g.add(cap(B, C, r[1], r[2]), col, 0.012, w, 0.012); hoof(g, C, D, c + n)
    return g

@pet
def hedgehog():
    # on its four short feet, the mushroom's cap for a hat: a thing of its own, so that it can take it off to say hello
    fur, skin = '8a6a4c', 'ecd3b0'
    g = Pet(0.05); y = 0.075; B = 'hips spine chest'
    g.bone('hips', None, (0, 0.33, -0.17), (0, 0.33, -0.1)); g.bone('spine', 'hips', (0, 0.34, -0.03), (0, 0.34, 0.02)); g.bone('chest', 'spine', (0, 0.34, 0.08), (0, 0.33, 0.13)); g.bone('neck', 'chest', (0, 0.33, 0.15), (0, 0.33, 0.19)); g.bone('head', 'neck', (0, 0.33, 0.2), (0, 0.29, 0.38))
    g.add(egg((0, 0.27 + y, -0.03), (0.29, 0.255, 0.33)), fur, bones=B, soft=0.06); rng = np.random.default_rng(4); sp = []
    for i in range(150): # its spines, lying back
        z = 1 - 2 * (i + 0.5) / 150; a = i * 2.39996; r = math.sqrt(1 - z * z); d = np.array([r * math.cos(a), z, r * math.sin(a)])
        if d[2] > 0.35 or d[1] < -0.35: continue
        b = np.array([0, 0.27 + y, -0.03]) + d * np.array([0.27, 0.235, 0.31]); t = b + (d * 0.6 + np.array([0, 0.18, -0.65])) * 0.105; sp.append(cap(b, t, 0.026, 0.006))
    g.add(join(*sp), lambda p: hexc('6b4e38') + np.clip(n3(p * 30) - 0.3, 0, 1)[:, None] * 0.28, 0.012, B, 0.06)
    g.add(egg((0, 0.25 + y, 0.2), (0.2, 0.19, 0.17)), skin, 0.05, 'chest neck head', 0.05); g.add(egg((0, 0.21 + y, 0.38), (0.07, 0.06, 0.1)), skin, 0.06, 'head')
    for s, n in ((1, 'L'), (-1, 'R')): g.bone('ear_' + n, 'head', (s * 0.15, 0.4 + y, 0.165), (s * 0.2, 0.45 + y, 0.16)); g.add(ball((s * 0.17, 0.42 + y, 0.16), 0.055), 'c99f79', 0.02, f'ear_{n} head', 0.02)
    limbs(g, skin, lambda g, c, d, b: g.add(egg((d[0], 0.036, d[2]), (0.056, 0.037, 0.075)), skin, 0.02, b), [(0.15, 0.24, 0.14), (0.165, 0.155, 0.125), (0.165, 0.07, 0.135), (0.165, 0.02, 0.17)], [(0.15, 0.24, -0.17), (0.17, 0.155, -0.15), (0.17, 0.07, -0.185), (0.17, 0.02, -0.15)], (0.06, 0.05, 0.04))
    # the mushroom it wears
    dots = (((0.1, 0.75, 0.75), 0.2), ((-0.75, 0.6, 0.45), 0.17), ((0.85, 0.5, 0.35), 0.19), ((-0.2, 1, -0.1), 0.2), ((0.5, 0.8, -0.6), 0.18), ((-0.6, 0.5, -0.7), 0.2), ((-0.35, 0.3, 0.95), 0.12), ((0.55, 0.28, 0.9), 0.13), ((0.2, 0.4, -1), 0.17), ((-1, 0.25, -0.1), 0.13), ((1, 0.25, -0.35), 0.12))
    o = np.array([0, 0.5 + y, 0]); 
    g.bone('hat', 'chest', (0, 0.5 + y, 0), (0, 0.7 + y, 0)); h = g.layer((-0.4, 0.42 + y, -0.4), (0.4, 0.86 + y, 0.4), 1500, 0.011)
    h.add(cut(egg((0, 0.5 + y, 0), (0.33, 0.3, 0.33)), box((0, 0.3 + y, 0), (1, 0.2, 1), 0), 0.03), 'd5584a', bones='hat'); turned(h, [(0.0, 0.03), (0.12, 0.02), (0.28, 0.0), (0.315, 0.012)], ['f3e6cf', 'f3e6cf', 'e2cfb2'], {'hat': 1.0}, o=(0, 0.488 + y, 0), seg=18)
    for q, r in dots: h.on('hat', lambda: h.bit(o, q, r * 0.33, 'fbf3e4', 0.22, -0.006))
    c = (0, 0.27 + y, 0.14); lidded(g, c, 0.52, 0.2, 1, 0.034, 'head'); g.on('head', lambda: g.bit((0, 0.21 + y, 0.3), (0, 0.25, 1), 0.034, INK, 0.8))
    for s in (-1, 1): g.on('head', lambda: g.bit(c, (s * 0.78, -0.02, 1), 0.032, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.42, -0.02, -0.5), hi=(0.42, 0.72, 0.55), cell=0.0105, tris=5000, scale=0.56, aoR=0.09)

@pet
def bunny():
    # up on its big hind feet, its mittens held before it
    fur = lambda p: hexc('fdfbf8') - (n3(p * 16)[:, None] - 0.5) * 0.03
    red = lambda p: np.where((np.sin(p[:, 1] * 150) > 0.2)[:, None], hexc('d6605c'), hexc('c9504e'))
    g = Pet(0.05); g.shade = 0.42
    g.bone('hips', None, (0, 0.2, -0.05), (0, 0.22, -0.02)); g.bone('chest', 'hips', (0, 0.28, 0.0), (0, 0.34, 0.01)); g.bone('head', 'chest', (0, 0.41, 0.01), (0, 0.52, 0.04))
    g.add(egg((0, 0.23, 0), (0.2, 0.2, 0.19)), fur, bones='hips chest', soft=0.05); g.add(egg((0, 0.5, 0.03), (0.205, 0.18, 0.18)), fur, 0.03, 'head chest', 0.03)
    for s, n in ((1, 'L'), (-1, 'R')):
        E = f'ear_{n} eartip_{n}'; root, mid, tip = (s * 0.075, 0.64, 0.0), (s * 0.11, 0.8, -0.015), (s * 0.14, 0.97, -0.03); g.bone('ear_' + n, 'head', root, mid); g.bone('eartip_' + n, 'ear_' + n, mid, tip)
        g.add(egg((s * 0.105, 0.8, -0.015), (0.058, 0.19, 0.036), rot('z', s * -0.14)), fur, 0.03, 'head ' + E, 0.03); g.add(egg((s * 0.105, 0.8, 0.012), (0.03, 0.145, 0.018), rot('z', s * -0.14)), 'f3bcbc', 0.004, E, 0.03)
        hp, kn, an, to = (s * 0.13, 0.2, -0.05), (s * 0.2, 0.2, 0.09), (s * 0.19, 0.055, -0.07), (s * 0.2, 0.03, 0.15)
        g.bone('thigh_' + n, 'hips', hp, kn); g.bone('shin_' + n, 'thigh_' + n, kn, an); g.bone('foot_' + n, 'shin_' + n, an, to)
        g.add(cap(hp, kn, 0.09, 0.062), fur, 0.04, f'hips thigh_{n} shin_{n}', 0.025); g.add(cap(kn, an, 0.05, 0.036), fur, 0.02, f'thigh_{n} shin_{n} foot_{n}', 0.02); g.add(cap(an, to, 0.036, 0.045), fur, 0.015, f'foot_{n}')
        sh, el, wr = (s * 0.155, 0.34, 0.05), (s * 0.225, 0.27, 0.13), (s * 0.155, 0.27, 0.24); g.bone('arm_' + n, 'chest', sh, el); g.bone('fore_' + n, 'arm_' + n, el, wr)
        g.add(cap(sh, el, 0.05, 0.044), fur, 0.025, f'chest arm_{n} fore_{n}', 0.02); g.add(cap(el, wr, 0.043, 0.036), fur, 0.012, f'arm_{n} fore_{n}', 0.018)
        g.add(egg((s * 0.13, 0.265, 0.285), (0.066, 0.064, 0.062)), red, 0.0, f'fore_{n}'); g.add(ball((s * 0.075, 0.3, 0.28), 0.028), red, 0.012, f'fore_{n}'); g.add(torus((s * 0.158, 0.27, 0.23), 0.044, 0.017, 'z'), 'f5efe2', 0.0, f'fore_{n}')
    g.bone('tail0', 'hips', (0, 0.17, -0.18), (0, 0.17, -0.24)); g.add(rough(ball((0, 0.17, -0.21), 0.075), 0.01, 20), fur, 0.02, 'tail0 hips', 0.02)
    c = (0, 0.5, 0.03); lidded(g, c, 0.42, 0.1, 1, 0.027, 'head'); g.on('head', lambda: g.bit(c, (0, -0.08, 1), 0.019, 'e79a9c', 0.7, 0, 0, 1.3)); g.on('head', lambda: mouth(g, c, (0, -0.2, 1), 0.022, r=0.0052))
    for s in (-1, 1): g.on('head', lambda: g.bit(c, (s * 0.72, -0.1, 1), 0.027, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.36, -0.03, -0.32), hi=(0.36, 1.02, 0.38), cell=0.0094, tris=5400, scale=0.62, aoR=0.09)

@pet
def lamb():
    # on its feet, and lighter than it looks
    wool = lambda p: hexc('fbfbfd') - np.clip(0.42 - p[:, 1:2], 0, 0.4) * np.array([0.32, 0.22, 0.08]); B = 'hips spine chest'
    g = Pet(0.03); B_ = []
    g.bone('hips', None, (0, 0.45, -0.22), (0, 0.45, -0.14)); g.bone('spine', 'hips', (0, 0.46, -0.06), (0, 0.46, 0.0)); g.bone('chest', 'spine', (0, 0.46, 0.08), (0, 0.48, 0.14)); g.bone('neck', 'chest', (0, 0.53, 0.18), (0, 0.57, 0.24)); g.bone('head', 'neck', (0, 0.59, 0.25), (0, 0.6, 0.36))
    rng = np.random.default_rng(2)
    for i in range(58): # cloud, all of it
        z = 1 - 2 * (i + 0.5) / 58; a = i * 2.39996; r = math.sqrt(1 - z * z); d = np.array([r * math.cos(a), z, r * math.sin(a)]); B_.append(ball(np.array([0, 0.46, -0.05]) + d * np.array([0.27, 0.22, 0.31]), 0.085 + rng.random() * 0.045))
    g.add(join(egg((0, 0.46, -0.05), (0.29, 0.24, 0.33)), *B_), wool, bones=B, soft=0.07)
    fc = 'e9d6c6'; g.add(egg((0, 0.6, 0.31), (0.125, 0.145, 0.12), rot('x', 0.25)), fc, 0.012, 'head neck', 0.03)
    for s, n in ((1, 'L'), (-1, 'R')): g.bone('ear_' + n, 'head', (s * 0.11, 0.655, 0.255), (s * 0.19, 0.63, 0.25)); g.bone('eartip_' + n, 'ear_' + n, (s * 0.19, 0.63, 0.25), (s * 0.27, 0.6, 0.25)); g.add(egg((s * 0.185, 0.63, 0.25), (0.095, 0.04, 0.05), rot('z', -s * 0.35)), fc, 0.02, f'head ear_{n} eartip_{n}', 0.025)
    dark = 'b79f92'; limbs(g, dark, lambda g, c, d, b: g.add(cap((c[0], 0.05, c[2] + 0.012), (c[0], 0.075, c[2]), 0.05, 0.046), '8d776c', 0.008, b), [(0.13, 0.36, 0.12), (0.135, 0.22, 0.1), (0.135, 0.085, 0.12), (0.135, 0.02, 0.14)], [(0.13, 0.36, -0.2), (0.14, 0.22, -0.175), (0.14, 0.085, -0.205), (0.14, 0.02, -0.185)], (0.06, 0.048, 0.043))
    for q in ((0, 0.76, 0.25, 0.085), (0.08, 0.73, 0.23, 0.07), (-0.08, 0.73, 0.23, 0.07), (0.0, 0.72, 0.33, 0.055)): g.add(ball(q[:3], q[3]), wool, 0.02, 'head')
    g.bone('tail0', 'hips', (0, 0.5, -0.38), (0, 0.5, -0.45)); g.add(join(ball((0, 0.5, -0.42), 0.06), ball((0, 0.48, -0.47), 0.045)), wool, 0.02, 'tail0 hips', 0.03)
    # a last tuft of it in its mouth
    g.bone('bite', 'head', (0.02, 0.525, 0.43), (0.1, 0.53, 0.46)); g.add(join(ball((0.05, 0.525, 0.455), 0.045), ball((0.1, 0.535, 0.465), 0.036), ball((0.14, 0.55, 0.455), 0.026)), 'ffffff', 0.006, 'bite')
    c = (0, 0.6, 0.29); lidded(g, c, 0.45, 0.22, 1, 0.026, 'head', up=1); g.on('head', lambda: g.bit((0, 0.58, 0.31), (0, 0.0, 1), 0.016, '9c7f78', 0.6, 0, 0, 1.4))
    for s in (-1, 1): g.on('head', lambda: g.bit(c, (s * 0.7, -0.1, 1), 0.024, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.46, -0.02, -0.56), hi=(0.46, 0.92, 0.56), cell=0.0118, tris=5600, scale=0.7, aoR=0.09)

@pet
def pearl():
    # a pearl in a nightcap: the cap's end hangs loose, its mouth opens for a yawn
    sheen = lambda p: hexc('f3eadf') + (np.clip(p[:, 1:2] - 0.2, -0.3, 0.4)) * np.array([0.05, 0.02, 0.12]) + (n3(p * 5)[:, None] - 0.5) * np.array([0.05, -0.02, 0.05])
    g = Pet(0.02); g.bone('body', None, (0, 0, 0), (0, 0.36, 0)); g.add(ball((0, 0.36, 0), 0.36), sheen, bones='body')
    P = [(0.02, 0.74, -0.02), (0.14, 0.88, -0.03), (0.29, 0.86, -0.02), (0.36, 0.72, 0.02)]; g.bone('cap', 'body', (0, 0.58, -0.02), (0, 0.72, -0.02)); g.bone('tip0', 'cap', P[0], P[1]); g.bone('tip1', 'tip0', P[1], P[2]); g.bone('tip2', 'tip1', P[2], P[3])
    C = [((0, 0.575, -0.02), 0.285), ((0, 0.63, -0.02), 0.28), ((0.0, 0.69, -0.02), 0.25), ((0.012, 0.75, -0.02), 0.2), ((0.04, 0.805, -0.024), 0.15), ((0.09, 0.85, -0.028), 0.112), ((0.15, 0.878, -0.03), 0.09), ((0.21, 0.885, -0.026), 0.077), ((0.27, 0.868, -0.02), 0.067), ((0.32, 0.825, -0.008), 0.058), ((0.35, 0.77, 0.006), 0.051), ((0.362, 0.71, 0.02), 0.044)]
    mid = np.array([q for q, _ in C]); rings = [(mid[i], C[i][1], mid[min(i + 1, 11)] - mid[max(i - 1, 0)]) for i in range(12)]; rings[0] = (mid[0], C[0][1], (0, 1, 0)); bw = [('cap', 1), ('cap', 1), ('cap', 1), ('cap', 0.75), ('cap', 0.35), ('tip0', 0.8), ('tip0', 0.55), ('tip1', 0.9), ('tip1', 0.7), ('tip1', 0.35), ('tip2', 1), ('tip2', 1)]; nx = {'cap': 'tip0', 'tip0': 'tip1', 'tip1': 'tip2', 'tip2': 'tip1'}
    hoops(g, rings, ['7fa6c9' if i % 2 else 'f1ecdf' for i in range(11)], lambda i: {bw[i][0]: bw[i][1], nx[bw[i][0]]: 1 - bw[i][1]}, seg=22)
    h = g.layer((-0.36, 0.5, -0.36), (0.48, 0.76, 0.34), 1300, 0.0105); h.add(torus((0, 0.585, -0.02), 0.275, 0.042), 'f6f1e6', bones='cap'); h.add(rough(ball((0.37, 0.66, 0.03), 0.065), 0.008, 22), 'f6f1e6', 0.0, 'tip2')
    c = (0, 0.36, 0); lidded(g, c, 0.42, 0.14, 1, 0.05, 'body')
    for s in (-1, 1): g.on('body', lambda: g.bit(c, (s * 0.68, -0.1, 1), 0.048, BLUSH, 0.12, 0, 0, 1.25))
    p0, _ = g.skin(c, (0, -0.17, 1)); g.bone('mouth', 'body', p0); g.on('mouth', lambda: g.bit(c, (0, -0.22, 1), 0.062, '8c4a55', 0.35)); g.on('mouth', lambda: g.bit(c, (0, -0.255, 1), 0.036, 'e58c93', 0.3, 0.014))
    return dict(fig=g, lo=(-0.4, -0.03, -0.4), hi=(0.4, 0.75, 0.4), cell=0.0125, tris=2200, scale=0.52, aoR=0.09)

@pet
def droplet():
    # its hands down at its sides here: they go up to its face when it is looked at
    water = lambda p: hexc('8fd0e6') + np.clip(p[:, 1:2] - 0.35, -0.4, 0.6) * np.array([0.3, 0.16, 0.08]) + np.clip(p[:, 0:1] * -0.25, -0.05, 0.08)
    g = Pet(0.12); g.bone('body', None, (0, 0, 0), (0, 0.32, 0)); T = [(0, 0.56, 0), (0, 0.8, 0), (0.05, 0.92, 0)]; g.bone('tip0', 'body', T[0], T[1]); g.bone('tip1', 'tip0', T[1], T[2])
    A = 'body tip0 tip1'; g.add(egg((0, 0.32, 0), (0.33, 0.32, 0.32)), water, bones='body'); g.add(cap((0, 0.5, 0), (0.0, 0.8, 0), 0.19, 0.055), water, 0.14, A, 0.07); g.add(path([(0, 0.8, 0), (0.035, 0.9, 0), (0.1, 0.945, 0)], [0.055, 0.035, 0.016]), water, 0.05, 'tip1')
    pale = 'a9deee'
    for s, n in ((1, 'L'), (-1, 'R')):
        g.bone('foot_' + n, 'body', (s * 0.12, 0.05, 0.04), (s * 0.13, 0.02, 0.12)); g.add(egg((s * 0.13, 0.03, 0.12), (0.09, 0.045, 0.12)), pale, 0.03, f'foot_{n}')
        g.bone('hand_' + n, 'body', (s * 0.31, 0.3, 0.06), (s * 0.4, 0.2, 0.1)); h = g.layer((min(s * 0.24, s * 0.56), 0.05, -0.06), (max(s * 0.24, s * 0.56), 0.4, 0.26), 420, 0.012)
        h.add(cap((s * 0.31, 0.3, 0.06), (s * 0.4, 0.2, 0.1), 0.05, 0.058), pale, bones=f'hand_{n}', soft=0.02)
        for k in (-1, 0, 1): q = np.array([s * 0.4, 0.2, 0.1]); h.add(cap(q, q + np.array([s * 0.045, -0.08, k * 0.045]), 0.032, 0.024), pale, 0.014, f'hand_{n}')
    c = (0, 0.32, 0); lidded(g, c, 0.33, 0.32, 1, 0.038, 'body'); g.on('body', lambda: mouth(g, c, (0, 0.1, 1), 0.024, r=0.006))
    for s in (-1, 1): g.on('body', lambda: g.bit(c, (s * 0.62, 0.12, 1), 0.05, 'f3a9b4', 0.14, 0, 0, 1.2))
    g.on('tip0', lambda: g.bit((0, 0.5, 0), (-0.55, 0.5, 0.75), 0.05, 'f4fcff', 0.2, 0, 0.7, 0.55)); g.on('body', lambda: g.bit((0, 0.5, 0), (-0.68, 0.18, 0.7), 0.02, 'f4fcff', 0.2))
    return dict(fig=g, lo=(-0.4, -0.04, -0.4), hi=(0.4, 1.0, 0.4), cell=0.0125, tris=3000, scale=0.54, aoR=0.09)

@pet
def bell():
    gold = [hexc('dba94a') * k for k in (0.62, 0.7, 0.8, 0.9, 0.95, 1.0, 1.04, 1.08, 1.12)]; rim = 'b9822f'
    out = [(0.325, 0.128), (0.355, 0.135), (0.372, 0.165), (0.355, 0.21), (0.353, 0.222), (0.345, 0.25), (0.32, 0.27), (0.29, 0.33), (0.265, 0.4), (0.248, 0.48), (0.234, 0.56), (0.22, 0.64), (0.222, 0.648), (0.214, 0.67), (0.19, 0.69), (0.15, 0.725), (0.08, 0.752), (0.0, 0.76)]
    cols = [gold[4], gold[5], gold[5], rim, rim, rim, gold[5], gold[6], gold[6], gold[6], gold[7], rim, rim, gold[7], gold[7], gold[8], gold[8]]
    g = Pet(0.02); g.bone('body', None, (0, 0, 0), (0, 0.4, 0)); turned(g, out, cols, {'body': 1.0}, seg=26); turned(g, [(0.0, 0.46), (0.17, 0.44), (0.24, 0.32), (0.3, 0.15), (0.325, 0.128)], ['5c4420', '6b5026', '7a5c2a', '8a6a30'], {'body': 1.0}, seg=20)
    f = ghost(g); f.add(lathe([(0, 0.13)] + out[1:], (0, 0, 0), 0.0), 'dba94a', bones='body'); g.add(torus((0, 0.83, 0), 0.075, 0.028, 'z'), rim, bones='body')
    g.bone('clap', 'body', (0, 0.42, 0), (0, 0.12, 0)); h = g.layer((-0.12, -0.02, -0.12), (0.12, 0.45, 0.12), 420, 0.013); h.add(ball((0, 0.12, 0), 0.085), '8a6a38', bones='clap'); h.add(cap((0, 0.4, 0), (0, 0.15, 0), 0.022), '8a6a38', 0.02, 'clap')
    for s, n in ((1, 'L'), (-1, 'R')):
        x = s * 0.17; g.bone('foot_' + n, 'body', (x, 0.2, 0.05), (x, 0.04, 0.09)); h = g.layer((x - 0.08, -0.02, -0.02), (x + 0.08, 0.27, 0.2), 380, 0.0115); h.add(cap((x, 0.24, 0.03), (x, 0.05, 0.05), 0.032), '8a5a3a', bones=f'foot_{n}'); h.add(egg((x, 0.036, 0.09), (0.064, 0.041, 0.092)), '8a5a3a', 0.01, f'foot_{n}')
    g.add(join(egg((-0.085, 0.735, 0.16), (0.075, 0.05, 0.035), rot('z', 0.3)), egg((0.085, 0.735, 0.16), (0.075, 0.05, 0.035), rot('z', -0.3)), ball((0, 0.73, 0.17), 0.032)), '5f8f8a', 0.01, 'body')
    c = (0, 0.45, 0); lidded(f, c, 0.36, 0.06, 1, 0.036, 'body'); p0, _ = f.skin(c, (0, -0.2, 1)); g.bone('mouth', 'body', p0); f.on('mouth', lambda: f.bit(c, (0, -0.2, 1), 0.026, '7a3b30', 0.5))
    for s in (-1, 1): f.on('body', lambda: f.bit(c, (s * 0.62, -0.13, 1), 0.034, BLUSH, 0.12, 0, 0, 1.25))
    for i, (x, y, r) in enumerate(((0.02, 0.5, 0.036), (-0.02, 0.5, 0.026), (0.01, 0.5, 0.019))): # the hiccup: drawn up to nothing inside it till it comes
        g.bone(f'bub{i}', 'body', (x, y, 0.05)); h = g.layer((x - 0.05, y - 0.05, 0), (x + 0.05, y + 0.05, 0.1), 90, 0.011); h.add(ball((x, y, 0.05), r), 'dff1f2', bones=f'bub{i}')
    return dict(fig=g, lo=(-0.2, 0.64, -0.1), hi=(0.2, 0.96, 0.24), cell=0.0085, tris=1100, scale=0.55, aoR=0.09)

@pet
def octopus():
    # the captain up on eight arms
    skin = lambda p: hexc('e58a72') + (n3(p * 9)[:, None] - 0.5) * 0.1 + np.clip(0.3 - p[:, 1:2], 0, 0.3) * 0.35
    g = Pet(0.05); g.bone('body', None, (0, 0.3, 0), (0, 0.32, 0)); g.bone('head', 'body', (0, 0.38, 0), (0, 0.56, 0))
    g.add(egg((0, 0.52, 0), (0.27, 0.28, 0.26)), skin, bones='head body', soft=0.06); g.add(egg((0, 0.3, 0), (0.2, 0.14, 0.2)), skin, 0.08, 'body')
    for i in range(8):
        a = (i + 0.5) * math.pi / 4; d = np.array([math.sin(a), 0, math.cos(a)]); R = [d * 0.13 + [0, 0.27, 0], d * 0.3 + [0, 0.24, 0], d * 0.42 + [0, 0.06, 0], d * 0.55 + [0, 0.075, 0]]
        for k in range(3): g.bone(f'arm{i}_{k}', 'body' if k == 0 else f'arm{i}_{k - 1}', R[k], R[k + 1])
        P = [R[0], d * 0.21 + [0, 0.275, 0], R[1], d * 0.38 + [0, 0.14, 0], R[2], d * 0.48 + [0, 0.045, 0], R[3]]; g.add(path(P, [0.085, 0.078, 0.066, 0.055, 0.045, 0.036, 0.02]), skin, 0.03, f'body arm{i}_0 arm{i}_1 arm{i}_2', 0.03)
    navy, RR = '2f3f63', rot('z', 0.16) @ rot('x', 0.1); c0 = np.array([0.02, 0.79, -0.01]); g.bone('hat', 'head', (0, 0.76, 0), (0, 0.9, 0)); h = g.layer((-0.36, 0.64, -0.36), (0.38, 1.02, 0.42), 1500, 0.0115)
    h.add(egg(c0 + [0, 0.065, 0], (0.27, 0.09, 0.27), RR), 'f6f2e8', bones='hat'); turned(h, [(0.0, -0.045), (0.21, -0.05), (0.219, -0.04), (0.2215, -0.036), (0.2235, -0.024), (0.2215, -0.012), (0.222, -0.01), (0.226, 0.045)], [navy, navy, navy, 'e3b650', 'e3b650', navy, navy], {'hat': 1.0}, R=RR, o=c0, seg=24)
    h.add(cut(egg(c0 + [0.0, -0.055, 0.13], (0.2, 0.026, 0.19), RR), box((0, 0.76, -0.22), (1, 1, 0.24), 0)), '1f2740', 0.0, 'hat'); h.on('hat', lambda: h.bit(c0 + [0, 0.05, 0], (0.0, 0.02, 1), 0.042, 'e3b650', 0.4, 0.004))
    c = (0, 0.49, 0); lidded(g, c, 0.42, 0.06, 1, 0.046, 'head'); g.on('head', lambda: mouth(g, c, (0, -0.16, 1), 0.034, r=0.0075))
    for s in (-1, 1): g.on('head', lambda: g.bit(c, (s * 0.72, -0.12, 1), 0.044, BLUSH, 0.12, 0, 0, 1.25))
    return dict(fig=g, lo=(-0.62, -0.02, -0.62), hi=(0.62, 0.84, 0.62), cell=0.0135, tris=5200, scale=0.62, aoR=0.09)

@pet
def crab():
    # half out of its teacup: the cup is a thing of its own behind it, to be lifted, carried, and drawn back into
    red = lambda p: hexc('e27a5c') + (n3(p * 10)[:, None] - 0.5) * 0.1
    tilt = rot('x', 0.95); at = np.array([0, 0.36, -0.24])
    g = Pet(0.03); g.bone('base', None, (0, 0.3, 0), (0, 0.31, 0)); g.bone('body', 'base', (0, 0.32, 0.1), (0, 0.32, 0.16)); g.bone('cup', 'base', (0, 0.34, -0.06), (0, 0.4, -0.24))
    g.add(egg((0, 0.32, 0.14), (0.2, 0.17, 0.2)), red, bones='body'); g.add(egg((0, 0.35, -0.02), (0.15, 0.14, 0.17)), red, 0.05, 'body')
    h = g.layer((0.2, 0.44, -0.26), (0.5, 0.7, 0.06), 420, 0.011); wh, bl_ = 'f4efe4', '5b86a8'; turned(g, [(0.0, 0.0), (0.15, -0.004), (0.172, 0.02), (0.2, 0.056), (0.225, 0.086), (0.238, 0.104), (0.268, 0.15), (0.292, 0.21), (0.302, 0.24), (0.322, 0.31), (0.328, 0.336), (0.342, 0.42), (0.338, 0.445), (0.322, 0.452)], [wh, wh, wh, wh, bl_, wh, wh, bl_, wh, bl_, wh, wh, wh], {'cup': 1.0}, R=tilt, o=at, seg=26); dim = [hexc(wh) * k for k in (0.98, 0.93, 0.86, 0.78, 0.7)]; turned(g, [(0.322, 0.452), (0.305, 0.44), (0.275, 0.31), (0.225, 0.17), (0.12, 0.085), (0.0, 0.075)], dim, {'cup': 1.0}, R=tilt, o=at, seg=22)
    h.add(path([(0.27 + 0.17 * math.sin(a), 0.56 - 0.06 * math.cos(a), -0.1 + 0.11 * math.cos(a)) for a in np.linspace(0, math.pi, 11)], 0.03), 'f4efe4', bones='cup')
    for s, n in ((1, 'L'), (-1, 'R')):
        e = (s * 0.1, 0.62, 0.265); g.bone('stalk_' + n, 'body', (s * 0.08, 0.44, 0.2), e); g.add(cap((s * 0.08, 0.43, 0.2), (s * 0.1, 0.59, 0.26), 0.026, 0.022), red, 0.02, f'stalk_{n} body', 0.02); g.add(ball(e, 0.048), 'f7f4ea', 0.0, f'stalk_{n}')
        p0, _ = g.skin(e, (0, 0.05, 1)); g.bone('eye_' + n, 'stalk_' + n, p0); g.bone('lid_' + n, 'stalk_' + n, p0); g.on('eye_' + n, lambda: g.bit(e, (0, 0.05, 1), 0.03, INK, 0.5)); g.on('eye_' + n, lambda: g.bit(e, (0.16, 0.26, 1), 0.009, 'ffffff', 0.5, 0.01))
        def lid():
            pts = []
            for i in range(9): a = -1 + i / 4; p, q = g.skin(e, p0 + np.array([a * 0.036, -(1 - a * a) * 0.018, 0]) - np.array(e)); pts.append(p + q * 0.003)
            g.line(pts, 0.007, INK)
        g.on('lid_' + n, lid); big = 1.25 if s > 0 else 0.95
        q = [(s * 0.16, 0.27, 0.22), (s * 0.29, 0.22, 0.3), (s * 0.27, 0.26, 0.4)]; g.bone('arm_' + n, 'body', q[0], q[1]); g.bone('fore_' + n, 'arm_' + n, q[1], q[2]); K = q[2]; g.bone('claw_' + n, 'fore_' + n, K, (s * 0.24, 0.3, 0.52)); g.bone('nip_' + n, 'claw_' + n, (s * 0.255, 0.31, 0.42), (s * 0.2, 0.35, 0.56))
        g.add(cap(q[0], q[1], 0.045, 0.04), red, 0.02, f'body arm_{n} fore_{n}', 0.02); g.add(cap(q[1], q[2], 0.04, 0.05), red, 0.012, f'arm_{n} fore_{n}', 0.02)
        lo = np.array([s * 0.255, 0.275, 0.49]); g.add(cut(egg(lo, (0.078 * big, 0.062 * big, 0.105 * big), rot('y', -s * 0.35)), box((s * 0.2, 0.275 + 0.1 * big, 0.53), (0.2, 0.09 * big, 0.12), 0.01)), red, 0.012, f'claw_{n}')
        h = g.layer(tuple(np.minimum((s * 0.36, 0, 0), (s * 0.08, 0, 0)) + [0, 0.26, 0.36]), tuple(np.maximum((s * 0.36, 0, 0), (s * 0.08, 0, 0)) + [0, 0.42, 0.66]), 260, 0.012); h.add(cut(egg((s * 0.247, 0.322, 0.49), (0.066 * big, 0.045 * big, 0.1 * big), rot('y', -s * 0.35)), box((s * 0.2, 0.21, 0.5), (0.3, 0.09, 0.3), 0)), red, bones=f'nip_{n}')
        for k in range(3):
            z = 0.2 - k * 0.09; L = [(s * 0.14, 0.24, z), (s * (0.32 + k * 0.02), 0.27, z + 0.04 - k * 0.05), (s * (0.43 + k * 0.01), 0.02, z + 0.06 - k * 0.09)]; m = (np.array(L[1]) * 0.35 + np.array(L[2]) * 0.65); i = k * 2 + (0 if s > 0 else 1)
            g.bone(f'leg{i}_0', 'body', L[0], L[1]); g.bone(f'leg{i}_1', f'leg{i}_0', L[1], L[2]); g.bone(f'leg{i}_2', f'leg{i}_1', L[2], L[2]); g.add(cap(L[0], L[1], 0.036, 0.031), red, 0.012, f'body leg{i}_0 leg{i}_1', 0.018); g.add(cap(L[1], L[2], 0.03, 0.013), red, 0.008, f'leg{i}_0 leg{i}_1', 0.015)
    c = (0, 0.33, 0.14); g.on('body', lambda: mouth(g, c, (0, 0.02, 1), 0.04, r=0.0075))
    for s in (-1, 1): g.on('body', lambda: g.bit(c, (s * 0.42, 0.06, 1), 0.026, BLUSH, 0.15, 0, 0, 1.3))
    return dict(fig=g, lo=(-0.52, -0.02, -0.24), hi=(0.52, 0.7, 0.66), cell=0.0115, tris=4400, scale=0.6, aoR=0.09)

@pet
def star():
    # asleep on the air, its blanket hanging round it
    gold = lambda p: hexc('ffdf8a') + np.clip(p[:, 1:2] - 0.5, -0.5, 0.4) * 0.12
    def five(p):
        q = p - np.array([0, 0.52, 0]); a = np.arctan2(q[:, 0], q[:, 1]); k = 2 * math.pi / 5; a = np.abs((a + k / 2) % k - k / 2); r = np.sqrt(q[:, 0] ** 2 + q[:, 1] ** 2)
        x, y = r * np.cos(a), r * np.sin(a); ra, rb = 0.44, 0.23; A = np.array([ra, 0]); B = np.array([rb * math.cos(k / 2), rb * math.sin(k / 2)]); e = B - A
        n = np.array([e[1], -e[0]]); n = n / np.linalg.norm(n); n = n if n @ A > 0 else -n
        d2 = (x - A[0]) * n[0] + (y - A[1]) * n[1]; return np.sqrt(np.maximum(d2 + 0.09, 0) ** 2 + np.maximum(np.abs(q[:, 2]) - 0.015, 0) ** 2) + np.minimum(np.maximum(d2 + 0.09, np.abs(q[:, 2]) - 0.015), 0) - 0.12
    g = Pet(0.03); g.bone('body', None, (0, 0.42, 0), (0, 0.5, 0)); g.bone('lamp', 'body', (0, 0.52, 0.0)); g.add(five, gold, bones='body')
    check = lambda p: np.where((p[:, 1] < 0.075 + 0.0 * p[:, 0])[:, None], hexc('f3efe2'), hexc('8ba4cf') + (n3(p * 9)[:, None] - 0.5) * 0.07)
    bl = lathe([(0.33, 0.0), (0.36, 0.05), (0.33, 0.22), (0.28, 0.36), (0.24, 0.45), (0.21, 0.45), (0.25, 0.34), (0.29, 0.2), (0.31, 0.05), (0.3, 0.0)], (0, 0, 0), 0.016)
    NR = 6; g.bone('wrap', 'body', (0, 0.4, 0), (0, 0.34, 0))
    for i in range(NR): a = i * 2 * math.pi / NR; d = np.array([math.sin(a), 0, math.cos(a) * 0.8]); g.bone(f'hem{i}', 'wrap', d * 0.29 + [0, 0.27, 0], d * 0.34 + [0, 0.02, 0])
    def hang(p):
        k = np.clip((0.33 - p[:, 1]) / 0.26, 0, 1); k = k * k * (3 - 2 * k); a = (np.arctan2(p[:, 0], p[:, 2] / 0.8) / (2 * math.pi / NR)) % NR; i = np.floor(a).astype(int) % NR; f = a - np.floor(a); f = f * f * (3 - 2 * f); out = {'wrap': 1 - k}
        for j in range(NR): out[f'hem{j}'] = k * (np.where(i == j, 1 - f, 0) + np.where((i + 1) % NR == j, f, 0))
        return out
    h = g.layer((-0.46, -0.04, -0.4), (0.46, 0.52, 0.4), 3000, 0.012); h.add(cut(lambda p: bl(p * np.array([0.92, 1, 1.25])) * 0.8, cap((0, 0.62, 0.34), (0, 0.36, 0.42), 0.2, 0.03)), check, weigh=hang); g.add(ball((0, 0.315, 0.245), 0.038), gold, 0.02, 'body')
    c = (0, 0.57, 0); lidded(g, c, 0.72, 0.12, 1, 0.034, 'body', white=False)
    for s in (-1, 1): g.on('body', lambda: g.bit(c, (s * 1.2, -0.12, 1), 0.032, BLUSH, 0.12, 0, 0, 1.25))
    p0, _ = g.skin(c, (0, -0.2, 1)); g.bone('mouth', 'body', p0); g.on('mouth', lambda: g.bit(c, (0, -0.2, 1), 0.022, '9a5a4a', 0.4))
    return dict(fig=g, lo=(-0.56, 0.0, -0.4), hi=(0.56, 1.1, 0.42), cell=0.0125, tris=2600, scale=0.56, aoR=0.09)

for name, fn in Pets.items():
    if ONLY and name not in ONLY: continue
    cast(name, **fn())
