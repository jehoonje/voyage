# The house you build (src/homes.js), modelled in Blender: run with bpy (Blender as a module, python3.11):
#
#     python3.11 tools/house.blend.py [--preview DIR]
#
# writes public/assets/models/house.glb: a log cabin as such places are really put up, in three tiers, each raised
# in steps (homes.js shows the parts of each step in turn as you build):
#
#   tier 1  log cabin       S1 a dry-laid fieldstone plinth and a stone step
#                           S2 the first courses of peeled logs, saddle-notched, their ends standing out past the corners,
#                              light chinking in the seams (each course its own node, so the walls rise log by log)
#                           S3 the upper courses, the door and window frames, the gables in board and batten
#                           S4 the roof: rafters with their tails out under the eaves, the deck, cedar shakes in courses,
#                              a ridge cap, fascia and barge boards
#                           S5 a plank door with strap hinges, a shuttered window, a chopping block and a woodpile
#   tier 2  with a porch    S1 the porch deck on its joists, and steps   S2 posts, a beam, a railing   S3 the porch roof
#                           S4 a fieldstone chimney up the right gable    S5 glazed windows (the shutters swung open),
#                              a second window on the side, a lantern by the door
#   tier 3  homestead       S1-S3 a log wing on the left gable under a lean-to roof   S4 a woodshed with stacked firewood
#                           S5 a split-rail fence, a porch bench, flower boxes, a weathervane on the ridge
#
# Nodes are named T<tier>S<step>_<part>[_<n>]; a name ending in _x1 is tier 1 only (a shutter or a log a later window is
# cut through). Materials ending _vc carry baked ambient occlusion and per-piece tone in vertex colours (glb.js keeps
# them); glass_glow lights at night (homes.js). All of it is the game's y-up metres once exported; the door faces +z.
import sys, os, math, random
import numpy as np
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'house.glb')
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
rng = random.Random(23)
np.random.seed(23)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
V = lambda x=0.0, y=0.0, z=0.0: Vector((x, y, z))

# ================================================================ textures (numpy, tileable)
def vnoise(h, w, cy, cx, seed):
    """tileable value noise: a cy×cx lattice, smoothly interpolated up to h×w"""
    r = np.random.RandomState(seed).rand(cy, cx)
    ys = np.arange(h) * cy / h; xs = np.arange(w) * cx / w
    y0 = np.floor(ys).astype(int); x0 = np.floor(xs).astype(int)
    fy = ys - y0; fx = xs - x0
    fy = fy * fy * (3 - 2 * fy); fx = fx * fx * (3 - 2 * fx)
    y1 = (y0 + 1) % cy; x1 = (x0 + 1) % cx
    a = r[y0][:, x0]; b = r[y0][:, x1]; c = r[y1][:, x0]; d = r[y1][:, x1]
    top = a + (b - a) * fx[None, :]; bot = c + (d - c) * fx[None, :]
    return top + (bot - top) * fy[:, None]

def fbm(h, w, cy, cx, oct, seed, gain=0.5):
    out = np.zeros((h, w)); amp = 1.0; tot = 0.0
    for o in range(oct):
        out += vnoise(h, w, cy * 2 ** o, cx * 2 ** o, seed + o * 17) * amp; tot += amp; amp *= gain
    return out / tot

def srgb(hexc): return np.array([int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4)])

def to_image(name, rgb):
    """rgb: h×w×3 in 0..1 (sRGB) → a packed Blender image"""
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    px = np.ones((h, w, 4), dtype=np.float32); px[:, :, :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px[::-1].ravel())  # Blender rows run bottom-up
    img.pack()
    return img

def tex_log():
    """a peeled log, along v: honey wood weathering to silver, long grain, drying checks, the odd knot"""
    H, W = 1024, 256
    grain = fbm(H, W, 6, 48, 4, 3) - 0.5                       # long streaks down the log
    weather = fbm(H, W, 3, 4, 3, 5)
    fine = fbm(H, W, 64, 128, 2, 9) - 0.5
    base = srgb('a07c55') * (1 - weather[..., None] * 0.35) + srgb('8b8273') * weather[..., None] * 0.55
    col = base * (1 + grain[..., None] * 0.55 + fine[..., None] * 0.12)
    # drawknife facets: faint bands across the log
    col *= (1 + 0.05 * np.sin(np.linspace(0, 40 * np.pi, H))[:, None, None] * (fbm(H, W, 8, 4, 1, 11)[..., None] - 0.3))
    # drying checks: thin dark cracks wandering down the log
    yy, xx = np.mgrid[0:H, 0:W]
    for k in range(5):
        x0 = rng.uniform(0, W); amp = rng.uniform(3, 9); ph = rng.uniform(0, 6.3)
        y0, y1 = sorted([rng.uniform(0, H), rng.uniform(0, H)])
        cx = x0 + amp * np.sin(yy / H * 6.28 * 2 + ph) + 2 * (fbm(H, W, 16, 4, 1, 40 + k) - 0.5) * 6
        d = np.abs(((xx - cx + W / 2) % W) - W / 2)
        m = (d < 1.3) & (yy > y0) & (yy < y1)
        col[m] *= 0.45
    # knots: dark rings, a few down the log
    for k in range(4):
        ky, kx = rng.uniform(0, H), rng.uniform(0, W); r = rng.uniform(5, 11)
        dy = yy - ky; dx = ((xx - kx + W / 2) % W) - W / 2
        d = np.sqrt((dx / 1.0) ** 2 + (dy / 1.7) ** 2)
        col[d < r] *= 0.55
        ring = (d > r) & (d < r * 2.3)
        col[ring] *= (1 - 0.18 * np.cos((d[ring] - r) * 1.2) ** 2)[:, None]
    return to_image('log', col)

def tex_end():
    """the sawn end of a log: rings, a weathered rim, radial checks"""
    N = 256
    yy, xx = np.mgrid[0:N, 0:N] / (N - 1) * 2 - 1
    r = np.sqrt(xx ** 2 + yy ** 2); a = np.arctan2(yy, xx)
    wob = fbm(N, N, 6, 6, 2, 21) - 0.5
    rings = 0.5 + 0.5 * np.sin((r + wob * 0.08) * 70)
    col = srgb('b98f60') * (0.86 + 0.14 * rings[..., None])
    col *= (1 - 0.25 * np.clip((r - 0.78) / 0.2, 0, 1))[..., None]               # the weathered rim
    col[r > 0.93] = srgb('5e4632')                                               # a lip of bark-dark wood
    for k in range(4):
        aa = rng.uniform(-3.1, 3.1); da = np.abs(np.angle(np.exp(1j * (a - aa))))
        m = (da < 0.02 + 0.03 * r) & (r > 0.15) & (r < rng.uniform(0.6, 0.95))
        col[m] *= 0.4
    col[r < 0.04] *= 0.6
    col *= (0.9 + 0.2 * fbm(N, N, 8, 8, 3, 23))[..., None]
    return to_image('logend', col)

def tex_plank():
    """boards side by side (u across, v along): grain, a gap at each seam, each board its own tone"""
    H, W = 512, 512
    grain = fbm(H, W, 4, 64, 4, 31) - 0.5
    col = np.ones((H, W, 3)) * srgb('8f7356')
    edges = np.cumsum([0] + [rng.uniform(0.16, 0.26) for _ in range(8)])
    edges = edges / edges[-1] * W
    xx = np.arange(W)
    for i in range(len(edges) - 1):
        m = (xx >= edges[i]) & (xx < edges[i + 1])
        tone = rng.uniform(0.82, 1.12)
        tint = srgb('8a7f72') * rng.uniform(0, 0.45)
        col[:, m] = col[:, m] * tone * (1 - rng.uniform(0, 0.45)) + tint
        g = (xx >= edges[i]) & (xx < edges[i] + 2.5)
        col[:, g] *= 0.35
    col *= (1 + grain[..., None] * 0.5)
    col *= (0.92 + 0.16 * fbm(H, W, 3, 3, 2, 33))[..., None]
    return to_image('plank', col)

def tex_shake():
    """a split cedar shake: coarse grain along its length, silvered"""
    H, W = 256, 128
    grain = fbm(H, W, 3, 40, 3, 41) - 0.5
    split_ = fbm(H, W, 2, 12, 2, 45) - 0.5                       # the ridges a riven shake splits along
    col = srgb('8a8073') * (1 + grain[..., None] * 0.6 + split_[..., None] * 0.35)
    col *= (0.88 + 0.24 * fbm(H, W, 3, 2, 2, 43))[..., None]
    v = np.linspace(0, 1, H)[:, None, None]                     # v runs up the shake: its butt (v=0) weathered darker
    col *= 0.82 + 0.18 * np.clip(v / 0.25, 0, 1)
    return to_image('shake', col)

def tex_stone():
    """dry-laid fieldstone: Worley cells, each stone its own grey-brown, shaded to its edges, joints dark, a little lichen"""
    N = 512; cells = 7
    rs = np.random.RandomState(51)
    pts = rs.rand(cells, cells, 2)
    pts[..., 1] = pts[..., 1] * 0.8 + 0.1
    yy, xx = np.mgrid[0:N, 0:N] / N * cells
    F1 = np.full((N, N), 9.0); F2 = np.full((N, N), 9.0); ID = np.zeros((N, N), int)
    ci, cj = np.floor(yy).astype(int), np.floor(xx).astype(int)
    for di in (-1, 0, 1):
        for dj in (-1, 0, 1):
            ii = (ci + di) % cells; jj = (cj + dj) % cells
            # stones laid in rough courses: cells stretched sideways
            py = ci + di + pts[ii, jj, 0]; px = cj + dj + pts[ii, jj, 1]
            d = np.sqrt(((xx - px) * 0.75) ** 2 + ((yy - py) * 1.25) ** 2)
            nid = ii * cells + jj
            lt = d < F1
            F2 = np.where(lt, F1, np.minimum(F2, d)); ID = np.where(lt, nid, ID); F1 = np.where(lt, d, F1)
    edge = F2 - F1
    tones = rs.uniform(0.7, 1.15, cells * cells)
    hues = [srgb('8b8a86'), srgb('948670'), srgb('7d8085'), srgb('a09a8c'), srgb('6f6a63')]
    base = np.array([hues[i % len(hues)] for i in range(cells * cells)]) * tones[:, None]
    col = base[ID]
    col *= (0.65 + 0.35 * np.clip(edge / 0.22, 0, 1))[..., None]                 # rounded off toward the joints
    col *= (0.85 + 0.3 * fbm(N, N, 32, 32, 3, 53))[..., None]                     # speckle
    lich = fbm(N, N, 12, 12, 3, 57)
    lm = lich > 0.68
    col[lm] = col[lm] * 0.5 + srgb('9fa064') * 0.5
    col[edge < 0.04] = srgb('3a3631') * (0.8 + 0.4 * fbm(N, N, 40, 40, 1, 59)[edge < 0.04])[:, None]
    return to_image('stone', col)

def tex_glass():
    H, W = 128, 128
    yy, xx = np.mgrid[0:H, 0:W] / H
    col = srgb('27363f') * (0.7 + 0.6 * (1 - yy))[..., None]                     # the sky catches the top
    streak = np.exp(-((xx - yy * 0.6 - 0.25) / 0.06) ** 2) * 0.35
    col += streak[..., None] * srgb('c9d8e0')
    return to_image('glass', col)

IMG = {'log': tex_log(), 'logend': tex_end(), 'plank': tex_plank(), 'shake': tex_shake(), 'stone': tex_stone(), 'glass': tex_glass()}

# ================================================================ materials
def mat(name, img=None, color=(1, 1, 1), vc=True, emissive=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 0.85
    bsdf.inputs['Base Color'].default_value = (*[c ** 2.2 for c in color], 1)
    src = None
    if img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.extension = 'REPEAT'
        src = tex.outputs['Color']
    if vc:
        attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
        if src is not None:
            mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
            nt.links.new(src, mix.inputs['A']); nt.links.new(attr.outputs['Color'], mix.inputs['B'])
            src = mix.outputs['Result']
        else:
            src = attr.outputs['Color']
    if src is not None: nt.links.new(src, bsdf.inputs['Base Color'])
    m.use_backface_culling = name != 'glass_glow'
    if emissive is not None:
        bsdf.inputs['Emission Color'].default_value = (*emissive, 1); bsdf.inputs['Emission Strength'].default_value = 0.0
    return m

MAT = {
    'log': mat('log_vc', IMG['log']),
    'end': mat('logend_vc', IMG['logend']),
    'chink': mat('chink_vc', color=(0.78, 0.74, 0.66)),
    'plank': mat('plank_vc', IMG['plank']),
    'shake': mat('shake_vc', IMG['shake']),
    'stone': mat('stone_vc', IMG['stone']),
    'iron': mat('iron_vc', color=(0.16, 0.15, 0.14)),
    'glass': mat('glass_glow', IMG['glass'], vc=False, emissive=(1.0, 0.72, 0.38)),
    'copper': mat('copper_vc', color=(0.72, 0.45, 0.28)),
    'leaf': mat('leaf_plant_vc', color=(0.36, 0.52, 0.26)),
    'flower': mat('flower_vc', color=(0.9, 0.35, 0.3)),
}
MAT_ORDER = list(MAT.keys())

# ================================================================ a mesh builder (faces with per-corner uv and colour)
class MB:
    def __init__(self):
        self.v = []; self.f = []; self.uv = []; self.col = []; self.mi = []; self.smooth = []
    def add(self, pts, uvs, m, col=(1, 1, 1), smooth=False, share=None):
        """one face; share: index of vertices to reuse (smooth surfaces pass the same index list)"""
        base = len(self.v)
        if share is None:
            self.v.extend([tuple(p) for p in pts]); idx = list(range(base, base + len(pts)))
        else:
            idx = share
        self.f.append(idx); self.uv.append([tuple(u) for u in uvs]); self.mi.append(MAT_ORDER.index(m))
        self.col.append([tuple(col)] * len(idx) if not isinstance(col, list) else col); self.smooth.append(smooth)
        return idx
    def verts(self, pts):
        base = len(self.v); self.v.extend([tuple(p) for p in pts]); return list(range(base, base + len(pts)))
    def empty(self): return not self.f
    def object(self, name):
        me = bpy.data.meshes.new(name)
        me.from_pydata(self.v, [], self.f)
        for m in MAT_ORDER: me.materials.append(MAT[m])
        me.polygons.foreach_set('material_index', self.mi)
        me.polygons.foreach_set('use_smooth', self.smooth)
        uvl = me.uv_layers.new(name='UVMap')
        flat_uv = [c for face in self.uv for u in face for c in u]
        uvl.data.foreach_set('uv', flat_uv)
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        flat_c = [c for face in self.col for cc in face for c in (cc[0], cc[1], cc[2], 1.0)]
        ca.data.foreach_set('color', flat_c)
        me.color_attributes.active_color = ca
        me.update()
        import bmesh
        bm = bmesh.new(); bm.from_mesh(me)
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.material_index != MAT_ORDER.index('glass')])
        bm.to_mesh(me); bm.free(); me.update()
        # drop the material slots this piece doesn't use (fewer primitives in the file)
        used = sorted(set(self.mi))
        if len(used) < len(MAT_ORDER):
            remap = {u: i for i, u in enumerate(used)}
            mats = [MAT[MAT_ORDER[u]] for u in used]
            me.materials.clear()
            for m in mats: me.materials.append(m)
            me.polygons.foreach_set('material_index', [remap[i] for i in self.mi])
        o = bpy.data.objects.new(name, me); scene.collection.objects.link(o)
        return o

def frame(d):
    """two unit vectors across a direction"""
    d = d.normalized()
    a = V(0, 0, 1) if abs(d.z) < 0.9 else V(1, 0, 0)
    u = d.cross(a).normalized(); w = d.cross(u).normalized()
    return u, w

def tone(lo=0.86, hi=1.1, warm=0.0):
    k = rng.uniform(lo, hi); return (k * (1 + warm), k, k * (1 - warm))

# ---------------------------------------------------------------- pieces
def log(mb, p0, p1, r, caps=(True, True), seg=14, tile=1.5, m='log', mend='end'):
    """a peeled log from p0 to p1 (radius r), a little out of round and tapering; sawn ends show their rings"""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0; L = d.length; u, w = frame(d); dn = d.normalized()
    rings = max(2, int(L / 0.7) + 1)
    c = tone(0.84, 1.1, rng.uniform(-0.03, 0.05))
    voff = rng.uniform(0, 4); rot = rng.uniform(0, 6.28)
    wob = [rng.uniform(-0.06, 0.06) for _ in range(5)]
    grid = []
    for i in range(rings):
        t = i / (rings - 1); rr = r * (1 + 0.05 * (0.5 - t) + 0.025 * math.sin(t * 9 + voff))
        bend = (u * math.sin(t * math.pi) * wob[0] + w * math.sin(t * math.pi) * wob[1]) * 0.12
        row = []
        for j in range(seg + 1):
            a = rot + j / seg * 6.2832
            ro = rr * (1 + 0.035 * math.sin(a * 3 + wob[2] * 40) + 0.02 * math.sin(a * 5 + wob[3] * 40))
            row.append(p0 + dn * (t * L) + bend + (u * math.cos(a) + w * math.sin(a)) * ro)
        grid.append(mb.verts(row))
    for i in range(rings - 1):
        for j in range(seg):
            a, b, cc, dd = grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]
            v0, v1 = voff + i / (rings - 1) * L / tile, voff + (i + 1) / (rings - 1) * L / tile
            mb.add(None, [(j / seg, v0), ((j + 1) / seg, v0), ((j + 1) / seg, v1), (j / seg, v1)], m, c, True, share=[a, b, cc, dd])
    for k, (on, ring) in enumerate(zip(caps, (grid[0], grid[-1]))):
        if not on: continue
        pts = [Vector(mb.v[i]) for i in ring[:-1]]
        ctr = sum(pts, V()) / len(pts)
        uvs = []
        for j in range(seg):
            a = rot + j / seg * 6.2832; uvs.append((0.5 + 0.5 * math.cos(a), 0.5 + 0.5 * math.sin(a)))
        pts = [ctr + (p - ctr) * 0.995 for p in pts]
        if k == 0: pts, uvs = pts[::-1], uvs[::-1]
        mb.add(pts, uvs, mend, tone(0.9, 1.05))

def box(mb, ctr, size, m, rot=None, col=None, tile=1.0, along=None):
    """a box (size x,y,z), turned by rot (Matrix 3x3); the texture runs along the longest side unless told"""
    rot = rot or Matrix.Identity(3); c = Vector(ctr); sx, sy, sz = (s / 2 for s in size)
    P = lambda x, y, z: c + rot @ V(x * sx, y * sy, z * sz)
    col = col or tone()
    faces = [  # (corners, the two in-face axis lengths)
        ([(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)], (size[0], size[2]), 'x'),   # -y
        ([(1, 1, -1), (-1, 1, -1), (-1, 1, 1), (1, 1, 1)], (size[0], size[2]), 'x'),       # +y
        ([(-1, 1, -1), (-1, -1, -1), (-1, -1, 1), (-1, 1, 1)], (size[1], size[2]), 'y'),   # -x
        ([(1, -1, -1), (1, 1, -1), (1, 1, 1), (1, -1, 1)], (size[1], size[2]), 'y'),       # +x
        ([(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], (size[0], size[1]), 'z'),       # +z
        ([(-1, 1, -1), (1, 1, -1), (1, -1, -1), (-1, -1, -1)], (size[0], size[1]), 'z'),   # -z
    ]
    ax = along or ('x' if size[0] >= max(size[1], size[2]) else 'y' if size[1] >= size[2] else 'z')
    axis = rot @ {'x': V(1, 0, 0), 'y': V(0, 1, 0), 'z': V(0, 0, 1)}[ax]
    o = (rng.uniform(0, 1), rng.uniform(0, 1))
    for corners, _, _ in faces:
        pts = [P(*q) for q in corners]
        e1, e3 = pts[1] - pts[0], pts[3] - pts[0]
        a, b = e1.length, e3.length
        if a > 1e-6 and abs(e1.normalized().dot(axis)) > 0.7:   # this edge runs with the grain: it goes on v
            uvs = [(o[0], o[1]), (o[0], o[1] + a / tile), (o[0] + b / tile, o[1] + a / tile), (o[0] + b / tile, o[1])]
        else:
            uvs = [(o[0], o[1]), (o[0] + a / tile, o[1]), (o[0] + a / tile, o[1] + b / tile), (o[0], o[1] + b / tile)]
        mb.add(pts, uvs, m, col)

def hexa(mb, q, m, col=None, tile=1.0, skip=()):
    """a six-sided solid from 8 corners: 0-3 the bottom (counter-clockwise from above), 4-7 the top above them.
    skip: faces never seen (by index: 0 front, 1 right, 2 back, 3 left, 4 top, 5 bottom)"""
    col = col or tone()
    F = [f for i, f in enumerate([(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]) if i not in skip]
    o = (rng.uniform(0, 1), rng.uniform(0, 1))
    for f in F:
        pts = [q[i] for i in f]
        a = (pts[1] - pts[0]).length; b = (pts[3] - pts[0]).length
        uvs = [(o[0], o[1]), (o[0] + a / tile, o[1]), (o[0] + a / tile, o[1] + b / tile), (o[0], o[1] + b / tile)]
        mb.add(pts, uvs, m, col)

def stone(mb, ctr, size, col=None):
    """a fieldstone: a box with its corners knocked off and its faces bulged a little"""
    c = Vector(ctr); sx, sy, sz = (s / 2 for s in size)
    col = col or (lambda k: (k, k * rng.uniform(0.95, 1.02), k * rng.uniform(0.9, 1.0)))(rng.uniform(0.75, 1.1))
    # an octagonal prism, chamfered top and bottom: reads as a rounded stone at a glance
    ring = []
    for k in range(8):
        a = (k + 0.5) / 8 * 6.2832
        ring.append((math.cos(a) * sx * (1 + rng.uniform(-0.08, 0.08)), math.sin(a) * sy * (1 + rng.uniform(-0.08, 0.08))))
    lv = [(-sz, 0.82), (-sz * 0.55, 1.0), (sz * 0.55, 1.0), (sz, 0.78)]
    rows = []
    for z, k in lv:
        rows.append(mb.verts([c + V(x * k / 0.924, y * k / 0.924, z) for x, y in ring]))
    for i in range(3):
        for j in range(8):
            a, b = rows[i][j], rows[i][(j + 1) % 8]; cc, dd = rows[i + 1][(j + 1) % 8], rows[i + 1][j]
            mb.add(None, [(j / 8, i / 3), ((j + 1) / 8, i / 3), ((j + 1) / 8, (i + 1) / 3), (j / 8, (i + 1) / 3)], 'stone', col, False, share=[a, b, cc, dd])
    top = [Vector(mb.v[i]) for i in rows[3]]
    mb.add(top, [(0.5 + 0.4 * math.cos(k / 8 * 6.28), 0.5 + 0.4 * math.sin(k / 8 * 6.28)) for k in range(8)], 'stone', col)

def node(name, mb):
    if mb.empty(): return None
    return mb.object(name)

# ================================================================ the cabin's measures (metres; z up; the door faces −y)
X0, Y0 = 2.6, 2.2          # wall centrelines: 5.2 × 4.4
R = 0.14                   # log radius
H = 0.25                   # course height
F = 0.45                   # the floor: top of the plinth
EXT = 0.34                 # log ends past the corners
COURSES = 10               # eave walls: courses 0..9 (about 2.5 m of wall over the floor)
PITCH = math.radians(33)
OV_EAVE, OV_GABLE = 0.55, 0.62
zc = lambda k, side=False: F + R + (k + (0.5 if side else 0)) * H     # a course's centre height
PLATE = zc(COURSES - 1) + R                                              # top of the eave walls: the rafters sit here
RIDGE_Z = PLATE + Y0 * math.tan(PITCH)
DOOR = (-1.175, -0.225, 8)                 # x from, x to, courses cut 0..7 (a 2 m door)
WIN = (0.85, 1.65, 3, 7)                   # front window: x from, to, courses cut [3, 7)
SIDEWIN = (-0.95, -0.15, 3, 7)             # tier 2: right gable window, y from, to
CHIM_Y = (0.35, 1.25)                      # tier 2: chimney on the right gable, along y
WING = (-2.6 - 3.0, -2.6, -1.9, 1.7)       # tier 3: the wing's x from, to and y from, to (log centrelines)
SHIFT = 1.25                               # the whole place moves this way in x so its plot is centred on the origin

def cuts_front(k):
    out = []
    if k < DOOR[2]: out.append((DOOR[0], DOOR[1]))
    if WIN[2] <= k < WIN[3]: out.append((WIN[0], WIN[1]))
    return out

def split(a, b, cuts):
    """the stretches of [a, b] outside the cuts"""
    segs, x = [], a
    for c0, c1 in sorted(cuts):
        if c0 > x: segs.append((x, c0))
        x = max(x, c1)
    if x < b: segs.append((x, b))
    return segs

# ================================================================ tier 1
def t1_foundation():
    mb = MB()
    # the plinth: a mortared fieldstone wall under the logs, deep into the ground (a slope shows more of it)
    t = 0.42
    for (cx, cy, sx, sy) in ((0, -Y0, 2 * X0 + t, t), (0, Y0, 2 * X0 + t, t), (-X0, 0, t, 2 * Y0 - t), (X0, 0, t, 2 * Y0 - t)):
        box(mb, (cx, cy, (F - 0.05 - 1.4) / 2 + 0.0), (sx, sy, F - 0.05 + 1.4), 'stone', col=tone(0.95, 1.0), tile=1.3, along='z')
    # a course of real stones along its top edge, and big corner stones
    for (x0, y0, x1, y1) in ((-X0, -Y0, X0, -Y0), (-X0, Y0, X0, Y0), (-X0, -Y0, -X0, Y0), (X0, -Y0, X0, Y0)):
        L = math.hypot(x1 - x0, y1 - y0); n = int(L / 0.42)
        for i in range(n + 1):
            t0 = i / n; x = x0 + (x1 - x0) * t0; y = y0 + (y1 - y0) * t0
            along = abs(x1 - x0) > 0.1
            s = (rng.uniform(0.34, 0.5), rng.uniform(0.3, 0.42), rng.uniform(0.16, 0.22))
            if not along: s = (s[1], s[0], s[2])
            stone(mb, (x + rng.uniform(-0.03, 0.03), y + rng.uniform(-0.03, 0.03), F - 0.08 + rng.uniform(-0.02, 0.01)), s)
    # the step up to the door: two broad slabs
    stone(mb, ((DOOR[0] + DOOR[1]) / 2, -Y0 - 0.62, 0.1), (1.25, 0.55, 0.22))
    stone(mb, ((DOOR[0] + DOOR[1]) / 2, -Y0 - 0.3, 0.3), (1.1, 0.42, 0.2))
    node('T1S1_plinth', mb)

def wall_course(k, side, mb, fill_x1=None):
    """one course: two logs, either the eave walls' (along x) or the gables' (along y, half a course up)"""
    if not side:
        z = zc(k)
        for y in (-Y0, Y0):
            cuts = cuts_front(k) if y < 0 else []
            span = split(-X0 - EXT, X0 + EXT, cuts)
            for a, b in span:
                log(mb, (a, y, z), (b, y, z), R * rng.uniform(0.95, 1.05))
            # chinking under this course: a light seam along the wall
            if k > 0:
                for a, b in split(-X0, X0, cuts):
                    box(mb, ((a + b) / 2, y, z - H / 2), (b - a, R * 1.05, 0.07), 'chink', col=tone(0.92, 1.04))
    else:
        z = zc(k, True)
        # the gable logs above the plate are cut back under the roof's slope (they would come up through it)
        lim = min(Y0 + EXT, Y0 + (PLATE - 0.08 - (z + R)) / math.tan(PITCH))
        for x in (-X0, X0):
            cuts = [(SIDEWIN[0], SIDEWIN[1])] if (x > 0 and SIDEWIN[2] <= k < SIDEWIN[3]) else []
            for a, b in split(-lim, lim, cuts):
                log(mb, (x, a, z), (x, b, z), R * rng.uniform(0.95, 1.05))
            if cuts and fill_x1 is not None:  # tier 1 has no side window yet: a short log fills its place
                log(fill_x1, (x, cuts[0][0], z), (x, cuts[0][1], z), R, caps=(False, False))
            for a, b in split(-min(Y0, lim), min(Y0, lim), cuts):
                box(mb, (x, (a + b) / 2, z - H / 2), (R * 1.05, b - a, 0.07), 'chink', col=tone(0.92, 1.04))

def t1_walls():
    for k in range(COURSES):
        step = 2 if k < 5 else 3
        mb, fill = MB(), MB()
        wall_course(k, False, mb)
        wall_course(k, True, mb, fill)
        node(f'T1S{step}_c{k:02d}', mb)
        node(f'T1S{step}_c{k:02d}fill_x1', fill)
    # the frames: door and window bucks, a header board, a sill
    mb = MB()
    zt = zc(DOOR[2]) - R
    for x in (DOOR[0], DOOR[1]):
        box(mb, (x + (0.03 if x == DOOR[0] else -0.03), -Y0, (F + zt) / 2), (0.07, 0.3, zt - F), 'plank', tile=1.2, along='z')
    box(mb, ((DOOR[0] + DOOR[1]) / 2, -Y0, zt - 0.03), (DOOR[1] - DOOR[0], 0.3, 0.07), 'plank')
    w0, w1 = zc(WIN[2]) - R, zc(WIN[3]) - R
    for x in (WIN[0], WIN[1]):
        box(mb, (x + (0.03 if x == WIN[0] else -0.03), -Y0, (w0 + w1) / 2), (0.07, 0.3, w1 - w0), 'plank', along='z')
    box(mb, ((WIN[0] + WIN[1]) / 2, -Y0 - 0.06, w0 + 0.02), (WIN[1] - WIN[0] + 0.16, 0.42, 0.06), 'plank')   # the sill, proud
    box(mb, ((WIN[0] + WIN[1]) / 2, -Y0, w1 - 0.03), (WIN[1] - WIN[0], 0.3, 0.07), 'plank')
    node('T1S3_frames', mb)
    # the gables: board and batten in the triangle over the top side logs
    mb = MB()
    zb = zc(COURSES - 2, True) + R * 0.6   # from over the last full-length gable log
    for x in (-X0, X0):
        n = 14
        for i in range(n):
            y0 = -Y0 + i * (2 * Y0) / n; y1 = y0 + (2 * Y0) / n
            ym = (y0 + y1) / 2
            ztop = PLATE + (Y0 - abs(ym)) * math.tan(PITCH) + 0.05
            if ztop <= zb + 0.02: continue
            q = [V(x - 0.02, y0, zb), V(x - 0.02, y1, zb), V(x + 0.02, y1, zb), V(x + 0.02, y0, zb)]
            zt0 = PLATE + (Y0 - abs(y0)) * math.tan(PITCH) + 0.05; zt1 = PLATE + (Y0 - abs(y1)) * math.tan(PITCH) + 0.05
            q += [V(x - 0.02, y0, zt0), V(x - 0.02, y1, zt1), V(x + 0.02, y1, zt1), V(x + 0.02, y0, zt0)]
            hexa(mb, q, 'plank', tone(0.85, 1.08), tile=1.4)
            if i:  # a batten over each seam
                s = 1 if x > 0 else -1
                zt = min(zt0, zt0)
                box(mb, (x + s * 0.035, y0, (zb + zt) / 2 - 0.02), (0.03, 0.06, zt - zb - 0.06), 'plank', col=tone(0.75, 0.9), along='z')
    node('T1S3_gables', mb)

def roof_side(sign, x0, x1, mbs, eave_z=None, span=None, pitch=PITCH, ov=OV_EAVE, y_wall=None, ridge=True, prefix='T1S4', seed=0):
    """one slope of a gable (or lean-to) roof: rafters, a board deck, shakes in courses, a fascia.
    sign: −1 the front slope (down toward −y), +1 the back"""
    y_wall = Y0 if y_wall is None else y_wall
    span = Y0 if span is None else span
    base = PLATE if eave_z is None else eave_z
    tn = math.tan(pitch)
    # in the slope's own frame: s runs up the slope from the eave's edge, x along the ridge
    y_edge = sign * (y_wall + ov); z_edge = base - ov * tn
    up = V(0, -sign * math.cos(pitch), math.sin(pitch))           # up the slope
    nrm = V(0, -sign * math.sin(pitch), -math.cos(pitch)) * -1    # out of the roof
    run = (span + ov) / math.cos(pitch)                            # eave edge to ridge, along the slope
    E = V(0, y_edge, z_edge)
    raf, deck, shk, trim = mbs
    # rafters every 0.6 m, their tails out past the wall, cut plumb
    n = int((x1 - x0) / 0.6)
    for i in range(n + 1):
        x = x0 + 0.12 + (x1 - x0 - 0.24) * i / n
        a = E + V(x, 0, 0) - nrm * 0.1; b = a + up * (run - 0.02)
        u, w = V(1, 0, 0), nrm
        q = [a - u * 0.04 - w * 0.08, a + u * 0.04 - w * 0.08, b + u * 0.04 - w * 0.08, b - u * 0.04 - w * 0.08]
        q = [q[0], q[1], q[2], q[3], q[0] + w * 0.16, q[1] + w * 0.16, q[2] + w * 0.16, q[3] + w * 0.16]
        hexa(raf, [q[0], q[1], q[2], q[3], q[4], q[5], q[6], q[7]], 'plank', tone(0.8, 0.95), tile=1.2)
    # the deck: boards across the rafters (one slab, plank texture underneath shows under the eaves)
    a = E + V(x0, 0, 0) - up * 0.02; b = a + up * run; c2 = b + V(x1 - x0, 0, 0); d2 = a + V(x1 - x0, 0, 0)
    t = nrm * 0.03
    hexa(deck, [a, d2, c2, b, a + t, d2 + t, c2 + t, b + t], 'plank', tone(0.7, 0.82), tile=1.6)
    # shakes: courses up from the eave (a doubled first course), each shake its own width, tone and tilt
    rows = math.ceil((run - 0.05) / 0.19)
    rr = random.Random(seed * 101 + (1 if sign > 0 else 0))
    for r in range(rows):
        s = r * 0.19
        L = min(0.46, run - s + 0.04)
        x = x0 - 0.04
        while x < x1 + 0.04:
            w = rr.uniform(0.15, 0.32); w = min(w, x1 + 0.04 - x)
            if w < 0.04: break
            lift = 0.03 + 0.016 * (r % 2)
            p = E + up * (s - 0.03) + nrm * lift + V(x + w / 2, 0, 0)
            g = rr.uniform(0.8, 0.94) if rr.random() > 0.06 else rr.uniform(0.62, 0.72)
            warm = rr.uniform(-0.02, 0.05)
            col = (g * (1 + warm), g, g * (1 - warm * 1.5))
            if r < 4 and rr.random() < 0.3 * (1 - r / 4): col = (col[0] * 0.78, col[1] * 0.88, col[2] * 0.6)   # moss low on the roof
            tilt = rr.uniform(-0.03, 0.03)
            u = V(math.cos(tilt), 0, 0) + up * math.sin(tilt) * 0.2
            butt, tip = 0.022, 0.006
            gap = 0.008
            a0 = p - u * (w / 2 - gap); a1 = p + u * (w / 2 - gap)
            q = [a0, a1, a1 + up * L, a0 + up * L]
            q += [q[0] + nrm * butt, q[1] + nrm * butt, q[2] + nrm * tip, q[3] + nrm * tip]
            hexa(shk, q, 'shake', col, tile=0.5, skip=(2, 5))
            x += w
    # the fascia along the eave
    f0 = E + V(x0, 0, 0) - nrm * 0.12
    q = [f0, f0 + V(x1 - x0, 0, 0), f0 + V(x1 - x0, 0, 0) + V(0, sign * 0.04, 0), f0 + V(0, sign * 0.04, 0)]
    q += [p + V(0, 0, 0.2) for p in q]
    hexa(trim, q, 'plank', tone(0.7, 0.85), tile=1.5)
    return E, up, nrm, run

def t1_roof():
    raf, deck, shk, trim = MB(), MB(), MB(), MB()
    xa, xb = -X0 - OV_GABLE, X0 + OV_GABLE
    for sign in (-1, 1):
        roof_side(sign, xa, xb, (raf, deck, shk, trim), seed=1)
    # barge boards up the gable edges, and the ridge cap: two boards meeting over the top
    for x in (xa - 0.025, xb + 0.025):
        for sign in (-1, 1):
            a = V(x, sign * (Y0 + OV_EAVE), PLATE - OV_EAVE * math.tan(PITCH))
            b = V(x, 0, RIDGE_Z)
            d = (b - a).normalized(); n = V(0, -d.z, d.y)
            if n.z < 0: n = -n
            X = V(0.025, 0, 0)
            q = [a - X - n * 0.17, a + X - n * 0.17, b + X - n * 0.17, b - X - n * 0.17]
            q += [p + n * 0.26 for p in q]
            hexa(trim, q, 'plank', tone(0.7, 0.85), tile=1.5)
    for sign in (-1, 1):
        down = V(0, sign * math.cos(PITCH), -math.sin(PITCH))
        nrm = V(0, sign * math.sin(PITCH), math.cos(PITCH))
        a = V(xa, 0, RIDGE_Z + 0.075)
        q = [a, a + V(xb - xa, 0, 0), a + V(xb - xa, 0, 0) + down * 0.17, a + down * 0.17]
        q += [p + nrm * 0.03 for p in q]
        hexa(trim, q, 'plank', tone(0.6, 0.75), tile=1.5)
    node('T1S4_rafters', raf); node('T1S4_deck', deck); node('T1S4_shakes', shk); node('T1S4_trim', trim)

def door(mb, x0, x1, y, z0, z1, swing=0.0):
    """a plank door: boards, two ledges and a brace behind, strap hinges and a ring pull in front"""
    w = x1 - x0; n = 5
    for i in range(n):
        a = x0 + w * i / n; b = x0 + w * (i + 1) / n
        box(mb, ((a + b) / 2, y, (z0 + z1) / 2), (b - a - 0.006, 0.05, z1 - z0), 'plank', col=tone(0.7, 0.86, 0.02), along='z', tile=1.1)
    for zz in (z0 + 0.32, z1 - 0.32):
        box(mb, ((x0 + x1) / 2, y + 0.04, zz), (w - 0.08, 0.035, 0.14), 'plank', col=tone(0.6, 0.72))
        box(mb, (x0 + 0.22, y - 0.03, zz), (0.42, 0.012, 0.045), 'iron')        # strap hinges
        box(mb, (x0 + 0.03, y - 0.03, zz), (0.05, 0.03, 0.06), 'iron')
    # the pull: a ring on a plate
    box(mb, (x1 - 0.12, y - 0.03, z0 + 1.0), (0.06, 0.012, 0.12), 'iron')
    log(mb, (x1 - 0.12 - 0.035, y - 0.045, z0 + 0.95), (x1 - 0.12 + 0.035, y - 0.045, z0 + 0.95), 0.008, seg=6)

def shutters(mb, x0, x1, y, z0, z1, open_=False):
    """two leaves of boards with a Z brace; shut over the window, or swung back flat against the logs"""
    w = (x1 - x0) / 2
    for s in (0, 1):
        if open_:
            xa = x0 - w - 0.03 if s == 0 else x1 + 0.03; ya = y - R - 0.04
        else:
            xa = x0 + s * w; ya = y - 0.05
        n = 3
        for i in range(n):
            a = xa + w * i / n; b = xa + w * (i + 1) / n
            box(mb, ((a + b) / 2, ya, (z0 + z1) / 2), (b - a - 0.006, 0.035, z1 - z0 - 0.02), 'plank', col=tone(0.55, 0.68, 0.06), along='z')
        for zz in (z0 + 0.15, z1 - 0.15):
            box(mb, (xa + w / 2, ya - 0.025, zz), (w - 0.04, 0.02, 0.08), 'plank', col=tone(0.5, 0.6, 0.05))
        # the Z brace
        a = V(xa + 0.05, ya - 0.03, z0 + 0.17); b = V(xa + w - 0.05, ya - 0.03, z1 - 0.17)
        d = b - a; L = d.length; ang = math.atan2(d.z, d.x)
        box(mb, ((a + b) / 2), (L, 0.02, 0.07), 'plank', rot=Matrix.Rotation(-ang, 3, 'Y'), col=tone(0.5, 0.6, 0.05))

def t1_details():
    mb = MB()
    zt = zc(DOOR[2]) - R - 0.07
    door(mb, DOOR[0] + 0.065, DOOR[1] - 0.065, -Y0 + 0.02, F + 0.01, zt)
    node('T1S5_door', mb)
    mb = MB()
    w0, w1 = zc(WIN[2]) - R, zc(WIN[3]) - R
    shutters(mb, WIN[0] + 0.07, WIN[1] - 0.07, -Y0 - 0.02, w0 + 0.05, w1 - 0.1)
    node('T1S5_shutters_x1', mb)
    # a chopping block with the axe in it, and a little woodpile against the wall
    mb = MB()
    cx, cy = -X0 - 0.9, -Y0 - 1.0
    log(mb, (cx, cy, -0.05), (cx, cy, 0.5), 0.24, seg=12)
    box(mb, (cx + 0.12, cy - 0.02, 0.62), (0.5, 0.05, 0.04), 'plank', rot=Matrix.Rotation(0.5, 3, 'Y'), col=tone(0.8, 0.9))   # the helve
    box(mb, (cx - 0.08, cy - 0.02, 0.52), (0.04, 0.12, 0.1), 'iron')
    for row in range(3):
        for i in range(5 - row):
            x = -X0 + 0.25 + i * 0.2 + row * 0.1; z = 0.11 + row * 0.18
            log(mb, (x, Y0 + 0.45, z), (x, Y0 + 0.85, z), 0.09, seg=7)
    node('T1S5_woodpile', mb)

# ================================================================ tier 2: the porch, the chimney, glass
PORCH_D = 1.9
PY = -Y0 - PORCH_D           # the porch's outer edge
PZ = F                        # its deck at the floor
P_PITCH = math.radians(14)    # the porch roof, gentler than the main one
P_BEAM_Y = PY + 0.12          # the beam's line
P_EAVE = PLATE + 0.06 - (abs(P_BEAM_Y) - Y0) * math.tan(P_PITCH) - 0.32   # the posts' tops, under the beam

def t2_porch():
    mb = MB()
    xa, xb = -X0 - 0.1, X0 + 0.1
    # joists on stone piers, and the deck boards across
    for x in (xa + 0.1, 0.0, xb - 0.1):
        stone(mb, (x, PY + 0.15, 0.1), (0.34, 0.34, 0.5))
    for x in np.linspace(xa + 0.1, xb - 0.1, 6):
        box(mb, (x, (PY + -Y0) / 2, PZ - 0.12), (0.08, PORCH_D, 0.16), 'plank', col=tone(0.6, 0.7))
    n = int(PORCH_D / 0.145)
    for i in range(n):
        y = PY + 0.07 + i * 0.145
        box(mb, ((xa + xb) / 2, y, PZ - 0.02), (xb - xa, 0.135, 0.04), 'plank', col=tone(0.78, 1.0, 0.03), tile=1.7)
    # steps down from the middle
    sx = (DOOR[0] + DOOR[1]) / 2
    for k, (dy, dz) in enumerate(((0.0, PZ - 0.15), (-0.3, PZ - 0.3))):
        box(mb, (sx, PY - 0.15 + dy, dz), (1.3, 0.3, 0.05), 'plank', col=tone(0.75, 0.95))
    for x in (sx - 0.62, sx + 0.62):
        box(mb, (x, PY - 0.3, PZ / 2 - 0.12), (0.05, 0.6, PZ), 'plank', col=tone(0.6, 0.7))
    node('T2S1_deck', mb)
    mb = MB()
    posts = [xa + 0.12, -1.6, 1.05, xb - 0.12]
    for x in posts:
        log(mb, (x, PY + 0.12, PZ), (x, PY + 0.12, P_EAVE), 0.085, seg=10)
    log(mb, (xa - 0.2, PY + 0.12, P_EAVE + 0.04), (xb + 0.2, PY + 0.12, P_EAVE + 0.04), 0.1, seg=10)
    # railing between the posts, open where the steps come up
    open0, open1 = sx - 0.62, sx + 0.62
    for a, b in zip(posts[:-1], posts[1:]):
        for c0, c1 in split(a, b, [(open0, open1)]):
            if c1 - c0 < 0.2: continue
            log(mb, (c0, PY + 0.12, PZ + 0.86), (c1, PY + 0.12, PZ + 0.86), 0.045, seg=8)
            log(mb, (c0, PY + 0.12, PZ + 0.12), (c1, PY + 0.12, PZ + 0.12), 0.035, seg=8)
            k = int((c1 - c0) / 0.16)
            for i in range(1, k):
                x = c0 + (c1 - c0) * i / k
                log(mb, (x, PY + 0.12, PZ + 0.12), (x, PY + 0.12, PZ + 0.86), 0.022, seg=6, caps=(False, False))
    node('T2S2_posts', mb)
    # the porch roof: a lean-to from under the main eave down to the beam
    raf, deck, shk, trim = MB(), MB(), MB(), MB()
    # its top edge starts 0.3 m up the main roof, under the main shakes; it falls at 14° past the beam
    inset = 0.3
    base = PLATE + 0.06 + inset * math.tan(P_PITCH)
    run_y = abs(P_BEAM_Y) - Y0
    roof_side(-1, xa - 0.3, xb + 0.3, (raf, deck, shk, trim), eave_z=base, span=0, pitch=P_PITCH, ov=inset + run_y + 0.32, y_wall=Y0 - inset, seed=2)
    node('T2S3_rafters', raf); node('T2S3_deck', deck); node('T2S3_shakes', shk); node('T2S3_trim', trim)

def t2_chimney():
    # fieldstone up the right gable, a corbelled cap, a flue; in three lifts so it rises as you build
    # a broad firebox against the wall, a sloped shoulder, then the stack standing just outside the roof's edge
    y0, y1 = CHIM_Y; ym = (y0 + y1) / 2
    edge = X0 + OV_GABLE + 0.06                     # outside the barge board
    fx0, fx1 = X0 + R, edge + 0.6                   # the firebox, wall to past the edge
    sx0, sx1 = edge, edge + 0.58                    # the stack
    top = RIDGE_Z + 0.55
    mb = MB()
    box(mb, ((fx0 + fx1) / 2, ym, (-1.2 + 1.7) / 2), (fx1 - fx0, y1 - y0 + 0.2, 1.7 + 1.2), 'stone', col=tone(0.95, 1.0), tile=1.2, along='z')
    for k in range(3):
        stone(mb, (fx1 + 0.02, rng.uniform(y0, y1), 0.35 + k * 0.5), (0.14, rng.uniform(0.3, 0.45), 0.22))
    node('T2S4_chimney0', mb)
    mb = MB()
    # the shoulder: a wedge from the firebox in to the stack
    q = [V(fx0, y0 - 0.1, 1.7), V(fx1, y0 - 0.1, 1.7), V(fx1, y1 + 0.1, 1.7), V(fx0, y1 + 0.1, 1.7),
         V(sx0, y0 - 0.02, 2.35), V(sx1, y0 - 0.02, 2.35), V(sx1, y1 + 0.02, 2.35), V(sx0, y1 + 0.02, 2.35)]
    hexa(mb, q, 'stone', tone(0.92, 1.0), tile=1.2)
    box(mb, ((sx0 + sx1) / 2, ym, (2.35 + 3.6) / 2), (sx1 - sx0, y1 - y0 + 0.04, 3.6 - 2.35), 'stone', col=tone(0.95, 1.0), tile=1.2, along='z')
    node('T2S4_chimney1', mb)
    mb = MB()
    box(mb, ((sx0 + sx1) / 2, ym, (3.6 + top) / 2), (sx1 - sx0, y1 - y0 + 0.04, top - 3.6), 'stone', col=tone(0.95, 1.0), tile=1.2, along='z')
    box(mb, ((sx0 + sx1) / 2, ym, top + 0.06), (sx1 - sx0 + 0.14, y1 - y0 + 0.18, 0.12), 'stone', col=tone(0.85, 0.95))
    log(mb, ((sx0 + sx1) / 2, ym, top + 0.1), ((sx0 + sx1) / 2, ym, top + 0.34), 0.12, seg=10, caps=(False, True), m='iron', mend='iron')
    node('T2S4_chimney2', mb)

def window_glass(mb, glass, x0, x1, y, z0, z1, axis='x', s=1):
    """a four-light sash: frame, muntins, the panes"""
    def P(a, zz, off=0.0):
        return V(a, y + off, zz) if axis == 'x' else V(y + off * s, a, zz)
    w = 0.05
    def bar(a0, a1, zz0, zz1, off, depth=0.06):
        c = (P(a0, zz0, off) + P(a1, zz1, off)) / 2
        sz = (abs(a1 - a0) or w, depth, abs(zz1 - zz0) or w) if axis == 'x' else (depth, abs(a1 - a0) or w, abs(zz1 - zz0) or w)
        box(mb, c, sz, 'plank', col=tone(0.95, 1.08, -0.02))
    bar(x0, x1, z0, z0, 0); bar(x0, x1, z1, z1, 0); bar(x0, x0, z0, z1, 0); bar(x1, x1, z0, z1, 0)
    xm, zm = (x0 + x1) / 2, (z0 + z1) / 2
    bar(xm, xm, z0, z1, 0, 0.04); bar(x0, x1, zm, zm, 0, 0.04)
    q = [P(x0, z0, 0.01), P(x1, z0, 0.01), P(x1, z1, 0.01), P(x0, z1, 0.01)]
    glass.add(q if axis == 'x' or s < 0 else q[::-1], [(0, 0), (1, 0), (1, 1), (0, 1)], 'glass', (1, 1, 1))

def t2_windows():
    mb, gl = MB(), MB()
    w0, w1 = zc(WIN[2]) - R, zc(WIN[3]) - R
    window_glass(mb, gl, WIN[0] + 0.07, WIN[1] - 0.07, -Y0 + 0.02, w0 + 0.06, w1 - 0.08)
    shutters(mb, WIN[0] + 0.07, WIN[1] - 0.07, -Y0, w0 + 0.05, w1 - 0.1, open_=True)
    # the side window through the right gable (its logs were cut in tier 1 and filled)
    s0, s1 = zc(SIDEWIN[2], True) - R, zc(SIDEWIN[3], True) - R
    for y in (SIDEWIN[0], SIDEWIN[1]):
        box(mb, (X0, y + (0.03 if y == SIDEWIN[0] else -0.03), (s0 + s1) / 2), (0.3, 0.07, s1 - s0), 'plank', along='z')
    box(mb, (X0 + 0.06, (SIDEWIN[0] + SIDEWIN[1]) / 2, s0 + 0.02), (0.42, SIDEWIN[1] - SIDEWIN[0] + 0.16, 0.06), 'plank')
    box(mb, (X0, (SIDEWIN[0] + SIDEWIN[1]) / 2, s1 - 0.03), (0.3, SIDEWIN[1] - SIDEWIN[0], 0.07), 'plank')
    window_glass(mb, gl, SIDEWIN[0] + 0.07, SIDEWIN[1] - 0.07, X0 - 0.02, s0 + 0.06, s1 - 0.08, axis='y', s=1)
    node('T2S5_windows', mb); node('T2S5_glass', gl)
    # a lantern on a bracket by the door
    mb = MB()
    lx = DOOR[1] + 0.32; ly = -Y0 - R - 0.05; lz = F + 1.75
    box(mb, (lx, ly - 0.12, lz + 0.18), (0.03, 0.28, 0.03), 'iron')
    box(mb, (lx, ly - 0.25, lz), (0.15, 0.15, 0.02), 'iron'); box(mb, (lx, ly - 0.25, lz + 0.2), (0.17, 0.17, 0.03), 'iron')
    for dx in (-0.065, 0.065):
        for dy in (-0.065, 0.065):
            box(mb, (lx + dx, ly - 0.25 + dy, lz + 0.1), (0.015, 0.015, 0.2), 'iron')
    node('T2S5_lantern', mb)
    gl = MB()
    for f in range(4):
        a = f * math.pi / 2
        c = V(lx, ly - 0.25, lz + 0.1) + V(math.cos(a), math.sin(a), 0) * 0.062
        t = V(-math.sin(a), math.cos(a), 0) * 0.058
        q = [c - t + V(0, 0, -0.085), c + t + V(0, 0, -0.085), c + t + V(0, 0, 0.085), c - t + V(0, 0, 0.085)]
        gl.add(q, [(0, 0), (1, 0), (1, 1), (0, 1)], 'glass', (1, 1, 1))
    node('T2S5_lanternglass', gl)

# ================================================================ tier 3: the wing, the woodshed, the yard
def t3_wing():
    wx0, wx1, wy0, wy1 = WING
    NW = 7            # the wing is lower: seven courses
    # its plinth
    mb = MB()
    t = 0.4
    for (cx, cy, sx, sy) in (((wx0 + wx1) / 2, wy0, wx1 - wx0, t), ((wx0 + wx1) / 2, wy1, wx1 - wx0, t), (wx0, (wy0 + wy1) / 2, t, wy1 - wy0)):
        box(mb, (cx, cy, (F - 0.05 - 1.3) / 2), (sx, sy, F - 0.05 + 1.3), 'stone', col=tone(0.95, 1.0), tile=1.3, along='z')
    node('T3S1_plinth', mb)
    for k in range(NW):
        step = 1 if k < 4 else 2
        mb = MB()
        z = zc(k)
        for y in (wy0, wy1):
            cuts = [(-4.4, -3.6)] if (y == wy0 and 2 <= k < 5) else []   # its window looks out the front
            for a, b in split(wx0 - EXT, wx1 - R * 0.5, cuts):
                log(mb, (a, y, z), (b, y, z), R * rng.uniform(0.95, 1.05), caps=(True, b < wx1 - R))
            if k:
                for a, b in split(wx0, wx1 - R, cuts):
                    box(mb, ((a + b) / 2, y, z - H / 2), (b - a, R * 1.05, 0.07), 'chink', col=tone(0.92, 1.04))
        z2 = zc(k, True)
        if k < NW - 1:
            log(mb, (wx0, wy0 - EXT, z2), (wx0, wy1 + EXT, z2), R * rng.uniform(0.95, 1.05))
            box(mb, (wx0, (wy0 + wy1) / 2, z2 - H / 2), (R * 1.05, wy1 - wy0, 0.07), 'chink', col=tone(0.92, 1.04))
        node(f'T3S{step}_w{k:02d}', mb)
    mb, gl = MB(), MB()
    w0, w1 = zc(2) - R, zc(5) - R
    for x in (-4.4, -3.6):
        box(mb, (x + (0.03 if x < -4 else -0.03), wy0, (w0 + w1) / 2), (0.07, 0.3, w1 - w0), 'plank', along='z')
    box(mb, (-4.0, wy0 - 0.06, w0 + 0.02), (0.96, 0.42, 0.06), 'plank')
    box(mb, (-4.0, wy0, w1 - 0.03), (0.8, 0.3, 0.07), 'plank')
    window_glass(mb, gl, -4.33, -3.67, wy0 + 0.02, w0 + 0.06, w1 - 0.08)
    node('T3S2_window', mb); node('T3S2_glass', gl)
    # the lean-to roof over it, falling away from the main house
    raf, deck, shk, trim = MB(), MB(), MB(), MB()
    pitch = math.radians(10)
    top = PLATE - 0.27
    run = (wx1 - wx0) + 0.45
    # a slope falling toward −x: laid out by hand in its own frame (up the slope = +x)
    E = V(wx0 - 0.45, wy0 - 0.2, top - run * math.tan(pitch))
    up = V(math.cos(pitch), 0, math.sin(pitch)); acr = V(0, 1, 0); nrm = up.cross(acr) * -1
    if nrm.z < 0: nrm = -nrm
    L = run / math.cos(pitch)
    for i in range(7):
        y = wy0 - 0.1 + (wy1 - wy0 + 0.2) * i / 6
        a = E + V(0, y - E.y, 0) - nrm * 0.1; b = a + up * L
        q = [a - acr * 0.04 - nrm * 0.08, a + acr * 0.04 - nrm * 0.08, b + acr * 0.04 - nrm * 0.08, b - acr * 0.04 - nrm * 0.08]
        q += [p + nrm * 0.16 for p in q]
        hexa(raf, [q[1], q[0], q[3], q[2], q[5], q[4], q[7], q[6]], 'plank', tone(0.8, 0.95), tile=1.2)
    W2 = wy1 - wy0 + 0.5
    a = E; b = a + up * L; c2 = b + acr * W2; d2 = a + acr * W2; t = nrm * 0.03
    hexa(deck, [a, b, c2, d2, a + t, b + t, c2 + t, d2 + t], 'plank', tone(0.7, 0.82), tile=1.6)
    rows = int(L / 0.19) + 1
    rr = random.Random(77)
    for r in range(rows):
        s = r * 0.19
        y = 0.0
        while y < W2:
            w = min(rr.uniform(0.15, 0.32), W2 - y)
            if w < 0.04: break
            p = E + up * (s - 0.03) + nrm * (0.03 + 0.016 * (r % 2)) + acr * (y + w / 2)
            g = rr.uniform(0.8, 0.94) if rr.random() > 0.06 else rr.uniform(0.62, 0.72)
            col = (g * 1.02, g, g * 0.96)
            a0 = p - acr * (w / 2 - 0.008); a1 = p + acr * (w / 2 - 0.008)
            Ls = min(0.46, L - s + 0.02)
            q = [a1, a0, a0 + up * Ls, a1 + up * Ls]
            q += [q[0] + nrm * 0.022, q[1] + nrm * 0.022, q[2] + nrm * 0.006, q[3] + nrm * 0.006]
            hexa(shk, q, 'shake', col, tile=0.5, skip=(2, 5))
            y += w
    node('T3S3_rafters', raf); node('T3S3_deck', deck); node('T3S3_shakes', shk)

def t3_yard():
    # the woodshed behind the right corner: four posts, a slanting roof, firewood stacked to the eaves
    mb = MB()
    sx0, sx1, sy0, sy1 = 0.6, 3.0, Y0 + 0.9, Y0 + 2.2
    for x, y, h in ((sx0, sy0, 2.1), (sx1, sy0, 2.1), (sx0, sy1, 1.7), (sx1, sy1, 1.7)):
        log(mb, (x, y, -0.1), (x, y, h), 0.07, seg=8)
    for y, h in ((sy0, 2.1), (sy1, 1.7)):
        log(mb, (sx0 - 0.2, y, h), (sx1 + 0.2, y, h), 0.07, seg=8)
    pitch = math.atan2(0.4, sy1 - sy0)
    n = int((sx1 - sx0 + 0.6) / 0.14)
    for i in range(n):
        x = sx0 - 0.3 + i * 0.14 + 0.07
        a = V(x, sy0 - 0.35, 2.2 + 0.35 * math.tan(pitch)); b = V(x, sy1 + 0.35, 1.8 - 0.35 * math.tan(pitch))
        d = b - a; ang = math.atan2(d.z, d.y)
        box(mb, (a + b) / 2, (0.13, d.length, 0.03), 'plank', rot=Matrix.Rotation(ang, 3, 'X'), col=tone(0.6, 0.8, 0.02), tile=1.2)
    node('T3S4_shed', mb)
    mb = MB()
    for row in range(8):
        for i in range(12 - (row % 2)):
            x = sx0 + 0.12 + i * 0.19 + (row % 2) * 0.095; z = 0.1 + row * 0.19
            if z > 1.55: continue
            log(mb, (x, sy0 + 0.1, z), (x, sy1 - 0.1, z), 0.09, seg=7)
    node('T3S4_firewood', mb)
    # split-rail fence along the yard's front and left, a bench on the porch, flower boxes, a weathervane
    mb = MB()
    pts = [(-6.4, -4.6), (-6.4, -1.0), (-6.4, 2.6)] + [(x, -4.6) for x in (-4.6, -2.8)]
    for x, y in pts:
        log(mb, (x, y, -0.1), (x, y, 1.05), 0.065, seg=7)
    for (xa, ya), (xb, yb) in (((-6.4, -4.6), (-6.4, -1.0)), ((-6.4, -1.0), (-6.4, 2.6)), ((-6.4, -4.6), (-4.6, -4.6)), ((-4.6, -4.6), (-2.8, -4.6))):
        for zz in (0.45, 0.85):
            log(mb, (xa, ya, zz), (xb, yb, zz + rng.uniform(-0.04, 0.04)), 0.045, seg=7)
    node('T3S5_fence', mb)
    mb = MB()
    bx, by = 1.45, -Y0 - 0.55
    box(mb, (bx, by, F + 0.42), (1.3, 0.36, 0.05), 'plank', col=tone(0.75, 0.9))
    for x in (bx - 0.55, bx + 0.55):
        box(mb, (x, by, F + 0.2), (0.06, 0.32, 0.4), 'plank', col=tone(0.6, 0.75))
    box(mb, (bx, by + 0.16, F + 0.72), (1.3, 0.04, 0.22), 'plank', col=tone(0.75, 0.9))
    node('T3S5_bench', mb)
    mb = MB()
    w0 = zc(WIN[2]) - R
    for (cx, cy, sx, sy, cz) in (((WIN[0] + WIN[1]) / 2, -Y0 - 0.3, WIN[1] - WIN[0] + 0.1, 0.22, w0 - 0.12),):
        box(mb, (cx, cy, cz), (sx, sy, 0.18), 'plank', col=tone(0.7, 0.85, 0.05))
        for i in range(9):
            fx = cx - sx / 2 + 0.06 + i * (sx - 0.12) / 8
            stone_col = (1, 1, 1)
            box(mb, (fx, cy + rng.uniform(-0.04, 0.04), cz + 0.14), (0.07, 0.07, 0.1), 'leaf', col=tone(0.85, 1.1))
            if i % 2 == 0:
                box(mb, (fx + 0.02, cy, cz + 0.2), (0.05, 0.05, 0.05), 'flower', col=tone(0.9, 1.1))
    node('T3S5_flowers', mb)
    mb = MB()
    vx = -X0 + 0.6
    log(mb, (vx, 0, RIDGE_Z + 0.1), (vx, 0, RIDGE_Z + 0.85), 0.012, seg=6)
    box(mb, (vx, 0, RIDGE_Z + 0.62), (0.5, 0.012, 0.012), 'copper'); box(mb, (vx, 0, RIDGE_Z + 0.62), (0.012, 0.5, 0.012), 'copper')
    box(mb, (vx + 0.05, 0, RIDGE_Z + 0.8), (0.42, 0.01, 0.14), 'copper', rot=Matrix.Rotation(0.05, 3, 'Y'))
    node('T3S5_vane', mb)
    # copper gutters along the main eaves
    mb = MB()
    for sign in (-1,):
        y = sign * (Y0 + OV_EAVE + 0.06); z = PLATE - OV_EAVE * math.tan(PITCH) - 0.1
        log(mb, (-X0 - OV_GABLE, y, z), (X0 + OV_GABLE, y, z), 0.05, seg=8, m='copper', mend='copper')
    node('T3S5_gutter', mb)

# ================================================================ build it all
t1_foundation(); t1_walls(); t1_roof(); t1_details()
t2_porch(); t2_chimney(); t2_windows()
t3_wing(); t3_yard()

objs = [o for o in scene.objects if o.type == 'MESH']
for o in objs: o.data.transform(Matrix.Translation((SHIFT, 0, 0)))
print('objects', len(objs), 'faces', sum(len(o.data.polygons) for o in objs))

# ================================================================ ambient occlusion into the vertex colours
# Each piece is darkened by what is around it: the pieces of its own tier and the ones before (a tier-1 wall is not
# shaded by a porch that may never be built), and the ground. A few rays per vertex, nearer hits darker.
def tier_of(o): return int(o.name[1])
ground = bpy.data.meshes.new('ground'); ground.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
dirs = []
for i in range(14):
    # a fixed spread of directions over the hemisphere (cosine-ish)
    u = (i + 0.5) / 14; a = i * 2.399963
    r = math.sqrt(u); dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))

def bvh_for(tier):
    verts, polys = [], []
    for o in objs:
        if tier_of(o) > tier: continue
        me = o.data; base = len(verts)
        verts.extend([v.co.copy() for v in me.vertices]); polys.extend([[base + i for i in p.vertices] for p in me.polygons])
    base = len(verts); verts.extend([v.co.copy() for v in ground.vertices]); polys.append([base, base + 1, base + 2, base + 3])
    return BVHTree.FromPolygons(verts, polys)

TREE = {t: bvh_for(t) for t in (1, 2, 3)}
MAXD = 0.9
for o in objs:
    me = o.data; tree = TREE[tier_of(o)]
    vao = []
    for v in me.vertices:
        n = v.normal.copy()
        if n.length < 0.5: vao.append(1.0); continue
        t1 = n.orthogonal().normalized(); t2 = n.cross(t1)
        p = v.co + n * 0.012
        occ = 0.0
        for dx, dy, dz in dirs:
            d = t1 * dx + t2 * dy + n * dz
            hit = tree.ray_cast(p, d, MAXD)
            if hit[0] is not None: occ += 1 - hit[3] / MAXD
        k = 1 - 0.85 * occ / len(dirs)
        vao.append(max(0.25, k))
    ca = me.color_attributes['Col']
    cols = [0.0] * (len(me.loops) * 4); ca.data.foreach_get('color', cols)
    for li, lp in enumerate(me.loops):
        k = vao[lp.vertex_index]
        cols[li * 4] *= k; cols[li * 4 + 1] *= k; cols[li * 4 + 2] *= k
    ca.data.foreach_set('color', cols)

# ================================================================ export (z-up Blender → the game's y-up; the door faces +z there)
for o in objs: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                          export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=82, export_apply=False)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')

if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
    sun.data.energy = 3.2; sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1); world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.8
    gobj = bpy.data.objects.new('g', ground); scene.collection.objects.link(gobj)
    gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.18, 0.26, 0.12, 1)
    ground.materials.append(gm)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.lens = 32
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.device = 'CPU'
    scene.render.resolution_x, scene.render.resolution_y = 900, 600
    scene.view_settings.view_transform = 'Standard'
    def shoot(name, pos, look, tier):
        for o in objs: o.hide_render = tier_of(o) > tier or (o.name.endswith('_x1') and tier > 1)
        cam.location = Vector(pos); d = Vector(look) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(PREVIEW, name); bpy.ops.render.render(write_still=True)
    for tier in (1, 2, 3):
        shoot(f'house_t{tier}.png', (8.5, -11.5, 4.4), (0.4, -0.6, 1.9), tier)
    shoot('house_t3_back.png', (-8.5, 10.0, 4.8), (0.2, 0.5, 1.7), 3)
