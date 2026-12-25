# Shared bench for the houses you build besides the log one (house-hanok / house-stilt / house-adobe .blend.py, src/homes.js):
# the textures, the mesh builder, the pieces (logs, boxes, stones), the baked shading, the export and the preview
# renders. Grown out of house.blend.py, which keeps its own copy (its random numbers make house.glb what it is).
# Run with bpy (pip install bpy): python3 tools/house-hanok.blend.py [--preview DIR] [--shots a,b]
# Blender's frame while modelling: metres, z up, the door toward -y; exported to the game's y up, the door toward +z.
#
# Nodes are named T<tier>S<step>_<part>[_<n>]; a name ending in _x1 is tier 1 only (a shutter or a log a later window is
# cut through). Materials ending _vc carry baked ambient occlusion and per-piece tone in vertex colours (glb.js keeps
# them); glass_glow lights at night (homes.js). All of it is the game's y-up metres once exported; the door faces +z.
import sys, os, math, random, json
import numpy as np
import bpy
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
SHOTS = sys.argv[sys.argv.index('--shots') + 1].split(',') if '--shots' in sys.argv else None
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

MAT = {}
MAT_ORDER = []
def material(key, name, img=None, **k):
    """register a material for the builder (its key is what the pieces below call it by)"""
    MAT[key] = mat(name, img, **k); MAT_ORDER.append(key); return MAT[key]
def paper(key, img, glow):
    """a window that lights at night (homes.js, by its name glass_glow): the glow keeps the lattice dark"""
    m = mat('glass_glow', img, vc=False)
    nt = m.node_tree; t = nt.nodes.new('ShaderNodeTexImage'); t.image = glow; bsdf = nt.nodes['Principled BSDF']
    nt.links.new(t.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0 if not PREVIEW else 0.0
    MAT[key] = m; MAT_ORDER.append(key); return m

# ================================================================ a mesh builder (faces with per-corner uv and colour)
class MB:
    def __init__(self):
        self.v = []; self.f = []; self.uv = []; self.col = []; self.mi = []; self.smooth = []
        self.keep = set()   # faces whose winding is already right (open sheets: which way is out can't be worked out)
    def add(self, pts, uvs, m, col=(1, 1, 1), smooth=False, share=None, out=None):
        """one face; share: index of vertices to reuse (smooth surfaces pass the same index list); out: which way it
        faces, or a point inside the solid it closes (a tuple ('from', p)). A face of its own keeps its winding."""
        base = len(self.v)
        if share is None:
            self.keep.add(len(self.f))
            if out is not None:
                P = [Vector(p) for p in pts]; n = V()
                for i in range(len(P)): n += P[i].cross(P[(i + 1) % len(P)])
                o = sum(P, V()) / len(P) - out[1] if isinstance(out, tuple) and out[0] == 'from' else Vector(out)
                if n.dot(o) < 0: pts = list(pts)[::-1]; uvs = list(uvs)[::-1]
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
        bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.index not in self.keep])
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
        mb.add(pts, uvs, mend, tone(0.9, 1.05), out=dn * (1 if k else -1))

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
        mb.add(pts, uvs, m, col, out=('from', c))

def hexa(mb, q, m, col=None, tile=1.0, skip=()):
    """a six-sided solid from 8 corners: 0-3 the bottom (counter-clockwise from above), 4-7 the top above them.
    skip: faces never seen (by index: 0 front, 1 right, 2 back, 3 left, 4 top, 5 bottom)"""
    col = col or tone(); mid = sum((Vector(p) for p in q), V()) / len(q)
    F = [f for i, f in enumerate([(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)]) if i not in skip]
    o = (rng.uniform(0, 1), rng.uniform(0, 1))
    for f in F:
        pts = [q[i] for i in f]
        a = (pts[1] - pts[0]).length; b = (pts[3] - pts[0]).length
        uvs = [(o[0], o[1]), (o[0] + a / tile, o[1]), (o[0] + a / tile, o[1] + b / tile), (o[0], o[1] + b / tile)]
        mb.add(pts, uvs, m, col, out=('from', mid))

def stone(mb, ctr, size, col=None, m='stone'):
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
            mb.add(None, [(j / 8, i / 3), ((j + 1) / 8, i / 3), ((j + 1) / 8, (i + 1) / 3), (j / 8, (i + 1) / 3)], m, col, False, share=[a, b, cc, dd])
    top = [Vector(mb.v[i]) for i in rows[3]]
    mb.add(top, [(0.5 + 0.4 * math.cos(k / 8 * 6.28), 0.5 + 0.4 * math.sin(k / 8 * 6.28)) for k in range(8)], m, col, out=(0, 0, 1))

def node(name, mb):
    if mb.empty(): return None
    return mb.object(name)
# ================================================================ more pieces
def loft(mb, rows, m, col=None, tile=1.0, close=False, smooth=True, uvs=None, toward=None):
    """a surface through rows of points (each row the same count); uv in metres/tile unless given"""
    col = col or tone()
    if toward is not None:   # an open sheet: wound so that it faces this way
        a = max(range(len(rows) - 1), key=lambda i: (Vector(rows[i + 1][0]) - Vector(rows[i][0])).length)
        p, q, r = Vector(rows[a][0]), Vector(rows[a][-1]), Vector(rows[a + 1][0])
        if (q - p).cross(r - p).dot(Vector(toward)) < 0: rows = [list(r)[::-1] for r in rows]
        f0 = len(mb.f)
    idx = [mb.verts(r) for r in rows]
    n = len(rows[0]); V0 = 0.0
    for i in range(len(rows) - 1):
        dv = (Vector(rows[i + 1][0]) - Vector(rows[i][0])).length / tile
        U = 0.0
        for j in range(n if close else n - 1):
            k = (j + 1) % n
            du = (Vector(rows[i][k]) - Vector(rows[i][j])).length / tile
            q = [(U, V0), (U + du, V0), (U + du, V0 + dv), (U, V0 + dv)] if uvs is None else [uvs(i, j), uvs(i, j + 1), uvs(i + 1, j + 1), uvs(i + 1, j)]
            c = col(i, j) if callable(col) else col
            mb.add(None, q, m, c, smooth, share=[idx[i][j], idx[i][k], idx[i + 1][k], idx[i + 1][j]])
            U += du
        V0 += dv
    if toward is not None: mb.keep.update(range(f0, len(mb.f)))

def beam(mb, a, b, w, h, m, col=None, tile=1.0, up=None):
    """a squared timber from a to b, w wide and h high (up: which way is up across it)"""
    a, b = Vector(a), Vector(b); d = (b - a); L = d.length; d.normalize()
    up = Vector(up) if up is not None else (V(0, 0, 1) if abs(d.z) < 0.95 else V(0, 1, 0))
    s = d.cross(up).normalized(); u = s.cross(d).normalized()
    q = [a - s * w / 2 - u * h / 2, a + s * w / 2 - u * h / 2, b + s * w / 2 - u * h / 2, b - s * w / 2 - u * h / 2]
    q += [p + u * h for p in q]
    c = col or tone()
    o = (rng.uniform(0, 1), rng.uniform(0, 1))
    for f, (ea, eb) in (((0, 1, 5, 4), (w, h)), ((2, 3, 7, 6), (w, h))):       # the ends
        mb.add([q[i] for i in f], [(o[0], o[1]), (o[0] + ea / tile, o[1]), (o[0] + ea / tile, o[1] + eb / tile), (o[0], o[1] + eb / tile)], m, c, out=('from', (a + b) / 2))
    for f, e in (((1, 2, 6, 5), h), ((3, 0, 4, 7), h), ((5, 6, 7, 4), w), ((0, 3, 2, 1), w)):  # the long sides: the grain runs along (v)
        # the first edge of each runs along the timber
        mb.add([q[i] for i in f], [(o[0], o[1]), (o[0], o[1] + L / tile), (o[0] + e / tile, o[1] + L / tile), (o[0] + e / tile, o[1])], m, c, out=('from', (a + b) / 2))

def tube(mb, pts, r, m, seg=8, col=None, tile=1.0, caps=False):
    """a round pole or rope through points; r: a number or one per point"""
    col = col or tone(); rows = []
    pts = [Vector(p) for p in pts]
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized(); u, w = frame(d)
        rr = r[i] if isinstance(r, (list, tuple)) else r
        rows.append([p + (u * math.cos(k / seg * math.tau) + w * math.sin(k / seg * math.tau)) * rr for k in range(seg)])
    loft(mb, rows, m, col, tile, close=True)
    if caps:
        for row, o in ((rows[0], pts[0] - pts[1]), (rows[-1], pts[-1] - pts[-2])): mb.add(row, [(0.5 + 0.4 * math.cos(k / seg * math.tau), 0.5 + 0.4 * math.sin(k / seg * math.tau)) for k in range(seg)], m, col, out=o)

def lathe(mb, c, prof, m, seg=14, col=None, tile=1.0, uvs=None):
    """a turned thing (a jar, a finial): prof [(radius, height)…] from the bottom up"""
    c = Vector(c)
    loft(mb, [[c + V(math.cos(k / seg * math.tau) * r, math.sin(k / seg * math.tau) * r, z) for k in range(seg)] for r, z in prof], m, col, tile, close=True, uvs=uvs)

# ================================================================ ambient occlusion, export, preview
def tier_of(o): return int(o.name[1])
def step_of(o): return int(o.name[1]) * 10 + int(o.name[3])
def gone(o, tier, stage=5):
    """pieces that give way to a later step: _x1 (from tier 2's fifth step), _u<tier><step> (from that step)"""
    if o.name.endswith('_x1'): return tier > 2 or (tier == 2 and stage >= 5)
    if '_u' in o.name and o.name.rsplit('_u', 1)[1].isdigit(): return tier * 10 + stage >= int(o.name.rsplit('_u', 1)[1])
    return False

def finish(out, ground_z=0.0, maxd=0.9, shots=(), ground_col=(0.18, 0.26, 0.12), strength=0.85):
    objs = [o for o in scene.objects if o.type == 'MESH']
    tris = {}
    for o in objs: tris[o.name[:4]] = tris.get(o.name[:4], 0) + sum(len(p.vertices) - 2 for p in o.data.polygons)
    print('objects', len(objs), 'triangles', sum(tris.values()), json.dumps(tris))
    ground = bpy.data.meshes.new('ground'); G = 60
    ground.from_pydata([(-G, -G, ground_z), (G, -G, ground_z), (G, G, ground_z), (-G, G, ground_z)], [], [(0, 1, 2, 3)])
    dirs = []
    for i in range(14):
        u = (i + 0.5) / 14; a = i * 2.399963; r = math.sqrt(u); dirs.append((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u))))
    def bvh_for(tier):
        verts, polys = [], []
        for o in objs:
            if tier_of(o) > tier or gone(o, tier): continue
            me = o.data; base = len(verts)
            verts.extend([v.co.copy() for v in me.vertices]); polys.extend([[base + i for i in p.vertices] for p in me.polygons])
        base = len(verts); verts.extend([v.co.copy() for v in ground.vertices]); polys.append([base, base + 1, base + 2, base + 3])
        return BVHTree.FromPolygons(verts, polys)
    TREE = {t: bvh_for(t) for t in (1, 2, 3)}
    for o in objs:
        me = o.data; tree = TREE[tier_of(o)]; vao = []
        for v in me.vertices:
            n = v.normal.copy()
            if n.length < 0.5: vao.append(1.0); continue
            t1 = n.orthogonal().normalized(); t2 = n.cross(t1); p = v.co + n * 0.012; occ = 0.0
            for dx, dy, dz in dirs:
                hit = tree.ray_cast(p, t1 * dx + t2 * dy + n * dz, maxd)
                if hit[0] is not None: occ += 1 - hit[3] / maxd
            vao.append(max(0.25, 1 - strength * occ / len(dirs)))
        ca = me.color_attributes['Col']; N = len(me.loops)
        cols = np.zeros(N * 4, dtype=np.float32); ca.data.foreach_get('color', cols); cols = cols.reshape(N, 4)
        vi = np.zeros(N, dtype=np.int32); me.loops.foreach_get('vertex_index', vi)
        cols[:, :3] *= np.array(vao, dtype=np.float32)[vi][:, None]
        ca.data.foreach_set('color', cols.ravel())
    for o in objs: o.select_set(True)
    path = os.path.join(ROOT, 'public', 'assets', 'models', out) if not PREVIEW else os.path.join(PREVIEW, out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=82, export_apply=False)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')
    if PREVIEW: preview(objs, ground, shots, ground_col)

def preview(objs, ground, shots, ground_col):
    """shots: (name, camera at, looking at, tier, stage)"""
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
    sun.data.energy = 3.2; sun.data.angle = 0.02; sun.rotation_euler = (math.radians(50), math.radians(10), math.radians(-35))
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    bg = world.node_tree.nodes['Background']; bg.inputs['Color'].default_value = (0.55, 0.65, 0.8, 1); bg.inputs['Strength'].default_value = 0.8
    gobj = bpy.data.objects.new('g', ground); scene.collection.objects.link(gobj)
    gm = bpy.data.materials.new('gm'); gm.use_nodes = True; gm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*ground_col, 1)
    gm.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.9
    ground.materials.append(gm)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 16; scene.cycles.device = 'CPU'; scene.cycles.use_denoising = True
    scene.render.resolution_x, scene.render.resolution_y = 960, 640
    scene.view_settings.view_transform = 'Standard'
    for name, pos, look, tier, stage, *lens in shots:
        if SHOTS and name not in SHOTS: continue
        for o in objs: o.hide_render = step_of(o) > tier * 10 + stage or gone(o, tier, stage)
        cam.data.lens = lens[0] if lens else 32
        cam.location = Vector(pos); cam.rotation_euler = (Vector(look) - cam.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(PREVIEW, name + '.png'); bpy.ops.render.render(write_still=True)
