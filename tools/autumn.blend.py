# Builds the autumn set in Blender (run with bpy: python3 tools/autumn.blend.py public/assets/models/autumn.glb).
#
# Everything is made to stand among the game's own trees (treeModels.js), so it is built the same way:
#   · trunks and limbs are tubes wearing the game's bark (material bark_vc: glb/autumn.js swap in the forest's
#     own bark), uv wrapped like trunk() — twice around, 1.6 m per repeat — and darker at the foot;
#   · crowns are many leaf cards filling an ellipsoid, mostly near its surface and facing out, with normals
#     pointing out of the crown so it shades like one soft volume, darker inside and below (crown());
#     the cards' vertex colours carry the autumn colour in patches (crimson, scarlet, orange on the maples,
#     gold on the ginkgo) and the game paints a pale leaf-cluster texture over them (autumnleaf_vc);
#   · a carpet of fallen leaves lies under each tree;
#   · grass, silver-grass reeds, the scarecrow and the single falling leaf are plain geometry coloured by vertex
#     (materials *_vc), matte, low in triangles.
# Objects are named <asset>_<part> (mapleA_trunk, mapleA_crown, grassA, reeds, scarecrow, leaf …); autumn.js
# picks them apart by name. Blender is z-up; the exporter turns it to the game's y-up.
import sys, math, random
import bpy, bmesh
from mathutils import Vector, Matrix

OUT = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

V = lambda x=0.0, y=0.0, z=0.0: Vector((x, y, z))
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def mixc(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def rand_unit():
    z = random.random() * 2 - 1; a = random.random() * 6.283; r = math.sqrt(1 - z * z)
    return V(math.cos(a) * r, math.sin(a) * r, z)
def vnoise(x, y):  # cheap smooth noise for colour patches
    return math.sin(x * 1.7 + math.sin(y * 1.3) * 1.9) * 0.5 + math.sin(y * 2.3 - x * 0.7 + 1.2) * 0.5

# ---------------------------------------------------------------- materials (the game swaps these by name)
def vc_mat(name, double=True):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    bsdf.inputs['Roughness'].default_value = 0.95
    m.use_backface_culling = not double
    return m
MAT = {n: vc_mat(n) for n in ('bark_vc', 'autumnleaf_vc', 'agrass_vc', 'reed_vc', 'scare_vc', 'fleaf_vc')}

# ---------------------------------------------------------------- a mesh builder (uv, colour, optional custom normals)
class Build:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new()
        self.uv = self.bm.loops.layers.uv.new('UVMap')
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.normals = []; self.custom = False
    def face(self, pts, uvs=None, cols=None, normals=None):
        vs = [self.bm.verts.new(p) for p in pts]
        f = self.bm.faces.new(vs)
        for i, lp in enumerate(f.loops):
            lp[self.uv].uv = uvs[i] if uvs else (0, 0)
            c = cols[i] if cols else (1, 1, 1)
            lp[self.col] = (c[0], c[1], c[2], 1)
            self.normals.append(normals[i] if normals else None)
        if normals: self.custom = True
        return f
    def finish(self, mat, smooth=True):
        me = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(me); self.bm.free()
        for p in me.polygons: p.use_smooth = smooth
        if self.custom:
            # loops without their own normal keep the face's
            ns = []
            for p in me.polygons:
                for li in p.loop_indices:
                    n = self.normals[li]
                    ns.append(n.normalized() if n is not None else p.normal.copy())
            me.normals_split_custom_set(ns)
        me.materials.append(MAT[mat])
        o = bpy.data.objects.new(self.name, me); scene.collection.objects.link(o)
        return o

def frames(path):
    """parallel-transport frames along a polyline: (tangent, n1, n2) per point"""
    ts = []
    for i in range(len(path)):
        a = path[max(0, i - 1)]; b = path[min(len(path) - 1, i + 1)]
        ts.append((b - a).normalized())
    ref = V(1, 0, 0) if abs(ts[0].x) < 0.9 else V(0, 1, 0)
    n1 = (ref - ts[0] * ref.dot(ts[0])).normalized()
    out = []
    for i, t in enumerate(ts):
        if i:
            n1 = n1 - t * n1.dot(t)
            n1 = n1.normalized() if n1.length > 1e-6 else (V(1, 0, 0) - t * t.x).normalized()
        out.append((t, n1, t.cross(n1)))
    return out

def tube(b, path, radius, seg=8, uvU=2.0, colour=lambda p, t: (1, 1, 1), rmod=None, cap=False):
    """sweep a ring along path; radius(t) with t in 0..1; rmod(t, ang) scales it (root lobes, knots)"""
    fr = frames(path)
    lens = [0.0]
    for i in range(1, len(path)): lens.append(lens[-1] + (path[i] - path[i - 1]).length)
    L = lens[-1] or 1
    rings = []
    for i, p in enumerate(path):
        t = lens[i] / L; tg, n1, n2 = fr[i]; ring = []
        for j in range(seg + 1):
            a = j / seg * 6.283
            r = radius(t) * (rmod(t, a) if rmod else 1)
            ring.append(p + (n1 * math.cos(a) + n2 * math.sin(a)) * r)
        rings.append(ring)
    for i in range(len(path) - 1):
        for j in range(seg):
            q = [rings[i][j], rings[i][j + 1], rings[i + 1][j + 1], rings[i + 1][j]]
            uvs = [(j / seg * uvU, lens[i] / 1.6), ((j + 1) / seg * uvU, lens[i] / 1.6),
                   ((j + 1) / seg * uvU, lens[i + 1] / 1.6), (j / seg * uvU, lens[i + 1] / 1.6)]
            tt = [lens[i] / L, lens[i] / L, lens[i + 1] / L, lens[i + 1] / L]
            b.face(q, uvs, [colour(q[k], tt[k]) for k in range(4)])
    if cap:  # close the far end (stems, posts)
        c = path[-1]; ring = rings[-1]
        for j in range(seg):
            b.face([ring[j], ring[j + 1], c], None, [colour(c, 1)] * 3)

def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n; u = 1 - t
        out.append(p0 * u ** 3 + p1 * 3 * u * u * t + p2 * 3 * u * t * t + p3 * t ** 3)
    return out

# ================================================================ trees
def bark_shade(top):
    return lambda p, t: (lambda k: (k, k, k))(0.55 + 0.5 * min(1.0, p.z / max(1.0, top * 0.6)))

def tree_trunk(b, h, r0, r1, bend, flare, roots, top):
    ph = random.random() * 6.283
    path = [V(bend * (i / 10) ** 2 * h + math.sin(i / 10 * math.pi) * 0.04 * math.sin(ph + i), 0, i / 10 * h) for i in range(11)]
    path[0].z = -0.25  # foot sunk into the soil
    def rmod(t, a):
        foot = max(0.0, 1 - t) ** 3.2
        lobe = max(0.0, math.cos(roots * (a + t * 0.6) + ph)) ** 1.6
        knot = math.sin(a * 3.1 + t * 9 + ph) * 0.03
        return 1 + (flare - 1) * foot * (0.3 + 1.6 * lobe) + knot
    tube(b, path, lambda t: r0 + (r1 - r0) * t, seg=12, colour=bark_shade(top), rmod=rmod)
    return path

def limb(b, a, c, r, top, droop=0.0):
    mid = (a + c) / 2 + V(0, 0, -droop)
    path = bezier(a, a + (mid - a) * 0.9, mid + (c - mid) * 0.3, c, 4)
    tube(b, path, lambda t: r * (1 - 0.45 * t), seg=6, colour=bark_shade(top))

def crown(b, center, radii, count, size, palette, out_bias=0.65, size_var=0.4, ao=(0.5, 1.08), top_bias=None):
    """treeModels.js crown(), with each card coloured by its patch of the crown"""
    patches = [(rand_unit() * 0.8, random.randrange(len(palette))) for _ in range(7)]
    for _ in range(count):
        d = rand_unit(); r = random.random() ** 0.4
        p = V(center.x + d.x * radii.x * r, center.y + d.y * radii.y * r, center.z + d.z * radii.z * r)
        sz = size * (1 - size_var / 2 + random.random() * size_var)
        facing = (d * out_bias + rand_unit() * (1 - out_bias)).normalized()
        up = (d + V(0, 0, 0.6)).normalized(); up = up - facing * up.dot(facing)
        up = up.normalized() if up.length > 1e-3 else V(0, 0, 1)
        side = up.cross(facing).normalized(); base = p - up * (sz * 0.35)
        cs = [base - side * sz / 2, base + side * sz / 2, base + side * sz / 2 + up * sz, base - side * sz / 2 + up * sz]
        # which colour patch this card sits in; the sunlit top leans toward the tree's warmest colour
        rel = V((p.x - center.x) / radii.x, (p.y - center.y) / radii.y, (p.z - center.z) / radii.z)
        near = min(patches, key=lambda q: (q[0] - rel).length)[1]
        base_c = palette[near]
        if top_bias is not None: base_c = mixc(base_c, palette[top_bias], sstep(0.1, 0.9, rel.z) * 0.6)
        jit = 0.9 + random.random() * 0.2
        cols, ns = [], []
        for c in cs:
            q = min(1.0, math.sqrt(((c.x - center.x) / radii.x) ** 2 + ((c.y - center.y) / radii.y) ** 2 + ((c.z - center.z) / radii.z) ** 2))
            below = sstep(0.2, -0.8, (c.z - center.z) / radii.z)
            k = (ao[0] + (ao[1] - ao[0]) * q) * (1 - 0.25 * below) * jit
            cols.append((min(1, base_c[0] * k), min(1, base_c[1] * k), min(1, base_c[2] * k)))
            ns.append(V((c.x - center.x) / radii.x, (c.y - center.y) / radii.y, (c.z - center.z) / radii.z + 0.25))
        b.face(cs, [(0, 0), (1, 0), (1, 1), (0, 1)], cols, ns)

def litter(b, count, reach, palette, lift=0.17):
    """fallen leaves lying flat around the foot (the tree is set 0.15 m into the ground)"""
    for _ in range(count):
        a = random.random() * 6.283; r = 0.4 + reach * random.random() ** 0.7
        c = V(math.cos(a) * r, math.sin(a) * r, lift + random.random() * 0.02)
        sz = 0.55 + random.random() * 0.45; rot = random.random() * 6.283
        e1 = V(math.cos(rot), math.sin(rot), 0) * sz / 2; e2 = V(-math.sin(rot), math.cos(rot), 0) * sz / 2
        col = palette[random.randrange(len(palette))]; k = 0.62 + random.random() * 0.25
        col = (col[0] * k, col[1] * k, col[2] * k)
        up = V(0, 0, 1)
        b.face([c - e1 - e2, c + e1 - e2, c + e1 + e2, c - e1 + e2], [(0, 0), (1, 0), (1, 1), (0, 1)], [col] * 4, [up] * 4)

MAPLE = [(0.60, 0.07, 0.05), (0.84, 0.18, 0.07), (0.93, 0.42, 0.09), (0.95, 0.62, 0.16), (0.72, 0.12, 0.06)]
GINKGO = [(0.97, 0.80, 0.16), (0.99, 0.88, 0.32), (0.92, 0.70, 0.12), (0.80, 0.78, 0.22)]

def maple(name, sd, h=3.3, cr=(2.6, 2.5, 2.0), cards=118):
    random.seed(sd)
    top = h + cr[2] * 2.2
    t = Build(name + '_trunk')
    bend = 0.04 + random.random() * 0.04
    tree_trunk(t, h + 0.7, 0.36, 0.17, bend, 1.45, 5, top)
    cx = bend * h * 0.8; c = V(cx, 0, h + 1.6)
    for k in range(6):
        a = k * 1.05 + random.random() * 0.35
        frm = V(bend * h * 0.6, 0, h - 0.6 + random.random() * 0.6)
        to = V(cx + math.cos(a) * cr[0] * 0.7, math.sin(a) * cr[1] * 0.7, h + 1.1 + random.random() * 1.2)
        limb(t, frm, to, 0.12, top, droop=-0.2)
    t.finish('bark_vc')
    l = Build(name + '_crown')
    crown(l, c, V(*cr), cards, 1.6, MAPLE, top_bias=1)
    litter(l, 46, 3.2, MAPLE)
    l.finish('autumnleaf_vc')

def ginkgo(name, sd):
    random.seed(sd)
    h = 5.6; top = 10
    t = Build(name + '_trunk')
    tree_trunk(t, h + 1.5, 0.3, 0.1, 0.02, 1.3, 4, top)
    for k in range(9):
        z = 2.6 + k * 0.45; a = k * 2.4
        frm = V(0.02 * h * (z / h) ** 2, 0, z)
        to = frm + V(math.cos(a) * 1.25, math.sin(a) * 1.25, 1.0 + random.random() * 0.6)
        limb(t, frm, to, 0.07, top)
    t.finish('bark_vc')
    l = Build(name + '_crown')
    crown(l, V(0.1, 0, 5.4), V(1.9, 1.9, 3.0), 120, 1.35, GINKGO, out_bias=0.55, top_bias=1)
    crown(l, V(0.1, 0, 7.9), V(1.0, 1.0, 1.0), 18, 1.1, GINKGO, out_bias=0.5, top_bias=1)  # the spire
    litter(l, 52, 3.0, GINKGO)
    l.finish('autumnleaf_vc')

maple('mapleA', 11)
maple('mapleB', 23, h=2.9, cr=(2.3, 2.3, 1.85), cards=100)
ginkgo('ginkgo', 37)

# ================================================================ autumn grass: tufts of straw-gold blades
def blade(b, root, ang, h, w, lean, cbase, ctip, segs=3):
    """a tapered blade arching outward; normals lean up so a tuft shades softly, like the game's grass"""
    out = V(math.cos(ang), math.sin(ang), 0); side = V(-out.y, out.x, 0)
    pts = []
    for i in range(segs + 1):
        t = i / segs
        pts.append(root + out * (lean * h * t * t) + V(0, 0, h * t * (1 - 0.18 * t * t)))
    for i in range(segs):
        t0, t1 = i / segs, (i + 1) / segs
        w0, w1 = w * (1 - t0) ** 0.8, w * (1 - t1) ** 0.8
        q = [pts[i] - side * w0, pts[i] + side * w0, pts[i + 1] + side * w1, pts[i + 1] - side * w1]
        if i == segs - 1: q = [q[0], q[1], (pts[i + 1])]  # pointed tip
        cs = [mixc(cbase, ctip, t0), mixc(cbase, ctip, t0), mixc(cbase, ctip, t1), mixc(cbase, ctip, t1)][:len(q)]
        n = (out * 0.35 + V(0, 0, 1)).normalized()
        b.face(q, [(0, t0), (1, t0), (1, t1), (0, t1)][:len(q)], cs, [n] * len(q))

STRAW = [(0.86, 0.68, 0.34), (0.78, 0.55, 0.24), (0.70, 0.42, 0.20), (0.90, 0.78, 0.48), (0.55, 0.52, 0.24)]
def grass_tuft(name, sd, n, hmin, hmax, heads=0):
    random.seed(sd)
    b = Build(name)
    for _ in range(n):
        a = random.random() * 6.283; r = random.random() ** 0.6 * 0.16
        root = V(math.cos(a) * r, math.sin(a) * r, -0.04)
        tip = STRAW[random.randrange(len(STRAW))]
        base = (tip[0] * 0.38, tip[1] * 0.34, tip[2] * 0.25)
        blade(b, root, a + (random.random() - 0.5) * 0.9, hmin + (hmax - hmin) * random.random(), 0.018 + random.random() * 0.012,
              0.25 + random.random() * 0.4, base, tip)
    for _ in range(heads):  # seed heads: a thin stalk with a nodding spike
        a = random.random() * 6.283; h = hmax * (1.1 + random.random() * 0.35)
        root = V(math.cos(a) * 0.05, math.sin(a) * 0.05, -0.04)
        lean = V(math.cos(a), math.sin(a), 0) * 0.12
        path = bezier(root, root + V(0, 0, h * 0.5), root + lean * 0.6 + V(0, 0, h * 0.9), root + lean + V(0, 0, h), 4)
        tube(b, path, lambda t: 0.006, seg=3, colour=lambda p, t: (0.72, 0.58, 0.3))
        tipp = path[-1]; d = (path[-1] - path[-2]).normalized()
        spike = [tipp + d * (0.02 * i) + lean.normalized() * (0.012 * i * i * 0.1) for i in range(7)]
        tube(b, spike, lambda t: 0.018 * math.sin(math.pi * min(1, t * 1.1 + 0.05)), seg=4, colour=lambda p, t: (0.88, 0.74, 0.44), cap=True)
    b.finish('agrass_vc')

grass_tuft('grassA', 3, 26, 0.28, 0.55)
grass_tuft('grassB', 5, 20, 0.45, 0.8, heads=4)

# ================================================================ silver grass (억새): tall stems with silky plumes
def reeds(name, sd, stems=13):
    random.seed(sd)
    b = Build(name)
    for _ in range(stems):
        a = random.random() * 6.283; r = random.random() ** 0.5 * 0.3
        root = V(math.cos(a) * r, math.sin(a) * r, -0.05)
        h = 1.45 + random.random() * 0.75
        lean = V(math.cos(a), math.sin(a), 0) * (0.15 + random.random() * 0.25)
        path = bezier(root, root + V(0, 0, h * 0.45), root + lean * 0.5 + V(0, 0, h * 0.85), root + lean + V(0, 0, h), 6)
        tube(b, path, lambda t: 0.011 * (1 - 0.5 * t), seg=4, colour=lambda p, t: mixc((0.42, 0.36, 0.2), (0.78, 0.66, 0.44), t))
        # long arching leaves from the lower stem
        for k in range(2):
            la = a + (k - 0.5) * 2.2 + random.random() * 0.6
            blade(b, root + V(0, 0, 0.05 + k * 0.15), la, h * (0.55 + random.random() * 0.2), 0.02, 0.9 + random.random() * 0.5,
                  (0.38, 0.33, 0.16), (0.82, 0.66, 0.38), segs=4)
        # the plume: a fan of silky strands nodding over from the stem's tip
        top = path[-1]; d = (path[-1] - path[-2]).normalized()
        nod = lean.normalized() if lean.length > 1e-3 else V(1, 0, 0)
        for s in range(10):
            sa = s / 10 * 6.283 + random.random() * 0.5
            spread = V(math.cos(sa), math.sin(sa), 0) * 0.09 + nod * 0.13
            L = 0.28 + random.random() * 0.16
            p0 = top - d * 0.12 * random.random()
            sp = bezier(p0, p0 + d * L * 0.5, p0 + d * L * 0.7 + spread * 0.8, p0 + d * L * 0.55 + spread * 1.6 + V(0, 0, -L * 0.25), 4)
            side = d.cross(spread).normalized() if d.cross(spread).length > 1e-4 else V(1, 0, 0)
            for i in range(4):
                t0, t1 = i / 4, (i + 1) / 4
                w0, w1 = 0.022 * math.sin(math.pi * (0.15 + 0.85 * t0)) + 0.004, 0.022 * math.sin(math.pi * (0.15 + 0.85 * t1)) + 0.004
                q = [sp[i] - side * w0, sp[i] + side * w0, sp[i + 1] + side * w1, sp[i + 1] - side * w1]
                c0 = mixc((0.74, 0.6, 0.52), (0.95, 0.9, 0.82), t0); c1 = mixc((0.74, 0.6, 0.52), (0.95, 0.9, 0.82), t1)
                n = (spread.normalized() * 0.5 + V(0, 0, 1)).normalized()
                b.face(q, None, [c0, c0, c1, c1], [n] * 4)
    b.finish('reed_vc')

reeds('reeds', 41)

# ================================================================ the scarecrow
def lin(hx): return tuple(((int(hx[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
WOOD, WOOD_D = lin('8A6A48'), lin('5C4430')
BURLAP, BURLAP_D = lin('C9AC7C'), lin('A2865A')
STRAWC, STRAW_D = lin('E2C46A'), lin('B8923E')
DENIM, DENIM_D = lin('5D7489'), lin('41556A')
HAT, HAT_D, BAND = lin('D8B865'), lin('A88A42'), lin('8E2F24')
INK = lin('2A2420')

def plaid(p):
    """a worn red flannel: stripes both ways, by position"""
    u = ((p.x + p.y) * 9) % 1; v = (p.z * 9) % 1
    s = (0.22 if u < 0.22 else 0) + (0.22 if v < 0.22 else 0) + (0.12 if 0.5 < u < 0.56 else 0) + (0.12 if 0.5 < v < 0.56 else 0)
    base = lin('A23A2C')
    if s >= 0.44: return lin('3A1F1C')
    if s > 0.2: return mixc(base, lin('5E2622'), 0.7)
    if s > 0.1: return lin('D9C7A6')
    return base

def box(b, c, sx, sy, sz, col, rot=0.0):
    R = Matrix.Rotation(rot, 3, 'Z')
    P = [c + R @ V(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    F = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    for f in F:
        pts = [P[i] for i in f]
        cc = col(sum(pts, V()) / 4) if callable(col) else col
        sh = 0.82 if (sum(pts, V()) / 4 - c).z < -sz * 0.4 else 1
        b.face(pts, None, [tuple(x * sh for x in cc)] * 4)

def ellipsoid(b, c, r, col, nu=14, nv=9, squash=None):
    rings = []
    for i in range(nv + 1):
        t = i / nv * math.pi; ring = []
        for j in range(nu + 1):
            a = j / nu * 6.283
            p = V(math.sin(t) * math.cos(a) * r.x, math.sin(t) * math.sin(a) * r.y, math.cos(t) * r.z)
            if squash: p = squash(p)
            ring.append(c + p)
        rings.append(ring)
    for i in range(nv):
        for j in range(nu):
            q = [rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]]
            if i == 0: q = [q[0], q[1], q[2]]
            elif i == nv - 1: q = [q[0], q[1], q[3]]
            b.face(q, None, [col(p) if callable(col) else col for p in q])

def straw_tuft(b, at, direction, n=9, length=0.16, spread=0.6):
    d = direction.normalized()
    for _ in range(n):
        dd = (d + rand_unit() * spread).normalized(); L = length * (0.6 + random.random() * 0.7)
        side = dd.cross(V(0, 0, 1)); side = side.normalized() if side.length > 1e-3 else V(1, 0, 0)
        p0 = at + rand_unit() * 0.025; p1 = p0 + dd * L + V(0, 0, -L * 0.15)
        c = STRAWC if random.random() < 0.6 else STRAW_D
        tri = [p0 - side * 0.012, p0 + side * 0.012, p1]
        cs = [mixc(c, STRAW_D, 0.4), mixc(c, STRAW_D, 0.4), c]
        b.face(tri, None, cs)
        b.face(tri[::-1], None, cs[::-1])  # both sides lit: a straw seen from behind isn't a dark spike

def scarecrow():
    random.seed(53)
    b = Build('scarecrow')
    # the post and the crossbar it hangs on
    box(b, V(0, 0, 0.95), 0.1, 0.1, 2.1, lambda p: WOOD if (p.z * 3) % 1 > 0.15 else WOOD_D)
    box(b, V(0, 0, 1.45), 1.7, 0.08, 0.08, WOOD)
    # shirt: a sagging flannel body, a little fuller at the bottom, tucked into the trousers
    tube(b, [V(0, 0, 0.92 + i * 0.06) for i in range(11)], lambda t: 0.24 - 0.07 * t * t, seg=20, colour=lambda p, t: plaid(p),
         rmod=lambda t, a: 1 + 0.06 * math.sin(a * 3 + t * 5) + (-0.25 if abs(math.sin(a)) > 0.7 else 0) * 0.6)
    # sleeves along the crossbar, drooping a touch toward the cuffs
    for s in (-1, 1):
        path = [V(s * (0.14 + i * 0.064), 0, 1.46 - 0.08 * (i / 10) ** 2) for i in range(11)]
        tube(b, path, lambda t: 0.085 - 0.02 * t, seg=12, colour=lambda p, t: plaid(p))
        straw_tuft(b, V(s * 0.8, 0, 1.38), V(s, 0, -0.35), n=12, length=0.17)
    # trousers: two faded denim legs hanging from the waist, rope belt
    tube(b, [V(0, 0, 0.88), V(0, 0, 0.96)], lambda t: 0.25, seg=12, colour=lambda p, t: lin('8C6F45'))  # rope belt
    for s in (-1, 1):
        path = [V(s * 0.1, 0, 0.94), V(s * 0.12, 0.01, 0.7), V(s * 0.13, 0.03, 0.45)]
        tube(b, path, lambda t: 0.1 - 0.015 * t, seg=8, colour=lambda p, t: DENIM if (p.z * 7) % 1 > 0.12 else DENIM_D)
        straw_tuft(b, V(s * 0.13, 0.03, 0.45), V(0, 0, -1), n=12, length=0.18, spread=0.45)
    box(b, V(0.11, -0.12, 0.68), 0.1, 0.02, 0.1, lin('B56A3A'))  # a patch on the knee
    # neck straw and the sack head, tied off with twine
    straw_tuft(b, V(0, 0, 1.55), V(0, 0, 1), n=16, length=0.1, spread=1.2)
    ellipsoid(b, V(0, 0, 1.8), V(0.2, 0.19, 0.22), lambda p: BURLAP if (p.x * 40 + p.z * 40) % 2 > 0.3 else BURLAP_D,
              squash=lambda p: p * (1 + 0.04 * math.sin(p.x * 30) * math.sin(p.z * 25)))
    tube(b, [V(0, 0, 1.6), V(0, 0, 1.64)], lambda t: 0.1, seg=10, colour=lambda p, t: lin('7A5E3C'))
    # face (looking along -y): button eyes, a triangle nose patch, a stitched grin
    for s in (-1, 1):
        ellipsoid(b, V(s * 0.075, -0.18, 1.85), V(0.032, 0.012, 0.032), INK, nu=8, nv=5)
    b.face([V(-0.03, -0.205, 1.79), V(0.03, -0.205, 1.79), V(0, -0.215, 1.83)], None, [lin('B9562F')] * 3)
    for i in range(7):
        x = -0.09 + i * 0.03; z = 1.73 - 0.018 * math.cos((i - 3) / 3 * 1.2) + 0.012
        y = -0.165 - 0.025 * math.cos(x * 6)
        box(b, V(x, y, z), 0.006, 0.01, 0.034, INK)
        if i < 6: box(b, V(x + 0.015, y - 0.002, z + 0.002), 0.03, 0.008, 0.006, INK)
    # the straw hat: wide floppy brim, a crown, a red band; tipped a little
    hat = Build('scare_hat_tmp')
    R = Matrix.Rotation(0.12, 4, 'X') @ Matrix.Rotation(0.2, 4, 'Z')
    seg = 20
    for j in range(seg):
        a0, a1 = j / seg * 6.283, (j + 1) / seg * 6.283
        def rim(a, r, z): return V(math.cos(a) * r, math.sin(a) * r, z - 0.02 * math.sin(a * 2.0) * (r > 0.3))
        q = [rim(a0, 0.17, 0), rim(a0, 0.4, -0.03), rim(a1, 0.4, -0.03), rim(a1, 0.17, 0)]
        hat.face(q, None, [HAT_D if j % 4 == 0 else HAT] * 4)
        q2 = [rim(a0, 0.17, 0), rim(a1, 0.17, 0), rim(a1, 0.12, 0.17), rim(a0, 0.12, 0.17)]
        hat.face(q2, None, [BAND if 0.0 < 0.04 else HAT] * 2 + [HAT, HAT])
        hat.face([rim(a0, 0.12, 0.17), rim(a1, 0.12, 0.17), V(0, 0, 0.2)], None, [HAT_D] * 3)
    ho = hat.finish('scare_vc', smooth=False)
    ho.data.transform(Matrix.Translation(V(0, 0.01, 1.96)) @ R)
    o = b.finish('scare_vc', smooth=False)
    # join the hat into the scarecrow
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); ho.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()

scarecrow()

# ================================================================ one falling leaf (maple, five-lobed, folded on its midrib)
def falling_leaf():
    b = Build('leaf')
    n = 30; S = 0.075
    def rr(a):
        lobes = abs(math.cos(a * 2.5)) ** 0.7
        return S * (0.42 + 0.58 * lobes) * (0.55 if abs(((a + math.pi / 2) % 6.283) - math.pi) < 0.45 else 1)
    pts = []
    for i in range(n):
        a = i / n * 6.283 - math.pi / 2 + math.pi  # the stem notch at the bottom
        r = rr(a)
        x, y = math.cos(a) * r, math.sin(a) * r
        pts.append(V(x, y, abs(x) * 0.35))  # folded up from the midrib
    c = V(0, 0, 0)
    for i in range(n):
        p, q = pts[i], pts[(i + 1) % n]
        b.face([c, p, q], None, [(0.8, 0.8, 0.8), (1, 1, 1), (1, 1, 1)], [V(0, 0, 1)] * 3)
    b.face([V(-0.004, 0, 0), V(0.004, 0, 0), V(0, -0.11, 0.01)], None, [(0.55, 0.45, 0.35)] * 3, [V(0, 0, 1)] * 3)  # stem
    b.finish('fleaf_vc')

falling_leaf()

# ---------------------------------------------------------------- export
for o in scene.objects: print(o.name, len(o.data.polygons), 'faces')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_vertex_color='MATERIAL', export_materials='EXPORT')
print('wrote', OUT)
