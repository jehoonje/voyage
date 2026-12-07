# Builds the winter set in Blender (run with bpy: python3 tools/winter.blend.py public/assets/models/winter.glb).
#
#   · snowman: three lumpy snowballs, coal eyes and smile, a carrot nose, coal buttons, twig arms, a striped knit
#     scarf with hanging ends and a knit hat with a pompom (snowman_vc: vertex colours, a little light of its own);
#   · the Christmas tree's dressing: the tree itself is the game's own snowy fir (vegetation.js snowpine, scaled
#     down), so this file holds only what hangs on it, fitted to that fir's cone (treeModels.js firCrown: whorls
#     from 0.5 to 8.7 m, bough length 2.4·(1-t)+0.3): baubles (orn_vc), a string of lights and a star (glow_vc,
#     unlit, they twinkle in the game), and a few wrapped presents to set beneath it (gifts);
#   · snowy rocks: lumpy boulders, grey below, snow lying on whatever faces up (snowrock_vc), and a small cluster;
#   · snowy meadow: tufts of dry grass poking out of a little mound of snow (wgrass_vc + snow_vc).
# Objects are named <asset>[_<part>]; seasons.js groups them by name. Blender is z-up; the exporter makes it y-up.
import sys, math, random
import bpy, bmesh
from mathutils import Vector, Matrix, noise

OUT = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
V = lambda x=0.0, y=0.0, z=0.0: Vector((x, y, z))
def lin(hx): return tuple(((int(hx[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
def mixc(a, b, t): return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def vc_mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return m
MAT = {n: vc_mat(n) for n in ('snowman_vc', 'orn_vc', 'glow_vc', 'gift_vc', 'snowrock_vc', 'snow_vc', 'wgrass_vc')}

class Build:
    def __init__(self, name):
        self.name = name; self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.normals = []; self.custom = False
    def face(self, pts, cols, normals=None):
        f = self.bm.faces.new([self.bm.verts.new(p) for p in pts])
        for i, lp in enumerate(f.loops):
            c = cols[i] if isinstance(cols, list) else cols
            lp[self.col] = (c[0], c[1], c[2], 1)
            self.normals.append(normals[i] if normals else None)
        if normals: self.custom = True
    def finish(self, mat, smooth=True):
        me = bpy.data.meshes.new(self.name)
        if smooth and not self.custom:  # weld shared corners: smooth shading, and a smaller file
            bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)  # all facing out
        self.bm.to_mesh(me); self.bm.free()
        for p in me.polygons: p.use_smooth = smooth
        if self.custom:
            ns = []
            for p in me.polygons:
                for li in p.loop_indices:
                    n = self.normals[li]; ns.append(n.normalized() if n is not None else p.normal.copy())
            me.normals_split_custom_set(ns)
        me.materials.append(MAT[mat])
        o = bpy.data.objects.new(self.name, me); scene.collection.objects.link(o)
        return o

def blob(b, c, r, col, nu=18, nv=12, lump=0.0, sd=0.0, colour=None):
    """a sphere (ellipsoid r), its surface pushed in and out a little by noise (lump), coloured by colour(p, n)"""
    rings = []
    for i in range(nv + 1):
        th = i / nv * math.pi; ring = []
        for j in range(nu):
            ph = j / nu * 6.283
            d = V(math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))
            k = 1 + lump * noise.noise(d * 2.2 + V(sd, sd * 0.7, 0))
            ring.append((c + V(d.x * r.x, d.y * r.y, d.z * r.z) * k, d))
        rings.append(ring)
    for i in range(nv):
        for j in range(nu):
            k = (j + 1) % nu
            q = [rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]]
            if i == 0: q = [q[0], q[1], q[2]]
            elif i == nv - 1: q = [q[0], q[1], q[3]]
            b.face([p for p, _ in q], [colour(p, n) if colour else col for p, n in q])

def tube(b, path, radius, col, seg=8):
    for i in range(len(path) - 1):
        a, c = path[i], path[i + 1]; t = (c - a).normalized()
        ref = V(0, 0, 1) if abs(t.z) < 0.9 else V(1, 0, 0)
        e1 = t.cross(ref).normalized(); e2 = t.cross(e1)
        ra, rc = radius(i / (len(path) - 1)), radius((i + 1) / (len(path) - 1))
        for j in range(seg):
            a0, a1 = j / seg * 6.283, (j + 1) / seg * 6.283
            d0, d1 = e1 * math.cos(a0) + e2 * math.sin(a0), e1 * math.cos(a1) + e2 * math.sin(a1)
            b.face([a + d0 * ra, a + d1 * ra, c + d1 * rc, c + d0 * rc], col if not callable(col) else col(i, j))

def cone(b, base, tip, r, col, seg=10):
    t = (tip - base).normalized(); ref = V(0, 0, 1) if abs(t.z) < 0.9 else V(1, 0, 0)
    e1 = t.cross(ref).normalized(); e2 = t.cross(e1)
    for j in range(seg):
        a0, a1 = j / seg * 6.283, (j + 1) / seg * 6.283
        p0 = base + (e1 * math.cos(a0) + e2 * math.sin(a0)) * r; p1 = base + (e1 * math.cos(a1) + e2 * math.sin(a1)) * r
        b.face([p0, p1, tip], [col(p0) if callable(col) else col, col(p1) if callable(col) else col, col(tip) if callable(col) else col])

def box(b, c, sx, sy, sz, col, rot=0.0):
    R = Matrix.Rotation(rot, 3, 'Z')
    P = [c + R @ V(x * sx / 2, y * sy / 2, z * sz / 2) for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]
    for f in [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]:
        b.face([P[i] for i in f], col)

SNOW, SNOW_SH = lin('F4F8FF'), lin('C9D6EA')
COAL, CARROT, CARROT_D = lin('22201F'), lin('F07A1E'), lin('C9561A')
TWIG, TWIG_D = lin('6A4A32'), lin('4A3424')
RED, RED_D, CREAM, GREEN = lin('D33A32'), lin('9E2420'), lin('F3E9D6'), lin('2F7A4C')

# ================================================================ the snowman
def snowman():
    random.seed(5)
    b = Build('snowman')
    shade = lambda p, n: mixc(SNOW, SNOW_SH, sstep(0.2, -0.9, n.z) * 0.8)  # bluish underneath
    blob(b, V(0, 0, 0.36), V(0.46, 0.46, 0.4), SNOW, lump=0.05, sd=1, colour=shade)
    blob(b, V(0, 0, 0.98), V(0.34, 0.34, 0.31), SNOW, lump=0.05, sd=4, colour=shade)
    blob(b, V(0, 0, 1.47), V(0.25, 0.25, 0.24), SNOW, lump=0.04, sd=7, colour=shade)
    # face, looking along -y: coal eyes, a carrot nose, a coal smile
    for s in (-1, 1):
        blob(b, V(s * 0.085, -0.215, 1.53), V(0.03, 0.022, 0.034), COAL, nu=8, nv=6)
    cone(b, V(0, -0.22, 1.47), V(0.02, -0.47, 1.44), 0.04, lambda p: CARROT if p.y > -0.3 else CARROT_D, seg=10)
    for i in range(5):
        a = (i - 2) / 2 * 0.75
        blob(b, V(math.sin(a) * 0.12, -0.21 + abs(math.sin(a)) * 0.04, 1.39 - math.cos(a) * 0.035 + 0.035), V(0.016, 0.014, 0.016), COAL, nu=6, nv=4)
    for z, y in ((1.08, -0.325), (0.95, -0.338), (0.82, -0.325)):  # coal buttons
        blob(b, V(0, y, z), V(0.03, 0.02, 0.03), COAL, nu=8, nv=6)
    # twig arms with little forks and twiglets
    for s in (-1, 1):
        root = V(s * 0.28, 0, 1.06); mid = V(s * 0.55, 0.02, 1.2); tip = V(s * 0.78, 0.04, 1.4)
        tube(b, [root, mid, tip], lambda t: 0.024 * (1 - 0.5 * t), TWIG, seg=6)
        tube(b, [mid, mid + V(s * 0.12, -0.03, -0.04)], lambda t: 0.012, TWIG_D, seg=5)
        for k in (-1, 1):
            tube(b, [tip, tip + V(s * 0.1, k * 0.04, 0.08 if k > 0 else -0.02)], lambda t: 0.01, TWIG_D, seg=5)
    # a striped knit scarf round the neck, ends hanging down the front
    for i in range(24):
        a0, a1 = i / 24 * 6.283, (i + 1) / 24 * 6.283
        for (z0, z1, r0, r1) in ((1.2, 1.31, 0.27, 0.235),):
            c = RED if (i // 3) % 2 == 0 else CREAM
            p = [V(math.cos(a) * r, math.sin(a) * r, z) for a, r, z in ((a0, r0, z0), (a1, r0, z0), (a1, r1, z1), (a0, r1, z1))]
            b.face(p, c)
            pin = [V(math.cos(a) * r * 0.86, math.sin(a) * r * 0.86, z) for a, r, z in ((a0, r0, z0), (a1, r0, z0), (a1, r1, z1), (a0, r1, z1))]
            b.face([p[1], p[0], pin[0], pin[1]], RED_D); b.face([p[3], p[2], pin[2], pin[3]], RED_D)
    for k, (x, sw) in enumerate(((0.12, 0.08), (0.2, -0.05))):
        z0 = 1.24
        for j in range(6):
            zt, zb = z0 - j * 0.07, z0 - (j + 1) * 0.07
            y = -0.26 - 0.06 * (j / 6) - (0.03 if k else 0)
            c = RED if j % 2 == 0 else CREAM
            pts = [V(x - 0.05 + sw * j * 0.06, y, zt), V(x + 0.05 + sw * j * 0.06, y, zt), V(x + 0.05 + sw * (j + 1) * 0.06, y - 0.01, zb), V(x - 0.05 + sw * (j + 1) * 0.06, y - 0.01, zb)]
            b.face(pts, c); b.face(pts[::-1], c)
        for f in range(4):  # fringe
            fx = x - 0.04 + f * 0.027 + sw * 0.36
            b.face([V(fx, -0.33, z0 - 0.42), V(fx + 0.012, -0.33, z0 - 0.42), V(fx + 0.006, -0.335, z0 - 0.48)], RED_D)
    # a knit hat: a rib band, a tapering crown, a pompom
    for i in range(20):
        a0, a1 = i / 20 * 6.283, (i + 1) / 20 * 6.283
        ring = lambda a, r, z: V(math.cos(a) * r, math.sin(a) * r, z)
        b.face([ring(a0, 0.25, 1.6), ring(a1, 0.25, 1.6), ring(a1, 0.255, 1.68), ring(a0, 0.255, 1.68)], CREAM if i % 2 else lin('E7DCC6'))
        prof = [(0.25, 1.68), (0.235, 1.76), (0.2, 1.83), (0.13, 1.89), (0.0, 1.91)]
        for k in range(len(prof) - 1):
            (r0, z0), (r1, z1) = prof[k], prof[k + 1]
            q = [ring(a0, r0, z0), ring(a1, r0, z0), ring(a1, r1, z1), ring(a0, r1, z1)]
            if r1 == 0: q = q[:3]
            b.face(q, RED if (i % 4) < 2 else RED_D)
    blob(b, V(0, 0, 1.96), V(0.075, 0.075, 0.07), CREAM, nu=10, nv=8, lump=0.15, sd=9)
    b.finish('snowman_vc', smooth=True)

snowman()

# ================================================================ the Christmas tree's dressing (fitted to the game's fir)
def fir_r(y):
    t = max(0.0, min(1.0, (y - 0.5) / 8.2))
    return 2.4 * (1 - t) ** 1.05 + 0.3

def xmas():
    random.seed(17)
    orn = Build('xmas_baubles'); glow = Build('xmas_lights')
    BAUBLE = [lin('D7262B'), lin('E5B43A'), lin('2E6FD0'), lin('C93A8E'), lin('F2F2F2'), lin('D7262B')]
    # baubles hanging under the boughs, all the way round, fewer at the top
    for i in range(46):
        y = 0.9 + (i / 46) ** 0.85 * 7.4; a = i * 2.39996 + random.random() * 0.4
        r = fir_r(y) * (0.72 + random.random() * 0.12)
        c = V(math.cos(a) * r, math.sin(a) * r, y - 0.28)
        col = BAUBLE[i % len(BAUBLE)]; size = 0.17 + random.random() * 0.06
        blob(orn, c, V(size, size, size), col, nu=8, nv=6,
             colour=lambda p, n, col=col: mixc(col, (1, 1, 1), 0.55) if n.z > 0.6 and n.x < -0.1 else tuple(x * (0.7 + 0.3 * max(0, n.z + 0.3)) for x in col))
        orn.face([c + V(-0.03, 0, size * 0.9), c + V(0.03, 0, size * 0.9), c + V(0, 0, size * 1.4)], lin('C9A64A'))  # cap
    # a string of lights spiralling up the cone
    turns, n = 5.5, 150
    for i in range(n):
        t = i / n; y = 0.8 + t * 7.6; a = t * turns * 6.283
        r = fir_r(y) * 0.9
        c = V(math.cos(a) * r, math.sin(a) * r, y - 0.12)
        col = (lin('FFD86B'), lin('FF6A4A'), lin('7FD3FF'), lin('FFFFFF'), lin('9CFF8A'))[i % 5]
        blob(glow, c, V(0.075, 0.075, 0.075), col, nu=4, nv=2)
    # the star on top
    tipz = 9.35
    pts = []
    for k in range(10):
        a = k / 10 * 6.283 + math.pi / 2; rr = 0.6 if k % 2 == 0 else 0.25
        pts.append(V(math.cos(a) * rr, 0, math.sin(a) * rr + tipz))
    for side in (-0.12, 0.12):
        ctr = V(0, side, tipz)
        for k in range(10):
            glow.face([ctr, pts[k], pts[(k + 1) % 10]] if side < 0 else [ctr, pts[(k + 1) % 10], pts[k]], [lin('FFF3B0'), lin('FFC93A'), lin('FFC93A')])
    orn.finish('orn_vc'); glow.finish('glow_vc')

    # presents to set at the tree's foot (placed in the game at their own scale)
    g = Build('gifts')
    WR = [(lin('D7262B'), lin('F5E6A8')), (lin('2B7A4B'), lin('D7262B')), (lin('2E5FB0'), lin('F2F2F2')), (lin('F2E6CF'), lin('C42E2E')), (lin('7A3FA0'), lin('F2C94C'))]
    spots = [(0.0, -0.9, 0.42, 0.42, 0.34, 0.3), (0.55, -0.6, 0.32, 0.36, 0.26, -0.4), (-0.6, -0.55, 0.5, 0.3, 0.22, 0.6), (0.2, -1.35, 0.28, 0.28, 0.42, 0.1), (-0.25, -1.25, 0.3, 0.3, 0.18, -0.2)]
    for k, (x, y, sx, sy, sz, rot) in enumerate(spots):
        paper, ribbon = WR[k % len(WR)]
        c = V(x, y, sz / 2)
        box(g, c, sx, sy, sz, paper, rot)
        box(g, c + V(0, 0, 0.002), sx * 1.02, 0.05, sz * 1.02, ribbon, rot)
        box(g, c + V(0, 0, 0.004), 0.05, sy * 1.02, sz * 1.02, ribbon, rot)
        R = Matrix.Rotation(rot, 3, 'Z')
        for s in (-1, 1):  # a bow on top: two loops
            bc = c + V(0, 0, sz / 2 + 0.04)
            blob(g, bc + R @ V(s * 0.06, 0, 0), V(0.07, 0.03, 0.045), ribbon, nu=8, nv=5)
    g.finish('gift_vc', smooth=False)

xmas()

# ================================================================ snowy rocks: lumpy boulders with snow on top
ROCK, ROCK_D = lin('A9ACB3'), lin('7D8088')
def snowrock(name, sd, r, lump, n_extra=0):
    random.seed(sd)
    b = Build(name)
    def colour(p, n, sd=sd):
        cover = n.z + 0.25 * noise.noise(p * 1.6 + V(sd, 0, 0)) - 0.15
        rock = mixc(ROCK_D, ROCK, 0.55 + 0.45 * noise.noise(p * 2.5 + V(0, sd, 0)))
        return mixc(rock, mixc(SNOW, SNOW_SH, 0.3 * (1 - max(0, n.z))), sstep(0.0, 0.45, cover))
    def stone(c, rr, lp, s2):
        # a rounded boulder: low-frequency lumps (not spikes), a flatter bottom
        rings = []
        nu, nv = 26, 16
        for i in range(nv + 1):
            th = i / nv * math.pi; ring = []
            for j in range(nu):
                ph = j / nu * 6.283
                d = V(math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th))
                k = 1 + lp * noise.noise(d * 1.1 + V(s2, s2 * 0.7, 0)) + lp * 0.45 * noise.noise(d * 3.2 + V(0, s2, 1)) + lp * 0.15 * noise.noise(d * 7 + V(s2, 0, 2))
                p = V(d.x * rr.x, d.y * rr.y, d.z * rr.z) * k
                if p.z < -rr.z * 0.35: p.z = -rr.z * 0.35 + (p.z + rr.z * 0.35) * 0.3
                ring.append((c + p, d))
            rings.append(ring)
        for i in range(nv):
            for j in range(nu):
                k = (j + 1) % nu
                q = [rings[i][j], rings[i + 1][j], rings[i + 1][k], rings[i][k]]
                if i == 0: q = [q[0], q[1], q[2]]
                elif i == nv - 1: q = [q[0], q[1], q[3]]
                b.face([p for p, _ in q], [colour(p, d) for p, d in q])
    stone(V(0, 0, r.z * 0.4), r, lump, sd)
    for k in range(n_extra):  # small stones round its foot
        a = random.random() * 6.283; d = max(r.x, r.y) * (1.05 + random.random() * 0.35); s = 0.14 + random.random() * 0.15
        stone(V(math.cos(a) * d, math.sin(a) * d, s * 0.3), V(s, s * 0.9, s * 0.7), 0.2, sd + k * 3)
    o = b.finish('snowrock_vc', smooth=True)
    # snow colour by the real (outward) normal, now that faces are welded and turned out
    me = o.data; me.calc_normals_split() if hasattr(me, 'calc_normals_split') else None
    col = me.color_attributes['Col'] if 'Col' in me.color_attributes else None
    if col is not None:
        for poly in me.polygons:
            for li in poly.loop_indices:
                vi = me.loops[li].vertex_index; v = me.vertices[vi]
                c = colour(v.co, v.normal)
                col.data[li].color = (c[0], c[1], c[2], 1)

snowrock('snowrockA', 3, V(1.1, 0.85, 0.75), 0.24, 3)
snowrock('snowrockB', 9, V(0.6, 0.55, 0.5), 0.26, 2)
snowrock('snowrockC', 13, V(1.6, 1.2, 1.1), 0.22, 4)

# ================================================================ snowy meadow: dry grass poking out of a snow mound
WG = [lin('B39A6E'), lin('8E7B58'), lin('C7B38A'), lin('7E7560')]
def snowtuft(name, sd, blades, h):
    random.seed(sd)
    g = Build(name)
    for _ in range(blades):
        a = random.random() * 6.283; r = random.random() ** 0.6 * 0.12
        root = V(math.cos(a) * r, math.sin(a) * r, 0.0)
        out = V(math.cos(a), math.sin(a), 0); side = V(-out.y, out.x, 0)
        hh = h * (0.5 + random.random() * 0.6); lean = 0.2 + random.random() * 0.45
        tip = WG[random.randrange(len(WG))]; base = tuple(x * 0.6 for x in tip)
        pts = [root + out * (lean * hh * t * t) + V(0, 0, hh * t) for t in (0, 0.35, 0.7, 1.0)]
        w = 0.016
        for i in range(3):
            w0, w1 = w * (1 - i / 3), w * (1 - (i + 1) / 3)
            q = [pts[i] - side * w0, pts[i] + side * w0, pts[i + 1] + side * w1, pts[i + 1] - side * w1]
            if i == 2: q = q[:3]
            n = (out * 0.35 + V(0, 0, 1)).normalized()
            g.face(q, [mixc(base, tip, i / 3)] * 2 + [mixc(base, tip, (i + 1) / 3)] * (len(q) - 2), [n] * len(q))
    g.finish('wgrass_vc')
    m = Build(name + '_snow')
    blob(m, V(0, 0, -0.02), V(0.26, 0.24, 0.11), SNOW, nu=12, nv=6, lump=0.25, sd=sd,
         colour=lambda p, n: mixc(SNOW, SNOW_SH, sstep(0.6, 0.0, n.z) * 0.6))
    m.finish('snow_vc')

snowtuft('wtuftA', 21, 16, 0.42)
snowtuft('wtuftB', 25, 11, 0.6)

for o in scene.objects: print(o.name, len(o.data.polygons), 'faces')
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_vertex_color='MATERIAL', export_materials='EXPORT')
print('wrote', OUT)
