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
    def __init__(s, k=0.05): super().__init__(k); s.bones = {}; s.own = []; s.bitbone = []; s.sheets = []
    def bone(s, name, parent, at, to=None): s.bones[name] = (parent, tuple(at), tuple(to if to is not None else at)); return s
    def add(s, f, col, k=None, bones='', soft=0.02, weigh=None): super().add(f, col, k); s.own.append((bones.split(), soft, weigh)); return s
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

def lidded(g, c, w, h, z, r, head, far=2.0, col=INK):
    """a pair of eyes that open and shut: each eye a bone (eye_L, eye_R) and each shut lid one (lid_L, lid_R), one drawn up to nothing while the other shows"""
    c = np.array(c, float)
    for s, n in ((1, 'L'), (-1, 'R')):
        p0, nn = g.skin(c, np.array([s * w, h, z], float), far); g.bone('eye_' + n, head, p0); g.bone('lid_' + n, head, p0)
        near = lambda ox, oy: p0 + np.array([ox, oy, 0]) - c
        def eye(): g.bit(c, near(0, 0), r, col, 0.5); g.bit(c, near(r * 0.34, r * 0.4), r * 0.3, 'ffffff', 0.5, r * 0.42)
        def lid():
            pts = []
            for i in range(9): a = -1 + i / 4; p, q = g.skin(c, near(a * r * 1.25, -(1 - a * a) * r * 0.75), far); pts.append(p + q * r * 0.08)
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

def cast(name, fig, lo, hi, cell, tris, scale=1.0, origin=(0, 0, 0), aoR=0.05):
    """to a .glb: one mesh, one skin"""
    lo, hi = np.array(lo, float), np.array(hi, float); n = np.ceil((hi - lo) / cell).astype(int) + 1
    ax = [lo[i] + np.arange(n[i]) * cell for i in range(3)]; G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3)
    D = np.concatenate([fig.field(G[i:i + 300000]) for i in range(0, len(G), 300000)]).reshape(n); D = np.pad(D, 1, constant_values=cell * 4)
    v, f, _, _ = marching_cubes(D, 0.0); v = lo + (v - 1) * cell
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(q) for q in v], [], [tuple(int(a) for a in q) for q in f]); me.update()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    if len(f) > tris:
        md = ob.modifiers.new('d', 'DECIMATE'); md.ratio = tris / len(f); dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.calc_loop_triangles(); v = np.array([q.co[:] for q in me.vertices]); F = [tuple(t.vertices) for t in me.loop_triangles]
    nr = fig.normal(v, cell * 0.7); col = fig.colour(v, cell * 0.8); W = fig.weights(v)
    ao = np.ones(len(v))
    for q in (0.25, 0.6, 1.0): ao = np.minimum(ao, 0.35 + 0.65 * np.clip(fig.field(v + nr * aoR * q) / (aoR * q), 0, 1))
    ao = 1 - (1 - ao) * 0.55 * fig.shade
    V, N, C = [tuple(q) for q in v], [tuple(q) for q in nr], [tuple(q) for q in col * ao[:, None]]; names = list(fig.bones); assert len(fig.bitbone) == len(fig.bits); own = []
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

for name, fn in Pets.items():
    if ONLY and name not in ONLY: continue
    cast(name, **fn())
