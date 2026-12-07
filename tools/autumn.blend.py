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
        if smooth and not self.custom:  # weld shared corners: smooth shading, and a smaller file
            bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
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
    litter(l, 90, 3.8, MAPLE)  # a thick russet carpet under every maple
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

# ================================================================ the scarecrow: a cute wooden one
# A round log slice for a face (rings and a rim of bark), big googly eyes, a button nose and a little slot of a
# mouth; a straw hat pushed back; a shirt cut from one pale board, with a zigzag stitch across the yoke, three
# wooden buttons and two stitched-on patches; thin dowels for neck, arms and leg. Everything soft and light.
def lin(hx): return tuple(((int(hx[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
PINE, PINE_D, PINE_L = lin('E6CFA6'), lin('CDB088'), lin('F1E0C0')
DOWEL = lin('E9D5B0')
RING_A, RING_B, BARK = lin('D9B98C'), lin('C49C6A'), lin('6B4A33')
EYE_W, INK, NOSE = lin('FAF7F0'), lin('1E1A18'), lin('3A2A22')
STRAW_A, STRAW_B, STRAW_C = lin('E4C98E'), lin('CFAE6C'), lin('B8955A')
STITCH = lin('3B2B22')

def cylinder(b, c, axis, r, h, col, seg=20, cap_col=None, rings=None):
    """a short cylinder along axis (unit) centred at c; the cap facing +axis can be painted in rings"""
    ax = axis.normalized(); ref = V(0, 0, 1) if abs(ax.z) < 0.9 else V(1, 0, 0)
    e1 = ax.cross(ref).normalized(); e2 = ax.cross(e1)
    f0, f1 = c - ax * h / 2, c + ax * h / 2
    ring = lambda base, rr: [base + (e1 * math.cos(j / seg * 6.283) + e2 * math.sin(j / seg * 6.283)) * rr for j in range(seg)]
    lo, hi = ring(f0, r), ring(f1, r)
    for j in range(seg):
        k = (j + 1) % seg
        b.face([lo[j], lo[k], hi[k], hi[j]], None, [col] * 4)
    b.face(lo[::-1], None, [col] * seg)
    if rings:  # concentric bands on the front cap: (radius fraction, colour) from the centre out
        prev = None
        for frac, rc in rings:
            cur = ring(f1 + ax * 0.0005, r * frac)
            if prev is None: b.face(cur, None, [rc] * seg)
            else:
                for j in range(seg):
                    k = (j + 1) % seg
                    b.face([prev[j], prev[k], cur[k], cur[j]], None, [rc] * 4)
            prev = cur
    else:
        b.face(hi, None, [cap_col or col] * seg)

def slab(b, outline, y0, y1, col_front, col_side):
    """a flat board: outline in (x, z), from y0 (front) to y1 (back)"""
    fr = [V(x, y0, z) for x, z in outline]; bk = [V(x, y1, z) for x, z in outline]
    b.face(fr[::-1], None, [col_front] * len(fr))
    b.face(bk, None, [col_side] * len(bk))
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        b.face([fr[i], fr[j], bk[j], bk[i]], None, [col_side] * 4)

def bar(b, p, q, w, d, col, y):
    """a small flat bar from p to q (x, z) lying on the board's face at depth y — stitches, grain"""
    dx, dz = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dz) or 1
    nx, nz = -dz / L * w / 2, dx / L * w / 2
    pts = [V(p[0] - nx, y, p[1] - nz), V(q[0] - nx, y, q[1] - nz), V(q[0] + nx, y, q[1] + nz), V(p[0] + nx, y, p[1] + nz)]
    b.face(pts[::-1], None, [col] * 4)

def scarecrow():
    random.seed(53)
    b = Build('scarecrow')
    Y = -0.03  # the shirt's front face
    # dowels: a leg into the ground, the neck, the arms straight through
    cylinder(b, V(0, 0.0, 0.42), V(0, 0, 1), 0.028, 0.95, DOWEL, seg=10)
    cylinder(b, V(0, 0.0, 1.4), V(0, 0, 1), 0.026, 0.3, DOWEL, seg=10)
    cylinder(b, V(0, 0.0, 1.2), V(1, 0, 0), 0.026, 1.5, DOWEL, seg=10)
    # the shirt: one board, a T with a scooped neck and a flared hem
    out = [(-0.16, 1.36), (-0.06, 1.3), (0.06, 1.3), (0.16, 1.36),           # neck
           (0.42, 1.33), (0.46, 1.27), (0.45, 1.09), (0.27, 1.08),           # right sleeve
           (0.29, 0.62), (0.08, 0.6), (-0.08, 0.6), (-0.29, 0.62),           # body and hem
           (-0.27, 1.08), (-0.45, 1.09), (-0.46, 1.27), (-0.42, 1.33)]       # left sleeve
    slab(b, out, Y, 0.03, PINE, PINE_D)
    # grain: a few long, faint lines down the board
    for gx in (-0.21, -0.12, -0.02, 0.09, 0.19, 0.24):
        z0 = 0.64 + random.random() * 0.08; z1 = 1.26 - random.random() * 0.1
        bar(b, (gx, z0), (gx + 0.01, z1), 0.006, 0, PINE_D, Y - 0.001)
    # the zigzag stitch across the yoke
    zz = [(-0.27 + i * 0.054, 1.17 - (0.025 if i % 2 else 0)) for i in range(11)]
    for p, q in zip(zz, zz[1:]): bar(b, p, q, 0.008, 0, PINE_D, Y - 0.0015)
    # three wooden buttons
    for z in (1.05, 0.93, 0.81):
        cylinder(b, V(0, Y - 0.008, z), V(0, -1, 0), 0.018, 0.016, PINE_D, seg=10, cap_col=lin('B8976B'))
    # stitched patches: a square on the belly, a little one on each sleeve
    def patch(cx, cz, w, h, tilt=0.0):
        cs = [(-w / 2, -h / 2), (w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2)]
        rot = lambda x, z: (cx + x * math.cos(tilt) - z * math.sin(tilt), cz + x * math.sin(tilt) + z * math.cos(tilt))
        pts = [rot(x, z) for x, z in cs]
        for i in range(4):
            p, q = pts[i], pts[(i + 1) % 4]
            bar(b, p, q, 0.007, 0, STITCH, Y - 0.002)
            n = 4
            for k in range(1, n):  # the cross stitches over the edge
                t = k / n; mx, mz = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
                dx, dz = q[0] - p[0], q[1] - p[1]; L = math.hypot(dx, dz)
                ox, oz = -dz / L * 0.018, dx / L * 0.018
                bar(b, (mx - ox, mz - oz), (mx + ox, mz + oz), 0.006, 0, STITCH, Y - 0.002)
    patch(0.13, 0.75, 0.12, 0.11, 0.08)
    patch(-0.33, 1.2, 0.07, 0.05, -0.1)
    patch(0.31, 1.25, 0.07, 0.05, 0.12)
    # the face: a log slice with growth rings and a ring of bark
    face_c = V(0, 0, 1.68)
    rings = [(0.12, RING_A), (0.3, RING_B), (0.42, RING_A), (0.58, RING_B), (0.7, RING_A), (0.84, RING_B), (0.9, RING_A), (1.0, BARK)]
    cylinder(b, face_c, V(0, -1, 0), 0.25, 0.09, BARK, seg=28, rings=rings)
    fy = -0.046  # the face's front
    for s in (-1, 1):  # googly eyes, looking a little up and in
        cylinder(b, V(s * 0.085, fy - 0.008, 1.73), V(0, -1, 0), 0.055, 0.016, EYE_W, seg=18)
        cylinder(b, V(s * 0.085 - s * 0.012, fy - 0.018, 1.74), V(0, -1, 0), 0.03, 0.006, INK, seg=14)
        cylinder(b, V(s * 0.085 - s * 0.012 + 0.01, fy - 0.022, 1.752), V(0, -1, 0), 0.008, 0.003, EYE_W, seg=8)  # glint
    ellipsoid(b, V(0, fy - 0.01, 1.655), V(0.036, 0.03, 0.036), NOSE, nu=12, nv=7)
    box(b, V(0, fy - 0.006, 1.585), 0.13, 0.012, 0.03, INK)
    # the straw hat, pushed back on the head: woven in a checker of straw tones
    hat = Build('scare_hat_tmp')
    seg = 36
    def weave(j, i): return (STRAW_A, STRAW_B, STRAW_C)[(j + i) % 2 + (1 if (j * 7 + i * 3) % 11 == 0 else 0)]
    def pt(a, r, z): return V(math.cos(a) * r, math.sin(a) * r, z)
    brim = [0.17, 0.24, 0.31, 0.37]
    for j in range(seg):
        a0, a1 = j / seg * 6.283, (j + 1) / seg * 6.283
        for i in range(len(brim) - 1):
            r0, r1 = brim[i], brim[i + 1]
            droop = lambda r: -0.05 * ((r - 0.17) / 0.2) ** 2
            q = [pt(a0, r0, droop(r0)), pt(a0, r1, droop(r1)), pt(a1, r1, droop(r1)), pt(a1, r0, droop(r0))]
            c = weave(j, i); hat.face(q, None, [c] * 4); hat.face(q[::-1], None, [tuple(x * 0.8 for x in c)] * 4)
        crown_r = [(0.17, 0.0), (0.165, 0.07), (0.15, 0.13), (0.11, 0.17), (0.0, 0.185)]
        for i in range(len(crown_r) - 1):
            (r0, z0), (r1, z1) = crown_r[i], crown_r[i + 1]
            q = [pt(a0, r0, z0), pt(a1, r0, z0), pt(a1, r1, z1), pt(a0, r1, z1)]
            if r1 == 0: q = q[:3]
            hat.face(q, None, [weave(j, i + 5)] * len(q))
    ho = hat.finish('scare_vc', smooth=False)
    ho.data.transform(Matrix.Translation(V(0, 0.06, 1.86)) @ Matrix.Rotation(-0.42, 4, 'X'))  # tipped back
    o = b.finish('scare_vc', smooth=False)
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True); ho.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.join()

def box(b, c, sx, sy, sz, col):
    P = [c + V(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        b.face([P[i] for i in f], None, [col] * 4)

def ellipsoid(b, c, r, col, nu=14, nv=9):
    rings = [[c + V(math.sin(i / nv * math.pi) * math.cos(j / nu * 6.283) * r.x, math.sin(i / nv * math.pi) * math.sin(j / nu * 6.283) * r.y,
                    math.cos(i / nv * math.pi) * r.z) for j in range(nu + 1)] for i in range(nv + 1)]
    for i in range(nv):
        for j in range(nu):
            q = [rings[i][j], rings[i + 1][j], rings[i + 1][j + 1], rings[i][j + 1]]
            if i == 0: q = [q[0], q[1], q[2]]
            elif i == nv - 1: q = [q[0], q[1], q[3]]
            b.face(q, None, [col] * len(q))

scarecrow()
reeds('reedsS', 77, stems=7)  # a lighter clump for the field around you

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

# ================================================================ heaps of fallen maple leaves (raked up, or drifted against something)
def leaf_shape(b, c, size, rot, tilt_axis, tilt, col):
    """one small maple leaf, 10 points round, lying at c (rotated about z by rot, tipped by tilt)"""
    R = Matrix.Rotation(tilt, 3, tilt_axis) @ Matrix.Rotation(rot, 3, 'Z')
    pts = []
    for i in range(10):
        a = i / 10 * 6.283 - math.pi / 2
        r = size * (1.0 if i % 2 == 0 else 0.5) * (0.6 if i == 5 else 1)
        pts.append(c + R @ V(math.cos(a) * r, math.sin(a) * r, 0))
    ctr = c + R @ V(0, 0, size * 0.12)
    dark = tuple(x * 0.75 for x in col)
    for i in range(10):
        b.face([ctr, pts[i], pts[(i + 1) % 10]], None, [dark, col, col])

def leafpile(name, sd, radius, height, n):
    random.seed(sd)
    b = Build(name)
    for _ in range(n):
        a = random.random() * 6.283; r = random.random() ** 0.6 * radius
        z = height * max(0.0, 1 - (r / radius) ** 2) ** 0.8 + random.random() * 0.03
        c = V(math.cos(a) * r, math.sin(a) * r, z)
        col = MAPLE[random.randrange(len(MAPLE))]
        if random.random() < 0.12: col = (0.35, 0.2, 0.1)  # a few already brown
        k = 0.85 + random.random() * 0.2
        leaf_shape(b, c, 0.07 + random.random() * 0.04, random.random() * 6.283, 'X' if random.random() < 0.5 else 'Y',
                   (random.random() - 0.5) * 1.0, tuple(x * k for x in col))
    b.finish('fleaf_vc', smooth=False)

leafpile('leafpileA', 61, 0.75, 0.32, 100)
leafpile('leafpileB', 67, 1.2, 0.2, 115)

# ================================================================ metasequoias (메타세쿼이아): tall narrow cones in copper and rust
# The avenue tree: a straight trunk with fluted buttresses at the foot, whorls of thin level limbs climbing it,
# and a narrow cone of feathery sprays (cards wearing a fine-needled texture, seqleaf_vc) — brick-red low and
# inside, coppery orange where the sun catches the outside, a little paler toward the spire.
MAT['seqleaf_vc'] = vc_mat('seqleaf_vc')
SEQ = [(0.66, 0.25, 0.10), (0.78, 0.36, 0.13), (0.58, 0.21, 0.09), (0.86, 0.47, 0.18), (0.72, 0.31, 0.15)]

def seq_bark(top):
    # reddish-brown, darker at the foot (the game's bark texture is multiplied by this)
    return lambda p, t: (lambda k: (k, k * 0.76, k * 0.64))(0.5 + 0.55 * min(1.0, p.z / max(1.0, top * 0.45)))

def cone_crown(b, z0, z1, R, count, size, palette):
    H = z1 - z0
    patches = [(V(random.uniform(-1, 1), random.uniform(-1, 1), random.uniform(0, 1)), random.randrange(len(palette))) for _ in range(9)]
    for _ in range(count):
        tt = random.random() ** 0.85
        z = z0 + H * tt
        Rz = R * (1 - tt) ** 0.92 + 0.12
        a = random.random() * 6.283
        r = Rz * (0.35 + 0.65 * random.random() ** 0.45)   # most near the outside of the cone
        z += 0.28 * math.sin(z * 2.6 + a * 0.5)            # loosely tiered, like the sprays on the real tree
        p = V(math.cos(a) * r, math.sin(a) * r, z)
        out = V(math.cos(a), math.sin(a), R / H * 1.2).normalized()
        facing = (out * 0.7 + rand_unit() * 0.3).normalized()
        sz = size * (0.5 + 0.5 * (1 - tt)) * (0.85 + random.random() * 0.3)
        up = (V(0, 0, 1) + out * 0.25).normalized(); up = up - facing * up.dot(facing)
        up = up.normalized() if up.length > 1e-3 else V(0, 0, 1)
        side = up.cross(facing).normalized(); base = p - up * (sz * 0.4)
        cs = [base - side * sz / 2, base + side * sz / 2, base + side * sz / 2 + up * sz, base - side * sz / 2 + up * sz]
        rel = V(p.x / R, p.y / R, tt)
        col = palette[min(patches, key=lambda q: (q[0] - rel).length)[1]]
        col = mixc(col, (0.92, 0.58, 0.24), sstep(0.55, 1.0, tt) * 0.35)   # paler, more golden up at the spire
        jit = 0.9 + random.random() * 0.2
        cols, ns = [], []
        for c in cs:
            q = min(1.0, math.hypot(c.x, c.y) / max(0.2, Rz))
            k = (0.48 + 0.62 * q) * jit * (0.86 + 0.2 * tt)
            cols.append((min(1, col[0] * k), min(1, col[1] * k), min(1, col[2] * k)))
            ns.append(V(c.x / R, c.y / R, 0.35 + 0.4 * tt))
        b.face(cs, [(0, 0), (1, 0), (1, 1), (0, 1)], cols, ns)

def sequoia(name, sd, h=16.0, r0=0.44, base=2.4, R=2.25, cards=430):
    random.seed(sd)
    t = Build(name + '_trunk')
    ph = random.random() * 6.283
    path = [V(math.sin(i * 0.9 + ph) * 0.025, math.cos(i * 0.7) * 0.02, i / 14 * h) for i in range(15)]
    path[0].z = -0.25
    def rmod(tt, a):
        foot = max(0.0, 1 - tt * 5) ** 2.2
        flute = max(0.0, math.cos(6 * a + ph)) ** 1.4
        return 1 + foot * (0.2 + 1.25 * flute) + 0.035 * math.sin(a * 11 + tt * 40)
    tube(t, path, lambda tt: r0 * (1 - tt) ** 0.85 + 0.025, seg=14, colour=seq_bark(h), rmod=rmod)
    for i in range(16):  # whorls of limbs, level low down and lifting toward the top
        tt = i / 15; z = base + 0.3 + (h - 2.4 - base) * tt
        Rz = R * (1 - tt) ** 0.92
        if Rz < 0.7: continue
        for k in range(4):
            a = i * 2.39 + k * 1.571 + random.uniform(-0.3, 0.3)
            to = V(math.cos(a) * Rz * 0.82, math.sin(a) * Rz * 0.82, z + Rz * (0.05 + 0.3 * tt))
            limb(t, V(0, 0, z), to, 0.03 + Rz * 0.012, h, droop=0.12 * (1 - tt))
    t.finish('bark_vc')
    l = Build(name + '_crown')
    cone_crown(l, base, h + 0.6, R, cards, 2.05, SEQ)
    litter(l, 70, 2.8, SEQ)  # fallen needles, rust on the ground
    l.finish('seqleaf_vc')

sequoia('seqA', 51)
sequoia('seqB', 67, h=13.8, r0=0.38, base=2.1, R=1.95, cards=360)

# ================================================================ park furniture for the metasequoia park: a bench and a lamp post
# Facing +y (the game turns them to face the path). The bench: warm wooden slats on dark cast-iron ends with an
# arm each side. The lamp: a slim dark-green iron post, a little ring at its waist, a four-sided lantern on top
# with warm glass (lampglow_vc: drawn unlit, it glows at dusk).
MAT['furn_vc'] = vc_mat('furn_vc', double=False)
MAT['lampglow_vc'] = vc_mat('lampglow_vc', double=False)
WOOD_A, WOOD_B, IRON, IRON_L = lin('B07A4A'), lin('94633A'), lin('2C3330'), lin('46504A')
GLASS = lin('FFD98A')

def bench():
    b = Build('bench')
    L, seat_h, depth = 1.7, 0.45, 0.42
    for k in range(4):  # seat slats
        y = -depth / 2 + 0.06 + k * (depth - 0.08) / 3
        box(b, V(0, y, seat_h), L, 0.085, 0.035, WOOD_A if k % 2 else WOOD_B)
    for k in range(3):  # back slats, leaning back a little
        z = seat_h + 0.14 + k * 0.12; y = depth / 2 + 0.03 + k * 0.025
        box(b, V(0, y, z), L, 0.03, 0.08, WOOD_B if k % 2 else WOOD_A)
    for sx in (-1, 1):  # the iron ends: legs, a rail under the seat, the arm
        x = sx * (L / 2 - 0.12)
        box(b, V(x, -depth / 2 + 0.03, seat_h / 2), 0.05, 0.05, seat_h, IRON)
        box(b, V(x, depth / 2 - 0.02, (seat_h + 0.5) / 2), 0.05, 0.05, seat_h + 0.5, IRON)
        box(b, V(x, 0, seat_h - 0.04), 0.05, depth, 0.04, IRON)
        box(b, V(x, -0.02, seat_h + 0.22), 0.05, depth * 0.9, 0.04, IRON_L)
        box(b, V(x, -depth / 2 + 0.03, seat_h + 0.11), 0.04, 0.04, 0.22, IRON)
    b.finish('furn_vc', smooth=False)

def lamppost():
    b = Build('lamppost_post')
    cylinder(b, V(0, 0, 0.12), V(0, 0, 1), 0.11, 0.24, IRON, seg=10)       # foot
    cylinder(b, V(0, 0, 1.55), V(0, 0, 1), 0.045, 2.9, IRON, seg=10)      # post
    cylinder(b, V(0, 0, 1.1), V(0, 0, 1), 0.07, 0.08, IRON_L, seg=10)     # waist ring
    cylinder(b, V(0, 0, 3.02), V(0, 0, 1), 0.09, 0.06, IRON, seg=10)      # lantern seat
    for sx in (-1, 1):
        for sy in (-1, 1):
            box(b, V(sx * 0.13, sy * 0.13, 3.25), 0.025, 0.025, 0.4, IRON)  # lantern corners
    # its roof: a flat four-sided pyramid with a knob
    c = V(0, 0, 3.47); t = V(0, 0, 3.66); w = 0.2
    corners = [V(-w, -w, 3.45), V(w, -w, 3.45), V(w, w, 3.45), V(-w, w, 3.45)]
    for i in range(4):
        b.face([corners[i], corners[(i + 1) % 4], t], None, [IRON_L] * 3)
    b.face(corners[::-1], None, [IRON] * 4)
    cylinder(b, V(0, 0, 3.69), V(0, 0, 1), 0.025, 0.06, IRON, seg=8)
    b.finish('furn_vc', smooth=False)
    g = Build('lamppost_glow')
    box(g, V(0, 0, 3.25), 0.22, 0.22, 0.36, GLASS)
    g.finish('lampglow_vc', smooth=False)

bench()
lamppost()

# ---------------------------------------------------------------- export
for o in scene.objects: print(o.name, len(o.data.polygons), 'faces')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_vertex_color='MATERIAL', export_materials='EXPORT')
print('wrote', OUT)
