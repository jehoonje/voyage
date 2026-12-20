# The museum by the first meeting camp (src/museum.js), and the relics the ruins hold (src/relics.js), modelled in
# Blender: run with bpy (Blender as a module):
#
#     python3 tools/museum.blend.py [--preview DIR]
#
# writes public/assets/models/museum.glb and public/assets/models/relics.glb.
#
# The museum is a small neoclassical hall in pale limestone, as such museums are really built: a raised podium, a
# flight of steps, a portico of six fluted columns with Doric capitals under an entablature and a pediment, ashlar
# walls with pilasters and a cornice, a parapet round a flat roof, and a glass lantern over the middle of the hall.
# Inside: a floor of long oak boards, walnut wainscot and warm sand plaster above, a coffered ceiling, the
# skylight's well, and the fittings the exhibits go on (src/museumLayout.js, shared with the game): plaques on
# the west wall for the fish, glass cases on the east side for the relics, frames on the back wall for the letters,
# plinths in the middle for the sea's creatures, benches and the desk where things are given.
#
# All of its measures come from src/museumLayout.js (the building's frame: y up, the door facing +z); everything is
# built in that frame and turned into Blender's z-up as it is made. Surfaces carry tileable textures (numpy, below),
# and ambient occlusion baked into vertex colours (materials end in _vc; glb.js keeps them); the hall's own
# materials end in _in_vc, which the game lights from within (the room is roofed, so the sun's shadow covers it).
#
# The relics: twelve small things in clay, bronze, gold, jade, silver, stone and bone, each its own node relic_<id>,
# standing on y = 0 at its real size.
import sys, os, math, random, json
import numpy as np
import bpy, bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
_t = open(os.path.join(ROOT, 'src', 'museumLayout.js')).read(); LAY = json.loads(_t[_t.index('{'):_t.rindex('}') + 1])
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'museum.glb')
OUT_R = os.path.join(ROOT, 'public', 'assets', 'models', 'relics.glb')
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
ONLY = sys.argv[sys.argv.index('--only') + 1] if '--only' in sys.argv else None  # museum | relics
rng = random.Random(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ================================================================ textures (numpy, tileable)
def vnoise(h, w, cy, cx, seed):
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
    h, w, _ = rgb.shape
    img = bpy.data.images.new(name, w, h, alpha=False)
    px = np.ones((h, w, 4), dtype=np.float32); px[:, :, :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px[::-1].ravel())
    img.pack()
    return img

def tex_ashlar():
    """limestone ashlar, 4 × 4 m: courses of 0.5 m, blocks of 0.8–1.7 m, each its own tone; fine grain and pores, the
    arrises a little darker and chipped here and there, thin mortar joints, faint rain streaks"""
    N = 1024; px = N / 4.0
    rs = np.random.RandomState(11)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    row = (yy // (0.5 * px)).astype(int)
    col = np.zeros((N, N, 3)); edge = np.full((N, N), 9.0); bid = np.zeros((N, N), int)
    base = srgb('d8ceb9')
    for r in range(8):
        cuts = [0.0]
        while cuts[-1] < 4.0 - 0.8:
            cuts.append(cuts[-1] + rs.uniform(0.8, 1.7))
        cuts[-1] = 4.0 if 4.0 - cuts[-1] < 0.8 else cuts[-1]
        if cuts[-1] < 4.0: cuts.append(4.0)
        off = rs.uniform(0, 4.0)
        m = row == r
        y0 = r * 0.5 * px; y1 = (r + 1) * 0.5 * px
        xm = ((xx[m] / px - off) % 4.0)
        k = np.searchsorted(cuts, xm, side='right') - 1
        k = np.clip(k, 0, len(cuts) - 2)
        lo = np.array(cuts)[k]; hi = np.array(cuts)[k + 1]
        dx = np.minimum(xm - lo, hi - xm) * px
        dy = np.minimum(yy[m] - y0, y1 - yy[m])
        edge[m] = np.minimum(dx, dy)
        tones = rs.uniform(0.92, 1.05, len(cuts)); warm = rs.uniform(-0.025, 0.025, len(cuts))
        t = tones[k]; w = warm[k]
        col[m] = base[None, :] * t[:, None] * np.stack([1 + w, np.ones_like(w), 1 - w * 1.4], 1)
        bid[m] = r * 31 + k
    grain = fbm(N, N, 64, 64, 3, 13)
    col *= (0.9 + 0.2 * grain)[..., None]
    col *= (0.94 + 0.12 * fbm(N, N, 8, 8, 3, 17))[..., None]
    pores = vnoise(N, N, 300, 300, 19) > 0.93
    col[pores] *= 0.82
    # arrises: a soft darkening over the last 2 cm, and chips
    ar = np.clip(edge / (0.025 * px), 0, 1)
    col *= (0.86 + 0.14 * ar)[..., None]
    chip = (fbm(N, N, 40, 40, 2, 23) > 0.67) & (edge < 0.05 * px)
    col[chip] *= 0.8
    joint = edge < 0.0055 * px
    col[joint] = srgb('a89d88') * (0.72 + 0.2 * grain[joint])[:, None]
    # rain streaks: long faint drips
    st = fbm(N, N, 3, 48, 2, 29)
    col *= (1 - 0.1 * np.clip((st - 0.55) / 0.3, 0, 1))[..., None]
    return to_image('ashlar', col)

def tex_lime():
    """smooth limestone (columns, cornices, steps), 2 m"""
    N = 512
    col = srgb('dcd3bf') * (0.9 + 0.18 * fbm(N, N, 48, 48, 3, 31))[..., None]
    col *= (0.95 + 0.1 * fbm(N, N, 6, 6, 3, 33))[..., None]
    pores = vnoise(N, N, 160, 160, 35) > 0.94
    col[pores] *= 0.84
    st = fbm(N, N, 2, 30, 2, 37)
    col *= (1 - 0.08 * np.clip((st - 0.55) / 0.3, 0, 1))[..., None]
    return to_image('lime', col)

def veins(N, seed, freq, warp, width):
    yy, xx = np.mgrid[0:N, 0:N] / N
    f = fbm(N, N, 6, 6, 4, seed)
    v = np.abs(np.sin((xx * 0.8 + yy * 0.6) * freq * math.pi + f * warp))
    return np.exp(-(v / width) ** 2)

def tex_oak():
    """the hall's floor, 4 × 4 m: long boards of oak, 20 cm wide, in honey and amber tones, their grain running along
    them, the ends staggered, hairline joints, a soft oiled sheen worn a little paler down the middle of each board"""
    N = 1024; px = N / 4.0
    rs = np.random.RandomState(211)
    yy, xx = np.mgrid[0:N, 0:N].astype(float)
    col = np.zeros((N, N, 3)); edge = np.full((N, N), 99.0)
    base = srgb('a98a66')
    nb = 20; bw = 4.0 / nb
    grain = fbm(N, N, 6, 160, 3, 213)  # long streaks along v (rows of the image = along the board)
    fine = fbm(N, N, 32, 400, 2, 215)
    for b in range(nb):
        m = (xx >= b * bw * px) & (xx < (b + 1) * bw * px)
        cuts = [0.0]
        while cuts[-1] < 4.0 - 1.0: cuts.append(cuts[-1] + rs.uniform(1.0, 2.4))
        if 4.0 - cuts[-1] < 0.6: cuts[-1] = 4.0
        else: cuts.append(4.0)
        off = rs.uniform(0, 4.0)
        ym = ((yy[m] / px + off) % 4.0)
        k = np.clip(np.searchsorted(cuts, ym, side='right') - 1, 0, len(cuts) - 2)
        tone = rs.uniform(0.88, 1.08, len(cuts)); warm = rs.uniform(-0.035, 0.035, len(cuts))
        t, w = tone[k], warm[k]
        col[m] = base[None, :] * t[:, None] * np.stack([1 + w * 0.6, 1 + w * 0.1, 1 - w], 1)
        dy = np.minimum(ym - np.array(cuts)[k], np.array(cuts)[k + 1] - ym) * px
        dx = np.minimum(xx[m] - b * bw * px, (b + 1) * bw * px - xx[m])
        edge[m] = np.minimum(dx, dy)
        # worn paler down the middle of each board
        col[m] *= (1 + 0.05 * np.exp(-((xx[m] - (b + 0.5) * bw * px) / (bw * px * 0.3)) ** 2))[:, None]
    col *= (0.82 + 0.3 * grain)[..., None]
    col *= (0.93 + 0.12 * fine)[..., None]
    knots = vnoise(N, N, 40, 40, 217) > 0.985
    col[knots] *= 0.72
    col[edge < 1.3] = srgb('4a3020')
    col *= (0.9 + 0.1 * np.clip(edge / 4, 0, 1))[..., None]
    return to_image('oak', col)

def tex_plaster():
    N = 512
    col = srgb('e7d6bb') * (0.94 + 0.09 * fbm(N, N, 10, 10, 4, 61))[..., None]  # (a warm sand, as a national museum's galleries)
    return to_image('plaster', col)

def tex_walnut():
    """walnut panelling, 1.5 m: grain along v"""
    N = 512
    yy, xx = np.mgrid[0:N, 0:N] / N
    f = fbm(N, N, 4, 40, 3, 71)
    rings = 0.5 + 0.5 * np.sin((xx * 38 + f * 5) * math.pi)
    col = srgb('5a3a24') * (0.75 + 0.3 * rings)[..., None] * (0.9 + 0.15 * fbm(N, N, 64, 4, 2, 73))[..., None]
    return to_image('walnut', col)

def tex_metal(name, hexc, patina=None, seed=81, N=256):
    col = srgb(hexc) * (0.85 + 0.25 * fbm(N, N, 16, 16, 3, seed))[..., None]
    if patina:
        p = np.clip((fbm(N, N, 8, 8, 4, seed + 3) - 0.55) / 0.2, 0, 1)
        col = col * (1 - p[..., None]) + srgb(patina)[None, None, :] * p[..., None] * (0.8 + 0.3 * fbm(N, N, 32, 32, 2, seed + 5))[..., None]
    return to_image(name, col)

def tex_copper():
    """the lantern's roof: copper gone to verdigris, darker where water runs"""
    N = 512
    col = srgb('6aa58e') * (0.85 + 0.25 * fbm(N, N, 16, 16, 3, 91))[..., None]
    st = fbm(N, N, 2, 40, 2, 93)
    col *= (1 - 0.25 * np.clip((st - 0.5) / 0.3, 0, 1))[..., None]
    brown = np.clip((fbm(N, N, 8, 8, 3, 95) - 0.62) / 0.15, 0, 1)
    col = col * (1 - brown[..., None] * 0.6) + srgb('7a4b2c')[None, None, :] * brown[..., None] * 0.6
    return to_image('copper', col)

def tex_zinc():
    N = 512
    yy, xx = np.mgrid[0:N, 0:N] / N
    col = srgb('8e9496') * (0.9 + 0.15 * fbm(N, N, 12, 12, 3, 101))[..., None]
    seam = np.abs(((xx * 8) % 1) - 0.5) > 0.47
    col[seam] *= 1.15
    return to_image('zinc', col)

def tex_glass_out():
    N = 128
    yy, xx = np.mgrid[0:N, 0:N] / N
    col = srgb('2a3b46') * (0.75 + 0.5 * (1 - yy))[..., None]
    col += np.exp(-((xx - yy * 0.5 - 0.3) / 0.07) ** 2)[..., None] * srgb('a9c0cc') * 0.5
    return to_image('glassOut', col)

def tex_glass_in():
    N = 128
    yy, xx = np.mgrid[0:N, 0:N] / N
    col = srgb('dbe9f2') * (0.9 + 0.1 * yy)[..., None]
    return to_image('glassIn', col)

def tex_terracotta():
    """the amphora: red clay, a black band round its belly with a meander, bands at the neck and foot (u round, v up)"""
    W, H = 512, 512
    vv, uu = np.mgrid[0:H, 0:W].astype(float); vv /= H; uu /= W
    col = srgb('b9643a') * (0.85 + 0.25 * fbm(H, W, 16, 16, 3, 111))[..., None]
    blk = srgb('26201c') * (0.9 + 0.2 * fbm(H, W, 32, 32, 2, 113))[..., None]
    band = (vv > 0.42) & (vv < 0.62)
    # the meander inside the band: a Greek key in light clay
    gu = (uu * 16) % 1; gv = (vv - 0.42) / 0.2
    key = ((gv > 0.15) & (gv < 0.25)) | ((gv > 0.75) & (gv < 0.85) & (gu > 0.15)) | ((gu > 0.1) & (gu < 0.2) & (gv > 0.15) & (gv < 0.85)) \
        | ((gu > 0.8) & (gu < 0.9) & (gv > 0.35) & (gv < 0.85)) | ((gv > 0.35) & (gv < 0.45) & (gu > 0.4) & (gu < 0.9)) | ((gu > 0.4) & (gu < 0.5) & (gv > 0.35) & (gv < 0.65))
    m = band & ~key
    col[m] = blk[m]
    for a, b in ((0.86, 0.9), (0.12, 0.16), (0.68, 0.7), (0.36, 0.38)):
        mm = (vv > a) & (vv < b); col[mm] = blk[mm]
    wear = fbm(H, W, 24, 24, 3, 117) > 0.7
    col[wear] = col[wear] * 0.6 + srgb('c98a64') * 0.4
    return to_image('terracotta', col)

def tex_tablet():
    """a stone tablet's face: carved runes in rows (dark grooves, lit lower lips)"""
    N = 512
    rs = np.random.RandomState(121)
    col = srgb('8b867c') * (0.85 + 0.25 * fbm(N, N, 24, 24, 3, 123))[..., None]
    img = np.zeros((N, N))
    for r in range(6):
        y = 60 + r * 72
        x = 50
        while x < N - 70:
            # a rune: two or three strokes
            for _ in range(rs.randint(2, 4)):
                x0, y0 = x + rs.randint(0, 30), y + rs.randint(0, 40)
                x1, y1 = x + rs.randint(0, 30), y + rs.randint(10, 50)
                n = 40
                for t in np.linspace(0, 1, n):
                    px, py = int(x0 + (x1 - x0) * t), int(y0 + (y1 - y0) * t)
                    img[max(0, py - 3):py + 3, max(0, px - 3):px + 3] = 1
            x += 52
    col[img > 0] *= 0.45
    lip = np.roll(img, 4, axis=0) - img > 0
    col[lip] *= 1.25
    return to_image('tablet', col)

def tex_bone():
    N = 256
    col = srgb('e2d6b8') * (0.85 + 0.2 * fbm(N, N, 32, 8, 3, 131))[..., None]
    crack = veins(N, 133, 5, 12, 0.03)
    col *= (1 - 0.35 * crack)[..., None]
    return to_image('bone', col)

def tex_jade():
    N = 256
    f = fbm(N, N, 8, 8, 4, 141)
    col = srgb('4f8f63') * (0.7 + 0.6 * f)[..., None]
    col += (veins(N, 143, 4, 8, 0.08) * 0.25)[..., None] * srgb('cfe6cf')
    return to_image('jade', col)

def tex_stone_dark():
    N = 256
    return to_image('stoneDark', srgb('77726a') * (0.8 + 0.35 * fbm(N, N, 24, 24, 3, 151))[..., None])

def tex_felt():
    N = 128
    return to_image('felt', srgb('2f3b33') * (0.9 + 0.15 * fbm(N, N, 32, 32, 2, 161))[..., None])

def tex_velvet():
    N = 128
    return to_image('velvet', srgb('7b1d22') * (0.85 + 0.25 * fbm(N, N, 16, 16, 2, 171))[..., None])

# ================================================================ materials
def mat(name, img=None, color=(1, 1, 1), vc=True, rough=0.8):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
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
    m.use_backface_culling = True
    return m

# (name: material, texture size in metres for the box projection)
MATS = {}
FLAT = {}  # material name → its colour, for the ones with no texture (it goes into the vertex colours, with the AO)
def defmat(key, name, img=None, color=(1, 1, 1), tile=1.0, vc=True):
    MATS[key] = (mat(name, img, color, vc), tile)
    if img is None and vc: FLAT[name] = tuple(c ** 2.2 for c in color)

def museum_materials():
    A, LI, OK, PL, WA = tex_ashlar(), tex_lime(), tex_oak(), tex_plaster(), tex_walnut()
    BR = tex_metal('brass', 'b8923f', None, 83); BZ = tex_metal('bronzeDoor', '8a6a40', None, 85)
    CU, ZN, GO, GI = tex_copper(), tex_zinc(), tex_glass_out(), tex_glass_in()
    FE, VE = tex_felt(), tex_velvet()
    defmat('ashlar', 'ashlar_vc', A, tile=4.0)
    defmat('lime', 'lime_vc', LI, tile=2.0)
    defmat('limeIn', 'lime_in_vc', LI, tile=2.0)
    defmat('oak', 'oak_in_vc', OK, tile=4.0)
    defmat('plaster', 'plaster_in_vc', PL, tile=3.0)
    defmat('walnut', 'walnut_in_vc', WA, tile=1.5)
    defmat('walnutOut', 'walnut_vc', WA, tile=1.5)
    defmat('brass', 'brass_in_vc', BR, tile=0.6)
    defmat('bronze', 'bronze_in_vc', BZ, tile=1.5)  # (the doors stand open into the hall: lit with it)
    defmat('copper', 'copper_vc', CU, tile=3.0)
    defmat('zinc', 'zinc_vc', ZN, tile=4.0)
    defmat('glassOut', 'glass_out', GO, tile=2.0, vc=False)
    defmat('glassIn', 'glass_in', GI, tile=2.0, vc=False)
    defmat('iron', 'iron_in_vc', None, (0.17, 0.16, 0.15))
    defmat('ironOut', 'iron_vc', None, (0.17, 0.16, 0.15))
    defmat('felt', 'felt_in_vc', FE, tile=0.5)
    defmat('velvet', 'velvet_in_vc', VE, tile=0.6)
    defmat('case', 'caseglass_in', None, (0.75, 0.85, 0.88), vc=False)
    defmat('paper', 'paper_in_vc', None, (0.93, 0.9, 0.82))

# ================================================================ geometry, in the building's frame (y up, door +z)
TO_B = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))  # (x, y, z) here → Blender's (x, -z, y)

class Mesh:
    """faces with a material each; built in the building's frame, made into an object at the end"""
    def __init__(s): s.v = []; s.f = []; s.m = []; s.sm = []
    def take(s, bm, m, smooth=False):
        bm.verts.index_update(); base = len(s.v)
        s.v.extend([tuple(v.co) for v in bm.verts])
        for f in bm.faces:
            s.f.append([base + v.index for v in f.verts]); s.m.append(m); s.sm.append(smooth)
        bm.free()

def bm_box(c, size, bevel=0.0, seg=1):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0] + c[0], v.co.y * size[1] + c[1], v.co.z * size[2] + c[2]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges) + list(bm.verts), offset=bevel, segments=seg, affect='EDGES', profile=0.5)
    return bm

def bm_lathe(profile, seg=24, c=(0, 0, 0), cap_bottom=True, cap_top=True, axis='y', a0=0.0):
    """a turned solid: profile [(r, h)] from the bottom up, round the y axis (or 'z')"""
    bm = bmesh.new(); rings = []
    for r, h in profile:
        ring = []
        for j in range(seg):
            a = a0 + j / seg * 2 * math.pi
            x, z = math.cos(a) * r, math.sin(a) * r
            p = (x, h, z) if axis == 'y' else (x, z, h)
            ring.append(bm.verts.new((p[0] + c[0], p[1] + c[1], p[2] + c[2])))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for j in range(seg):
            a, b = rings[i][j], rings[i][(j + 1) % seg]; cc, d = rings[i + 1][(j + 1) % seg], rings[i + 1][j]
            try: bm.faces.new((a, d, cc, b) if axis == 'y' else (a, b, cc, d))
            except ValueError: pass
    if cap_bottom and profile[0][0] > 1e-5:
        try: bm.faces.new(rings[0] if axis == 'y' else rings[0][::-1])
        except ValueError: pass
    if cap_top and profile[-1][0] > 1e-5:
        try: bm.faces.new(rings[-1][::-1] if axis == 'y' else rings[-1])
        except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def bm_prism(poly, z0, z1):
    """a polygon in (x, y) extruded along z from z0 to z1"""
    bm = bmesh.new()
    a = [bm.verts.new((x, y, z0)) for x, y in poly]; b = [bm.verts.new((x, y, z1)) for x, y in poly]
    n = len(poly)
    bm.faces.new(a[::-1]); bm.faces.new(b)
    for i in range(n):
        bm.faces.new((a[i], a[(i + 1) % n], b[(i + 1) % n], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm

def bm_transform(bm, M):
    for v in bm.verts: v.co = M @ v.co
    if M.to_3x3().determinant() < 0: bmesh.ops.reverse_faces(bm, faces=bm.faces[:])
    return bm

def box(me, c, size, m, bevel=0.0, seg=1):
    me.take(bm_box(c, size, bevel, seg), m)

def make_object(name, me, subdiv=None):
    """the mesh into Blender (z up), long faces cut so the baked shading has vertices to live on, box-projected UVs"""
    keys = sorted(set(me.m), key=list(MATS).index)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(TO_B @ Vector(v)) for v in me.v], [], me.f)
    for k in keys: mesh.materials.append(MATS[k][0])
    mesh.polygons.foreach_set('material_index', [keys.index(k) for k in me.m])
    mesh.polygons.foreach_set('use_smooth', me.sm)
    mesh.update()
    bm = bmesh.new(); bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    if subdiv:
        for _ in range(7):
            long = [e for e in bm.edges if e.calc_length() > subdiv]
            if not long: break
            bmesh.ops.subdivide_edges(bm, edges=long, cuts=1, use_grid_fill=True)
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        t = MATS[keys[f.material_index]][1]; n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
        for l in f.loops:
            p = l.vert.co
            if ax == 2: u, v = p.x, p.y * (1 if n.z > 0 else -1)
            elif ax == 0: u, v = p.y * (1 if n.x > 0 else -1), p.z
            else: u, v = p.x * (-1 if n.y > 0 else 1), p.z
            l[uvl].uv = (u / t, v / t)
    bm.to_mesh(mesh); bm.free(); mesh.update()
    o = bpy.data.objects.new(name, mesh); scene.collection.objects.link(o)
    return o

# ---------------------------------------------------------------- the museum
L = LAY
FL = L['floor']; H = L['hall']; W = L['walls']; PO = L['podium']; ST = L['steps']; DR = L['door']; CO = L['columns']; SK = L['skylight']

def column(me, x, z, y0, y1, r):
    """a fluted Doric column with entasis, a plain base and a cushion capital with its abacus"""
    flutes = 20; seg = flutes * 2
    bm = bmesh.new(); rings = []
    n = 14
    for i in range(n + 1):
        t = i / n; h = y0 + 0.32 + t * (y1 - y0 - 0.32 - 0.62)
        rr = r * (1 - 0.13 * t + 0.035 * math.sin(t * math.pi))  # entasis: a slight swell, a narrower top
        ring = []
        for j in range(seg):
            a = j / seg * 2 * math.pi
            k = 1 - (0.055 if j % 2 else 0.0)  # the arrises and the hollows between
            ring.append(bm.verts.new((x + math.cos(a) * rr * k, h, z + math.sin(a) * rr * k)))
        rings.append(ring)
    for i in range(n):
        for j in range(seg):
            a, b = rings[i][j], rings[i][(j + 1) % seg]; cc, d = rings[i + 1][(j + 1) % seg], rings[i + 1][j]
            bm.faces.new((a, d, cc, b))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me.take(bm, 'lime', smooth=False)
    # base (a plinth and a torus) and capital (echinus and abacus)
    me.take(bm_box((x, y0 + 0.11, z), (r * 2.6, 0.22, r * 2.6), 0.02), 'lime')
    me.take(bm_lathe([(r * 1.22, y0 + 0.22), (r * 1.16, y0 + 0.28), (r * 1.06, y0 + 0.32), (r * 1.0, y0 + 0.33)], 40, (x, 0, z)), 'lime', True)
    top = y1 - 0.62
    me.take(bm_lathe([(r * 0.87, top), (r * 0.9, top + 0.06), (r * 0.86, top + 0.1), (r * 0.9, top + 0.14), (r * 1.3, top + 0.36), (r * 1.33, top + 0.4)], 40, (x, 0, z), cap_top=True), 'lime', True)
    me.take(bm_box((x, y1 - 0.11, z), (r * 2.9, 0.22, r * 2.9), 0.015), 'lime')

def ashlar_wall(me, x0, x1, z0, z1, y0, y1, holes=()):
    """a wall box from (x0, z0) to (x1, z1), with door holes [(a, b, top)] along its length (x for a wall along x)"""
    along_x = (x1 - x0) > (z1 - z0)
    a0, a1 = (x0, x1) if along_x else (z0, z1)
    cuts = [a0]; tops = []
    for a, b, top in sorted(holes):
        cuts += [a, b]; tops.append(top)
    cuts.append(a1)
    for i in range(0, len(cuts), 2):
        s, e = cuts[i], cuts[i + 1]
        if e - s < 1e-3: continue
        if along_x: box(me, ((s + e) / 2, (y0 + y1) / 2, (z0 + z1) / 2), (e - s, y1 - y0, z1 - z0), 'ashlar')
        else: box(me, ((x0 + x1) / 2, (y0 + y1) / 2, (s + e) / 2), (x1 - x0, y1 - y0, e - s), 'ashlar')
    for k, top in enumerate(tops):  # over each hole: the wall above it
        s, e = cuts[1 + 2 * k], cuts[2 + 2 * k]
        if along_x: box(me, ((s + e) / 2, (top + y1) / 2, (z0 + z1) / 2), (e - s, y1 - top, z1 - z0), 'ashlar')
        else: box(me, ((x0 + x1) / 2, (top + y1) / 2, (s + e) / 2), (x1 - x0, y1 - top, e - s), 'ashlar')

def ring(me, y0, h, out, m, bevel=0.02, inner=None, gap=None):
    """a band round the hall at y0..y0+h: from the hall's inside (or `inner`) out to out past the walls' faces"""
    ix0, ix1, iz0, iz1 = inner or (H['x0'], H['x1'], H['z0'], H['z1'])
    ox0, ox1, oz0, oz1 = W['x0'] - out, W['x1'] + out, W['z0'] - out, W['z1'] + out
    yc = y0 + h / 2
    box(me, ((ox0 + ox1) / 2, yc, (oz0 + iz0) / 2), (ox1 - ox0, h, iz0 - oz0), m, bevel)
    if gap:  # (the front band parted for the door)
        for (a, b) in ((ox0, gap[0]), (gap[1], ox1)):
            box(me, ((a + b) / 2, yc, (iz1 + oz1) / 2), (b - a, h, oz1 - iz1), m, bevel)
    else:
        box(me, ((ox0 + ox1) / 2, yc, (iz1 + oz1) / 2), (ox1 - ox0, h, oz1 - iz1), m, bevel)
    box(me, ((ox0 + ix0) / 2, yc, (iz0 + iz1) / 2), (ix0 - ox0, h, iz1 - iz0), m, bevel)
    box(me, ((ix1 + ox1) / 2, yc, (iz0 + iz1) / 2), (ox1 - ix1, h, iz1 - iz0), m, bevel)

def build_shell():
    me = Mesh()
    # the podium: dressed stone, a moulded top edge, its skirt well down into the ground
    box(me, ((PO['x0'] + PO['x1']) / 2, (FL - 4) / 2, (PO['z0'] + PO['z1']) / 2), (PO['x1'] - PO['x0'], FL + 4, PO['z1'] - PO['z0']), 'ashlar')
    box(me, ((PO['x0'] + PO['x1']) / 2, FL - 0.075, (PO['z0'] + PO['z1']) / 2), (PO['x1'] - PO['x0'] + 0.16, 0.13, PO['z1'] - PO['z0'] + 0.16), 'lime', 0.03)
    # the steps, with their cheeks
    n = ST['n']; rise = FL / n; run = (ST['z1'] - ST['z0']) / n
    for i in range(n):
        top = rise * (i + 1); zf = ST['z1'] - run * i
        box(me, (0, (top - 3) / 2, (ST['z0'] + zf) / 2 + 0.0), (ST['x1'] - ST['x0'], top + 3, zf - ST['z0'] + 0.02), 'lime', 0.015)
    for sx in (ST['x0'] - 0.45, ST['x1'] + 0.45):
        q = bm_prism([(ST['z0'] - 0.01, -3), (ST['z1'] + 0.05, -3), (ST['z1'] + 0.05, 0.2), (ST['z0'] - 0.01, FL + 0.55)], sx - 0.45, sx + 0.45)
        bm_transform(q, Matrix(((0, 0, 1), (0, 1, 0), (1, 0, 0))))  # (z, y, x) → (x, y, z)
        me.take(q, 'lime')
    # the walls (ashlar), the door in the front
    t = W['z1'] - H['z1']
    ashlar_wall(me, W['x0'], W['x1'], W['z1'] - t, W['z1'], FL, W['top'], [(DR['x0'], DR['x1'], FL + DR['top'])])
    ashlar_wall(me, W['x0'], W['x1'], W['z0'], H['z0'], FL, W['top'])
    ashlar_wall(me, W['x0'], H['x0'], H['z0'], H['z1'], FL, W['top'])
    ashlar_wall(me, H['x1'], W['x1'], H['z0'], H['z1'], FL, W['top'])
    # a plinth course at the foot of the walls, pilasters, the frieze course and the cornice
    ring(me, FL, 0.5, 0.12, 'lime', gap=(DR['x0'] - 0.2, DR['x1'] + 0.2))  # (round the walls only: the hall's floor is its own; parted for the door)
    for x in np.linspace(W['x0'] + 0.5, W['x1'] - 0.5, 9):  # the long sides' pilasters (back wall too)
        if abs(x) < 3: continue
        for z in (W['z0'] - 0.1,):
            box(me, (x, (FL + W['top']) / 2, z), (0.8, W['top'] - FL, 0.24), 'lime', 0.02)
    for z in np.linspace(W['z0'] + 0.5, W['z1'] - 0.5, 6):
        for x in (W['x0'] - 0.1, W['x1'] + 0.1):
            box(me, (x, (FL + W['top']) / 2, z), (0.24, W['top'] - FL, 0.8), 'lime', 0.02)
    for x in (W['x0'] + 0.55, W['x1'] - 0.55):  # the front's corner pilasters, beside the portico
        box(me, (x, (FL + W['top']) / 2, W['z1'] + 0.1), (0.9, W['top'] - FL, 0.24), 'lime', 0.02)
    # blind arches on the sides: recessed panels with a keystone, between the pilasters
    for z in (np.linspace(W['z0'] + 0.5, W['z1'] - 0.5, 6)[:-1] + (W['z1'] - W['z0'] - 1) / 10):
        for x, s in ((W['x0'] - 0.04, -1), (W['x1'] + 0.04, 1)):
            box(me, (x, FL + 3.4, z), (0.1, 4.2, 1.6), 'lime', 0.01)
            box(me, (x + s * 0.05, FL + 5.55, z), (0.12, 0.5, 0.42), 'lime', 0.01)
    # entablature: architrave, frieze with triglyphs, cornice — round the whole hall
    y = W['top']
    for (yy, hh, grow, m) in ((y - 1.3, 0.55, 0.3, 'lime'), (y - 0.75, 0.55, 0.28, 'lime'), (y - 0.18, 0.2, 0.55, 'lime'), (y + 0.02, 0.2, 0.72, 'lime')):
        ring(me, yy, hh, grow / 2, m)  # (a ring: the hall's ceiling, under it, is the room's own)
    # triglyphs on the frieze (front and back): grooved blocks
    for zf, s in ((W['z1'] + 0.16, 1), (W['z0'] - 0.16, -1)):
        for x in np.arange(W['x0'] + 0.6, W['x1'] - 0.4, 1.2):
            box(me, (x, y - 0.47, zf), (0.42, 0.5, 0.06), 'lime', 0.01)
    # the parapet round the roof, balustered over the cornice
    py = y + 0.22
    for (cx, cz, sx, sz) in ((0, W['z1'] - 0.1, W['x1'] - W['x0'] + 0.4, 0.3), (0, W['z0'] + 0.1, W['x1'] - W['x0'] + 0.4, 0.3),
                             (W['x0'] + 0.1, (W['z0'] + W['z1']) / 2, 0.3, W['z1'] - W['z0'] + 0.4), (W['x1'] - 0.1, (W['z0'] + W['z1']) / 2, 0.3, W['z1'] - W['z0'] + 0.4)):
        box(me, (cx, py + 0.1, cz), (sx, 0.2, sz), 'lime', 0.02)
        box(me, (cx, py + 0.95, cz), (sx + 0.06, 0.16, sz + 0.06), 'lime', 0.02)
        L_ = max(sx, sz); n = int(L_ / 0.32)
        for i in range(n):
            u = -L_ / 2 + (i + 0.5) * L_ / n
            bx, bz = (cx + u, cz) if sx > sz else (cx, cz + u)
            me.take(bm_lathe([(0.07, py + 0.2), (0.1, py + 0.34), (0.055, py + 0.56), (0.09, py + 0.74), (0.06, py + 0.87)], 6, (bx, 0, bz), cap_bottom=False, cap_top=False), 'lime', True)
    # the roof deck (zinc) and the skylight's lantern: a low wall, glass sides, a hipped glass roof on iron ribs
    lx0, lx1, lz0, lz1 = SK['x0'] - 0.3, SK['x1'] + 0.3, SK['z0'] - 0.3, SK['z1'] + 0.3
    rx0, rx1, rz0, rz1 = W['x0'] + 0.2, W['x1'] - 0.2, W['z0'] + 0.2, W['z1'] - 0.2  # (the deck, open over the skylight's well)
    for (a, b, c, d) in ((rx0, rx1, rz0, lz0), (rx0, rx1, lz1, rz1), (rx0, lx0, lz0, lz1), (lx1, rx1, lz0, lz1)):
        box(me, ((a + b) / 2, y + 0.2, (c + d) / 2), (b - a, 0.12, d - c), 'zinc')
    for (cx, cz, sx, sz) in (((lx0 + lx1) / 2, lz1, lx1 - lx0, 0.3), ((lx0 + lx1) / 2, lz0, lx1 - lx0, 0.3), (lx0, (lz0 + lz1) / 2, 0.3, lz1 - lz0), (lx1, (lz0 + lz1) / 2, 0.3, lz1 - lz0)):
        box(me, (cx, y + 0.55, cz), (sx, 0.7, sz), 'lime', 0.02)
    return me

def build_portico():
    me = Mesh()
    top = W['top'] - 1.3  # the columns carry the architrave
    for x in CO['x']:
        column(me, x, CO['z'], FL, top, CO['r'])
    zf = CO['z'] + CO['r'] * 1.6; zb = W['z1']
    xa, xb = CO['x'][0] - 1.0, CO['x'][-1] + 1.0
    # the entablature over the columns, out to the walls
    box(me, (0, top + 0.275, (zf + zb) / 2), (xb - xa, 0.55, zf - zb), 'lime', 0.02)
    box(me, (0, top + 0.825, (zf + zb) / 2), (xb - xa - 0.04, 0.55, zf - zb - 0.04), 'lime', 0.02)
    for x in np.arange(xa + 0.6, xb - 0.4, 1.2):
        box(me, (x, top + 0.83, zf + 0.02), (0.42, 0.5, 0.06), 'lime', 0.01)
        for g in (-0.1, 0.1):  # the triglyph's grooves
            box(me, (x + g, top + 0.83, zf + 0.055), (0.04, 0.44, 0.02), 'ashlar')
    box(me, (0, top + 1.2, (zf + zb) / 2), (xb - xa + 0.5, 0.22, zf - zb + 0.5), 'lime', 0.03)
    # the pediment: a triangle of ashlar with its raking cornices
    py0 = top + 1.31; ph = 2.4
    tri = [(xa - 0.1, py0), (xb + 0.1, py0), (0, py0 + ph)]
    me.take(bm_prism([(p[0], p[1]) for p in tri], zb, zf - 0.25), 'ashlar')
    half = (xb - xa) / 2 + 0.35; sl = math.atan2(ph, half); ln = math.hypot(half, ph)
    for s in (-1, 1):
        q = bm_box((0, 0, 0), (ln + 0.3, 0.26, zf - zb + 0.55), 0.03)
        bm_transform(q, Matrix.Rotation(-s * sl, 3, 'Z'))
        for v in q.verts: v.co += Vector((s * half / 2, py0 + ph / 2 + 0.12, (zf + zb) / 2))
        me.take(q, 'lime')
    # the roof over the portico: two slopes of zinc from the raking cornices back over the hall, hidden there by the parapet
    for s_ in (-1, 1):
        q = bm_box((0, 0, 0), (ln + 0.1, 0.1, zf - zb + 3.6))
        bm_transform(q, Matrix.Rotation(-s_ * sl, 3, 'Z'))
        for v in q.verts: v.co += Vector((s_ * half / 2, py0 + ph / 2 + 0.05, (zf + zb) / 2 - 1.6))
        me.take(q, 'zinc')
    # the back of the gable, where the slopes end over the hall
    me.take(bm_prism([(xa - 0.1, py0 - 0.05), (xb + 0.1, py0 - 0.05), (0, py0 + ph)], zb - 3.45, zb - 3.2), 'ashlar')
    # the ceiling of the porch: coffered stone
    box(me, (0, top - 0.04, (zf + zb) / 2), (xb - xa - 0.2, 0.08, zf - zb - 0.2), 'lime')
    # the doors: two bronze-clad leaves swung in against the reveal, a fanlight frame over them
    dz = W['z1'] - 0.6
    for s in (-1, 1):
        q = bm_box((0, 0, 0), (1.6, DR['top'] - 0.05, 0.12), 0.01)
        bm_transform(q, Matrix.Rotation(s * math.radians(-82), 3, 'Y'))
        for v in q.verts: v.co += Vector((s * (DR['x1'] - 0.06) + s * 0.0, FL + DR['top'] / 2, dz - 0.75))
        me.take(q, 'bronze')
        for k in range(3):  # panel mouldings
            q = bm_box((0, 0, 0), (1.2, 1.1, 0.03), 0.005)
            bm_transform(q, Matrix.Rotation(s * math.radians(-82), 3, 'Y'))
            for v in q.verts: v.co += Vector((s * (DR['x1'] - 0.06) + s * 0.07, FL + 0.9 + k * 1.45, dz - 0.72))
            me.take(q, 'bronze')
    box(me, (0, FL + DR['top'] + 0.18, W['z1'] + 0.06), (DR['x1'] - DR['x0'] + 0.8, 0.36, 0.14), 'lime', 0.02)  # the lintel
    for x in (DR['x0'] - 0.2, DR['x1'] + 0.2):  # its jambs
        box(me, (x, FL + DR['top'] / 2, W['z1'] + 0.06), (0.4, DR['top'], 0.14), 'lime', 0.02)
    return me

def build_inside():
    me = Mesh()
    x0, x1, z0, z1 = H['x0'], H['x1'], H['z0'], H['z1']
    # the floor: long oak boards
    box(me, ((x0 + x1) / 2, FL - 0.04, (z0 + z1) / 2), (x1 - x0, 0.1, z1 - z0), 'oak')  # (oak boards; a centimetre over the podium's top: never the two in one plane)
    # the threshold through the door
    box(me, (0, FL - 0.035, (H['z1'] + W['z1']) / 2), (DR['x1'] - DR['x0'] + 0.02, 0.1, W['z1'] - H['z1'] + 0.02), 'limeIn')
    # wainscot (walnut panels with rails) on every wall, a picture rail, the cornice under the ceiling
    wy = 1.25
    def along(xa, xb, za, zb, inward):
        Lx = xb - xa; Lz = zb - za
        if Lx > Lz:  # along x at z = za (=zb)
            box(me, ((xa + xb) / 2, FL + wy / 2, za + inward * 0.03), (Lx, wy, 0.06), 'walnut')
            box(me, ((xa + xb) / 2, FL + 0.08, za + inward * 0.06), (Lx, 0.16, 0.05), 'walnut')
            box(me, ((xa + xb) / 2, FL + wy, za + inward * 0.065), (Lx, 0.07, 0.07), 'walnut', 0.01)
            for x in np.arange(xa + 0.7, xb - 0.3, 1.1):
                box(me, (x, FL + wy * 0.55, za + inward * 0.065), (0.06, wy * 0.8, 0.02), 'walnut')
            box(me, ((xa + xb) / 2, H['ceiling'] - 1.9, za + inward * 0.02), (Lx, 0.06, 0.04), 'walnut')
            box(me, ((xa + xb) / 2, H['ceiling'] - 0.15, za + inward * 0.12), (Lx, 0.3, 0.24), 'limeIn', 0.02)
        else:
            box(me, (xa + inward * 0.03, FL + wy / 2, (za + zb) / 2), (0.06, wy, Lz), 'walnut')
            box(me, (xa + inward * 0.06, FL + 0.08, (za + zb) / 2), (0.05, 0.16, Lz), 'walnut')
            box(me, (xa + inward * 0.065, FL + wy, (za + zb) / 2), (0.07, 0.07, Lz), 'walnut', 0.01)
            for z in np.arange(za + 0.7, zb - 0.3, 1.1):
                box(me, (xa + inward * 0.065, FL + wy * 0.55, z), (0.02, wy * 0.8, 0.06), 'walnut')
            box(me, (xa + inward * 0.02, H['ceiling'] - 1.9, (za + zb) / 2), (0.04, 0.06, Lz), 'walnut')
            box(me, (xa + inward * 0.12, H['ceiling'] - 0.15, (za + zb) / 2), (0.24, 0.3, Lz), 'limeIn', 0.02)
    along(x0, DR['x0'], z1, z1, -1); along(DR['x1'], x1, z1, z1, -1)
    along(x0, x1, z0, z0, 1); along(x0, x0, z0, z1, 1); along(x1, x1, z0, z1, -1)
    # the plaster above (the walls' inner faces)
    yb = FL + wy; yt = H['ceiling']
    box(me, ((x0 + x1) / 2, (yb + yt) / 2, z0 + 0.005), (x1 - x0, yt - yb, 0.01), 'plaster')
    box(me, (x0 + 0.005, (yb + yt) / 2, (z0 + z1) / 2), (0.01, yt - yb, z1 - z0), 'plaster')
    box(me, (x1 - 0.005, (yb + yt) / 2, (z0 + z1) / 2), (0.01, yt - yb, z1 - z0), 'plaster')
    box(me, ((x0 + DR['x0']) / 2, (yb + yt) / 2, z1 - 0.005), (DR['x0'] - x0, yt - yb, 0.01), 'plaster')
    box(me, ((DR['x1'] + x1) / 2, (yb + yt) / 2, z1 - 0.005), (x1 - DR['x1'], yt - yb, 0.01), 'plaster')
    box(me, (0, (FL + DR['top'] + yt) / 2, z1 - 0.005), (DR['x1'] - DR['x0'], yt - FL - DR['top'], 0.01), 'plaster')
    # the door's inner architrave
    for x in (DR['x0'] - 0.12, DR['x1'] + 0.12):
        box(me, (x, FL + DR['top'] / 2, z1 - 0.04), (0.24, DR['top'], 0.08), 'walnut', 0.01)
    box(me, (0, FL + DR['top'] + 0.1, z1 - 0.04), (DR['x1'] - DR['x0'] + 0.48, 0.2, 0.08), 'walnut', 0.01)
    # the ceiling: coffers of plaster in a lime-washed grid, open over the skylight
    cy = H['ceiling']
    sx0, sx1, sz0, sz1 = SK['x0'], SK['x1'], SK['z0'], SK['z1']
    for (a, b, c, d) in ((x0, x1, z0, sz0), (x0, x1, sz1, z1), (x0, sx0, sz0, sz1), (sx1, x1, sz0, sz1)):
        box(me, ((a + b) / 2, cy + 0.15, (c + d) / 2), (b - a, 0.3, d - c), 'plaster')
    for x in np.arange(x0 + 1.55, x1 - 0.5, 1.55):
        for (c, d) in ((z0, sz0), (sz1, z1)):
            box(me, (x, cy - 0.12, (c + d) / 2), (0.22, 0.24, d - c), 'limeIn', 0.01)
        if x < sx0 or x > sx1:
            box(me, (x, cy - 0.12, (sz0 + sz1) / 2), (0.22, 0.24, sz1 - sz0), 'limeIn', 0.01)
    for z in np.arange(z0 + 1.6, z1 - 0.5, 1.6):
        if sz0 < z < sz1:
            box(me, ((x0 + sx0) / 2, cy - 0.12, z), (sx0 - x0, 0.24, 0.22), 'limeIn', 0.01)
            box(me, ((sx1 + x1) / 2, cy - 0.12, z), (x1 - sx1, 0.24, 0.22), 'limeIn', 0.01)
        else:
            box(me, ((x0 + x1) / 2, cy - 0.12, z), (x1 - x0, 0.24, 0.22), 'limeIn', 0.01)
    # the skylight's well up to the lantern, with a moulded rim
    wt = W['top'] + 0.9 - cy + 0.05  # (up to the lantern's foot)
    for (cx, cz, sx, sz) in (((sx0 + sx1) / 2, sz0 - 0.1, sx1 - sx0 + 0.4, 0.2), ((sx0 + sx1) / 2, sz1 + 0.1, sx1 - sx0 + 0.4, 0.2), (sx0 - 0.1, (sz0 + sz1) / 2, 0.2, sz1 - sz0), (sx1 + 0.1, (sz0 + sz1) / 2, 0.2, sz1 - sz0)):
        box(me, (cx, cy + wt / 2, cz), (sx, wt, sz), 'plaster')
        box(me, (cx, cy - 0.05, cz), (sx + 0.2, 0.18, sz + 0.2), 'limeIn', 0.02)
    # ---------- the fittings
    # fish plaques: a walnut shield on the west wall, a brass plate under it
    F = L['fish']
    for z in F['z']:
        q = bm_lathe([(0.0, -0.03), (0.58, -0.03), (0.6, 0.0), (0.56, 0.03), (0.0, 0.03)], 28, (0, 0, 0), axis='z')
        bm_transform(q, Matrix(((0, 0, 1), (0.6, 0, 0), (0, 1, 0))) @ Matrix.Identity(3))
        for v in q.verts: v.co += Vector((H['x0'] + 0.04, F['y'], z))
        me.take(q, 'walnut', True)
        box(me, (H['x0'] + 0.04, F['y'] - 0.56, z), (0.02, 0.12, 0.5), 'brass', 0.005)
    # relic cases: walnut pedestal, a felt top, a glass hood in brass corners, a brass label
    R = L['relics']; w = R['w']; tp = R['top']; gh = R['glass']
    for x in R['x']:
        for z in R['z']:
            box(me, (x, FL + 0.08, z), (w + 0.1, 0.16, w + 0.1), 'walnut', 0.01)
            box(me, (x, (FL + tp) / 2, z), (w, tp - FL, w), 'walnut', 0.01)
            box(me, (x, tp - 0.06, z), (w + 0.08, 0.12, w + 0.08), 'walnut', 0.015)
            box(me, (x, tp + 0.005, z), (w - 0.02, 0.01, w - 0.02), 'felt')
            for sx in (-1, 1):
                for sz in (-1, 1):
                    box(me, (x + sx * (w / 2 - 0.015), tp + gh / 2, z + sz * (w / 2 - 0.015)), (0.025, gh, 0.025), 'brass')
            for sx in (-1, 1):
                box(me, (x, tp + gh, z + sx * (w / 2 - 0.015)), (w, 0.025, 0.025), 'brass')
                box(me, (x + sx * (w / 2 - 0.015), tp + gh, z), (0.025, 0.025, w), 'brass')
            box(me, (x, (FL + tp) / 2 + 0.25, z + w / 2 + 0.005), (0.32, 0.1, 0.012), 'brass', 0.003)
    # letter frames: gilt-walnut frames on the back wall (the paper is the game's)
    Lt = L['letters']
    for x in Lt['x']:
        fw, fh = Lt['w'] + 0.16, Lt['h'] + 0.16
        for (cx, cy_, sx, sy) in ((x, Lt['y'] + fh / 2 - 0.04, fw, 0.08), (x, Lt['y'] - fh / 2 + 0.04, fw, 0.08), (x - fw / 2 + 0.04, Lt['y'], 0.08, fh), (x + fw / 2 - 0.04, Lt['y'], 0.08, fh)):
            box(me, (cx, cy_, H['z0'] + 0.06), (sx, sy, 0.06), 'brass', 0.01)
        box(me, (x, Lt['y'], H['z0'] + 0.035), (Lt['w'], Lt['h'], 0.02), 'felt')
    # plinths for the sea's creatures: limestone with a walnut-ringed top
    S = L['sea']
    for p in S['plinths']:
        pw, ph = S['plinth']['w'], S['plinth']['h']
        box(me, (p['x'], FL + ph / 2, p['z']), (pw, ph, pw), 'limeIn', 0.02)
        box(me, (p['x'], FL + ph + 0.03, p['z']), (pw + 0.08, 0.06, pw + 0.08), 'walnut', 0.01)
        box(me, (p['x'], FL + 0.4, p['z'] + pw / 2 + 0.005), (0.36, 0.1, 0.012), 'brass', 0.003)
    # the hanging ones: iron rods up to the skylight's rim
    for h in S['hung']:
        for dx in (-0.35, 0.35):
            ax, az = h['x'] + math.cos(h['yaw']) * dx * h['len'] / 2, h['z'] - math.sin(h['yaw']) * dx * h['len'] / 2
            q = bm_lathe([(0.008, 0), (0.008, 1)], 6, (0, 0, 0))
            for v in q.verts: v.co = Vector((v.co.x + ax, h['y'] + 0.1 + v.co.y * (cy + wt - h['y'] - 0.1), v.co.z + az))
            me.take(q, 'iron')
    # the desk: walnut, a brass bell and an open book on it
    D = L['desk']
    box(me, (D['x'], FL + (D['h'] - 0.05) / 2, D['z']), (D['w'], D['h'] - 0.05, D['d']), 'walnut', 0.02)
    for k in range(4):
        box(me, (D['x'] - D['w'] / 2 + 0.33 + k * (D['w'] - 0.66) / 3, FL + D['h'] * 0.5, D['z'] + D['d'] / 2 + 0.01), (0.5, D['h'] * 0.6, 0.02), 'walnut', 0.005)
    box(me, (D['x'], FL + D['h'] - 0.025, D['z']), (D['w'] + 0.08, 0.05, D['d'] + 0.08), 'walnut', 0.01)
    me.take(bm_lathe([(0.07, 0), (0.07, 0.01), (0.06, 0.02), (0.012, 0.03), (0.012, 0.06), (0.02, 0.07)], 20, (D['x'] + 0.8, FL + D['h'], D['z'] - 0.05)), 'brass', True)
    me.take(bm_lathe([(0.07, 0.07), (0.068, 0.11), (0.05, 0.14), (0.0, 0.155)], 20, (D['x'] + 0.8, FL + D['h'], D['z'] - 0.05), cap_top=False), 'brass', True)
    for s in (-1, 1):
        q = bm_box((0, 0, 0), (0.24, 0.02, 0.32), 0.003)
        bm_transform(q, Matrix.Rotation(s * 0.1, 3, 'Z'))
        for v in q.verts: v.co += Vector((D['x'] - 0.3 + s * 0.12, FL + D['h'] + 0.015 + 0.0, D['z']))
        me.take(q, 'paper')
    # benches: walnut frames, red velvet seats
    for b in L['benches']:
        bw = b['w']
        box(me, (b['x'], FL + 0.42, b['z']), (bw, 0.1, 0.56), 'velvet', 0.03)
        box(me, (b['x'], FL + 0.34, b['z']), (bw + 0.04, 0.06, 0.6), 'walnut', 0.01)
        for sx in (-1, 1):
            for sz in (-1, 1):
                box(me, (b['x'] + sx * (bw / 2 - 0.08), FL + 0.16, b['z'] + sz * 0.22), (0.07, 0.32, 0.07), 'walnut', 0.01)
    return me

def build_glass():
    """the lantern's glass (outside: dark, catching the sky; inside: the sky's light) and its iron glazing bars"""
    me_o, me_i, me_bar = Mesh(), Mesh(), Mesh()
    y = W['top'] + 0.9; top = SK['top']
    x0, x1, z0, z1 = SK['x0'] - 0.3, SK['x1'] + 0.3, SK['z0'] - 0.3, SK['z1'] + 0.3
    sh = 1.0  # the upright glass, then the hipped roof
    rx0, rx1 = x0 + (top - y - sh) * 0.9, x1 - (top - y - sh) * 0.9; rz = (z0 + z1) / 2
    corners = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    # upright panes
    for i in range(4):
        (ax, az), (bx, bz) = corners[i], corners[(i + 1) % 4]
        for me, inset in ((me_o, 0.0), (me_i, 0.03)):
            bm = bmesh.new()
            k = 1 if me is me_o else -1
            cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            def pin(px, pz): return (px + (cx - px) * inset / 5, pz + (cz - pz) * inset / 5)
            a = bm.verts.new((*[pin(ax, az)[0]], y, pin(ax, az)[1])); b = bm.verts.new((pin(bx, bz)[0], y, pin(bx, bz)[1]))
            c = bm.verts.new((pin(bx, bz)[0], y + sh, pin(bx, bz)[1])); d = bm.verts.new((pin(ax, az)[0], y + sh, pin(ax, az)[1]))
            f = bm.faces.new((a, b, c, d) if k == 1 else (d, c, b, a))
            f.normal_update()
            # outward: away from the lantern's middle
            mid = (Vector(a.co) + Vector(c.co)) / 2; out = Vector((mid.x - cx, 0, mid.z - cz))
            if (f.normal.dot(out) < 0) == (k == 1): f.normal_flip()
            me.take(bm, 'glassOut' if me is me_o else 'glassIn')
        n = max(2, int(math.hypot(bx - ax, bz - az) / 0.9))
        for j in range(n + 1):
            t = j / n; px, pz = ax + (bx - ax) * t, az + (bz - az) * t
            me_bar.take(bm_box((px, y + sh / 2, pz), (0.05, sh, 0.05)), 'ironOut')
        me_bar.take(bm_box(((ax + bx) / 2, y + sh, (az + bz) / 2), (abs(bx - ax) + 0.06, 0.06, abs(bz - az) + 0.06)), 'ironOut')
    # the hipped roof: four sloped faces up to a ridge
    ys = y + sh
    ridge = [(rx0, rz), (rx1, rz)]
    roofs = [[(x0, z0), (x1, z0), (rx1, rz), (rx0, rz)], [(x1, z1), (x0, z1), (rx0, rz), (rx1, rz)],
             [(x0, z1), (x0, z0), (rx0, rz)], [(x1, z0), (x1, z1), (rx1, rz)]]
    for poly in roofs:
        for me in (me_o, me_i):
            bm = bmesh.new()
            vs = []
            for (px, pz) in poly:
                py = top if (px, pz) in ridge else ys
                off = 0 if me is me_o else -0.04
                vs.append(bm.verts.new((px, py + off, pz)))
            f = bm.faces.new(vs if me is me_o else vs[::-1])
            f.normal_update()
            if (f.normal.y < 0) == (me is me_o): f.normal_flip()
            me.take(bm, 'glassOut' if me is me_o else 'glassIn')
        # its glazing bars, from the eaves up the slope
        (ax, az), (bx, bz) = poly[0], poly[1]
        n = max(2, int(math.hypot(bx - ax, bz - az) / 1.0))
        for j in range(n + 1):
            t = j / n; px, pz = ax + (bx - ax) * t, az + (bz - az) * t
            tx, tz = (rx0 if px < (rx0 + rx1) / 2 else rx1) if len(poly) == 4 else poly[2][0], rz
            if len(poly) == 4: tx = min(max(px, rx0), rx1)
            a = Vector((px, ys, pz)); b = Vector((tx, top, tz)); d = b - a
            q = bm_box((0, 0, 0), (0.05, 0.05, d.length))
            rot = d.normalized().to_track_quat('Z', 'Y').to_matrix()
            bm_transform(q, rot)
            for v in q.verts: v.co += (a + b) / 2
            me_bar.take(q, 'ironOut')
    q = bm_box(((rx0 + rx1) / 2, top + 0.04, rz), (rx1 - rx0 + 0.1, 0.1, 0.12), 0.02)
    me_bar.take(q, 'copper')
    # copper flashing round the foot of the lantern
    for (cx, cz, sx, sz) in (((x0 + x1) / 2, z0, x1 - x0 + 0.2, 0.2), ((x0 + x1) / 2, z1, x1 - x0 + 0.2, 0.2), (x0, (z0 + z1) / 2, 0.2, z1 - z0), (x1, (z0 + z1) / 2, 0.2, z1 - z0)):
        me_bar.take(bm_box((cx, y - 0.02, cz), (sx, 0.08, sz), 0.01), 'copper')
    return me_o, me_i, me_bar

# ---------------------------------------------------------------- ambient occlusion into the vertex colours
def bake_ao(objs, maxd=2.4, rays=16, floor=0.3, extra=(), strength=0.9):
    verts, polys = [], []
    for o in list(objs) + list(extra):
        me = o.data; base = len(verts)
        verts.extend([o.matrix_world @ v.co for v in me.vertices]); polys.extend([[base + i for i in p.vertices] for p in me.polygons])
    tree = BVHTree.FromPolygons(verts, polys)
    dirs = []
    for i in range(rays):
        u = (i + 0.5) / rays; a = i * 2.399963
        r = math.sqrt(u); dirs.append(Vector((r * math.cos(a), r * math.sin(a), math.sqrt(max(0.0, 1 - u)))))
    for o in objs:
        me = o.data
        if not me.color_attributes.get('Col'):
            ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        ca = me.color_attributes['Col']
        vao = []
        for v in me.vertices:
            n = v.normal.copy()
            if n.length < 0.5: vao.append(1.0); continue
            t1 = n.orthogonal().normalized(); t2 = n.cross(t1)
            p = v.co + n * 0.01
            occ = 0.0
            for d in dirs:
                dd = t1 * d.x + t2 * d.y + n * d.z
                hit = tree.ray_cast(p, dd, maxd)
                if hit[0] is not None: occ += 1 - hit[3] / maxd
            vao.append(max(floor, 1 - strength * occ / len(dirs)))
        cols = [0.0] * (len(me.loops) * 4)
        for poly in me.polygons:
            c = FLAT.get(me.materials[poly.material_index].name, (1, 1, 1)) if me.materials else (1, 1, 1)
            for li in poly.loop_indices:
                k = vao[me.loops[li].vertex_index]
                cols[li * 4:li * 4 + 4] = (k * c[0], k * c[1], k * c[2], 1.0)
        ca.data.foreach_set('color', cols)
        me.color_attributes.active_color = ca

def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=84, export_apply=False)
    print('wrote', path, os.path.getsize(path) // 1024, 'KB')

def museum():
    museum_materials()
    shell = make_object('museum_shell', build_shell(), subdiv=2.2)
    port = make_object('museum_portico', build_portico(), subdiv=2.2)
    inside = make_object('museum_inside', build_inside(), subdiv=1.7)
    go, gi, gb = build_glass()
    gout = make_object('museum_glassout', go); gin = make_object('museum_glassin', gi); bars = make_object('museum_bars', gb)
    ground = bpy.data.meshes.new('ground'); ground.from_pydata([(-60, -60, 0), (60, -60, 0), (60, 60, 0), (-60, 60, 0)], [], [(0, 1, 2, 3)])
    gobj = bpy.data.objects.new('ground', ground); scene.collection.objects.link(gobj)
    objs = [shell, port, inside, bars]
    print('faces', sum(len(o.data.polygons) for o in objs + [gout, gin]))
    # (outside, pale stone in the open: soft shading; inside, a little deeper in the corners)
    bake_ao([shell, port, bars], extra=[inside, gout, gin, gobj], strength=0.6, floor=0.5)
    bake_ao([inside], extra=[shell, port, bars, gout, gin, gobj], strength=0.75, floor=0.42)
    bpy.data.objects.remove(gobj)
    export(OUT, objs + [gout, gin])
    return objs + [gout, gin]

# ================================================================ the relics
def relic_materials():
    defmat('terracotta', 'terracotta_vc', tex_terracotta(), tile=1.0)
    defmat('gold', 'gold_vc', tex_metal('gold', 'd8a83a', None, 201), tile=0.2)
    defmat('goldDark', 'goldDark_vc', tex_metal('goldDark', 'a4781f', None, 203), tile=0.2)
    defmat('relBronze', 'relbronze_vc', tex_metal('relBronze', '8a6532', '5f9a83', 205), tile=0.25)
    defmat('silver', 'silver_vc', tex_metal('silver', 'b4b7bd', None, 207), tile=0.2)
    defmat('jade', 'jade_vc', tex_jade(), tile=0.15)
    defmat('tablet', 'tablet_vc', tex_tablet(), tile=0.4)
    defmat('stoneDark', 'stonedark_vc', tex_stone_dark(), tile=0.3)
    defmat('bone', 'bone_vc', tex_bone(), tile=0.2)
    defmat('ruby', 'ruby_vc', None, (0.62, 0.06, 0.09))
    defmat('sapphire', 'sapphire_vc', None, (0.1, 0.22, 0.6))
    defmat('black', 'black_vc', None, (0.05, 0.045, 0.04))
    defmat('wood', 'stand_vc', tex_walnut(), tile=0.5)

def uv_lathe(obj, vscale):
    """a turned piece's own UVs: round the axis and up it (the amphora's painted bands follow its shape)"""
    me = obj.data; uv = me.uv_layers[0]
    for poly in me.polygons:
        us = []
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            us.append((math.atan2(p.y, p.x) / (2 * math.pi)) % 1)
        if max(us) - min(us) > 0.5: us = [u + 1 if u < 0.5 else u for u in us]
        for li, u in zip(poly.loop_indices, us):
            p = me.vertices[me.loops[li].vertex_index].co
            uv.data[li].uv = (u, p.z / vscale)

def tube(me, pts, r, m, seg=10):
    """a bent tube through pts (a handle, a loop)"""
    bm = bmesh.new(); rings = []
    for i, p in enumerate(pts):
        p = Vector(p); d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized()
        a = Vector((0, 1, 0)) if abs(d.y) < 0.9 else Vector((1, 0, 0))
        u = d.cross(a).normalized(); w = d.cross(u).normalized()
        rings.append([bm.verts.new(p + (u * math.cos(t) + w * math.sin(t)) * r) for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)])
    for i in range(len(rings) - 1):
        for j in range(seg):
            bm.faces.new((rings[i][j], rings[i][(j + 1) % seg], rings[i + 1][(j + 1) % seg], rings[i + 1][j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me.take(bm, m, True)

def stand(me, w=0.14, h=0.02):
    me.take(bm_box((0, h / 2, 0), (w, h, w * 0.7), 0.004), 'wood')

def relics():
    relic_materials()
    out = []
    def done(name, me, lathe=None):
        o = make_object(name, me)
        if lathe: uv_lathe(o, lathe)
        out.append(o)
    # amphora: 45 cm of red clay, black-figure bands, two handles
    me = Mesh()
    prof = [(0.0, 0.0), (0.045, 0.0), (0.05, 0.015), (0.035, 0.03), (0.06, 0.06), (0.12, 0.13), (0.148, 0.2), (0.145, 0.25), (0.125, 0.31), (0.08, 0.35),
            (0.05, 0.37), (0.045, 0.41), (0.062, 0.43), (0.064, 0.445), (0.05, 0.45), (0.04, 0.44)]
    me.take(bm_lathe(prof, 36, cap_top=False), 'terracotta', True)
    for s in (-1, 1):
        tube(me, [(s * 0.045, 0.415, 0), (s * 0.1, 0.43, 0), (s * 0.13, 0.4, 0), (s * 0.125, 0.34, 0), (s * 0.11, 0.315, 0)], 0.011, 'terracotta')
    done('relic_amphora', me, lathe=0.45)
    # coins: a little heap of gold, rims raised, one on edge against them
    me = Mesh()
    for i, (x, z, y, tilt) in enumerate(((0, 0, 0, 0), (0.012, -0.006, 0.006, 0.05), (-0.03, 0.025, 0, 0.02), (0.035, 0.03, 0.0, -0.04), (0.01, 0.0, 0.012, 0.03))):
        q = bm_lathe([(0, 0), (0.032, 0), (0.034, 0.002), (0.034, 0.005), (0.03, 0.006), (0.026, 0.0045), (0, 0.0045)], 28, (0, 0, 0))
        bm_transform(q, Matrix.Rotation(tilt, 3, 'X'))
        for v in q.verts: v.co += Vector((x, y, z))
        me.take(q, 'gold', True)
    q = bm_lathe([(0, 0), (0.034, 0), (0.034, 0.006), (0, 0.006)], 28, (0, 0, 0))
    bm_transform(q, Matrix.Rotation(math.radians(80), 3, 'X'))
    for v in q.verts: v.co += Vector((-0.005, 0.034, -0.035))
    me.take(q, 'goldDark', True)
    stand(me, 0.16, 0.012)
    done('relic_coins', me)
    # rune tablet: a slab of grey stone, runes cut in rows, on a little easel
    me = Mesh()
    q = bm_box((0, 0, 0), (0.28, 0.36, 0.05), 0.008)
    bm_transform(q, Matrix.Rotation(math.radians(-12), 3, 'X'))
    for v in q.verts: v.co += Vector((0, 0.19, 0))
    me.take(q, 'tablet')
    me.take(bm_box((0, 0.01, 0.06), (0.3, 0.02, 0.08), 0.004), 'wood')
    done('relic_tablet', me)
    # bone flute: a hollow bone with its finger holes, lying on a cradle
    me = Mesh()
    q = bm_lathe([(0.017, 0), (0.019, 0.01), (0.016, 0.06), (0.015, 0.2), (0.018, 0.24), (0.02, 0.25)], 14, (0, 0, 0))
    bm_transform(q, Matrix.Rotation(math.radians(90), 3, 'Z'))
    for v in q.verts: v.co += Vector((0.125, 0.04, 0))
    me.take(q, 'bone', True)
    for k in range(5):
        me.take(bm_lathe([(0.006, 0), (0.006, 0.004)], 8, (-0.06 + k * 0.035, 0.057, 0)), 'black')
    for x in (-0.07, 0.07):
        me.take(bm_box((x, 0.012, 0), (0.03, 0.024, 0.05), 0.004), 'wood')
    done('relic_flute', me)
    # bronze mirror: a disc on a stand, polished face, a boss and a raised rim
    me = Mesh()
    q = bm_lathe([(0, 0), (0.12, 0), (0.125, 0.004), (0.125, 0.012), (0.115, 0.014), (0.11, 0.008), (0.03, 0.008), (0.022, 0.018), (0, 0.022)], 40, (0, 0, 0))
    bm_transform(q, Matrix.Rotation(math.radians(-80), 3, 'X'))
    for v in q.verts: v.co += Vector((0, 0.15, 0))
    me.take(q, 'relBronze', True)
    me.take(bm_box((0, 0.012, 0.01), (0.12, 0.024, 0.07), 0.004), 'wood')
    done('relic_mirror', me)
    # bronze dagger: a leaf blade with its midrib, a crossguard, a bound grip, a round pommel
    me = Mesh()
    bm = bmesh.new()
    pts = []
    for i, t in enumerate(np.linspace(0, 1, 9)):
        wv = 0.022 * (1 - t ** 1.6) * (1 + 0.25 * math.sin(t * math.pi)); th = 0.004 * (1 - t) + 0.001
        x = 0.02 + t * 0.2
        pts.append([bm.verts.new((x, 0.0, -wv)), bm.verts.new((x, th, 0)), bm.verts.new((x, 0.0, wv)), bm.verts.new((x, -th, 0))])
    for i in range(len(pts) - 1):
        for j in range(4):
            try: bm.faces.new((pts[i][j], pts[i][(j + 1) % 4], pts[i + 1][(j + 1) % 4], pts[i + 1][j]))
            except ValueError: pass
    bm.faces.new(pts[0][::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me.take(bm, 'relBronze')
    me.take(bm_box((0.015, 0, 0), (0.014, 0.014, 0.075), 0.004), 'gold')
    q = bm_lathe([(0.009, 0), (0.0095, 0.05), (0.008, 0.08)], 12, (0, 0, 0)); bm_transform(q, Matrix.Rotation(math.radians(90), 3, 'Z'))
    for v in q.verts: v.co += Vector((0.008, 0, 0))
    me.take(q, 'relBronze', True)
    me.take(bm_lathe([(0, -0.012), (0.012, -0.008), (0.014, 0), (0.012, 0.008), (0, 0.012)], 14, (-0.082, 0, 0)), 'gold', True)
    # (it lies flat already: the blade's thin side up) — lifted onto a cradle
    me.v = [(x - 0.06, y + 0.03, z) for (x, y, z) in me.v]
    for x in (-0.09, 0.05):
        me.take(bm_box((x, 0.008, 0), (0.03, 0.016, 0.06), 0.003), 'wood')
    done('relic_dagger', me)
    # jade disc: a bi, upright in a stand
    me = Mesh()
    q = bm_lathe([(0.03, -0.006), (0.09, -0.006), (0.093, 0), (0.09, 0.006), (0.03, 0.006), (0.028, 0)], 40, (0, 0, 0))
    bm_transform(q, Matrix.Rotation(math.radians(90), 3, 'X'))
    for v in q.verts: v.co += Vector((0, 0.115, 0))
    me.take(q, 'jade', True)
    me.take(bm_box((0, 0.012, 0), (0.1, 0.024, 0.05), 0.004), 'wood')
    done('relic_jade', me)
    # stone idol: a squat seated figure, its features cut in
    me = Mesh()
    me.take(bm_box((0, 0.025, 0), (0.13, 0.05, 0.11), 0.01), 'stoneDark')
    me.take(bm_lathe([(0.055, 0.05), (0.06, 0.09), (0.05, 0.16), (0.035, 0.19), (0.0, 0.19)], 16), 'stoneDark', True)
    me.take(bm_lathe([(0.0, 0.185), (0.032, 0.19), (0.04, 0.22), (0.036, 0.255), (0.02, 0.27), (0.0, 0.272)], 16), 'stoneDark', True)
    for s in (-1, 1):
        me.take(bm_box((s * 0.055, 0.12, 0.02), (0.022, 0.07, 0.03), 0.006), 'stoneDark')
        me.take(bm_box((s * 0.014, 0.232, 0.034), (0.012, 0.006, 0.006)), 'black')
    me.take(bm_box((0, 0.212, 0.036), (0.016, 0.004, 0.006)), 'black')
    done('relic_idol', me)
    # silver chalice
    me = Mesh()
    me.take(bm_lathe([(0, 0), (0.06, 0), (0.062, 0.006), (0.045, 0.02), (0.014, 0.04), (0.012, 0.08), (0.024, 0.09), (0.012, 0.1), (0.016, 0.115),
                      (0.05, 0.135), (0.066, 0.17), (0.07, 0.21), (0.066, 0.212), (0.062, 0.175), (0.045, 0.14), (0.0, 0.13)], 32, cap_top=False), 'silver', True)
    for k in range(6):
        a = k / 6 * 2 * math.pi
        me.take(bm_lathe([(0, -0.006), (0.006, 0), (0, 0.006)], 8, (math.cos(a) * 0.068, 0.19, math.sin(a) * 0.068)), 'ruby' if k % 2 else 'sapphire', True)
    done('relic_chalice', me)
    # brass astrolabe: the mater's ring, its plate, the rete's bars, a hanging ring, on a stand
    me = Mesh()
    def ring_bm(R, r, seg=36, tseg=8):
        bm = bmesh.new(); rings = []
        for i in range(seg):
            a = i / seg * 2 * math.pi
            c = Vector((math.cos(a) * R, math.sin(a) * R, 0)); u = Vector((math.cos(a), math.sin(a), 0)); w = Vector((0, 0, 1))
            rings.append([bm.verts.new(c + (u * math.cos(t) + w * math.sin(t)) * r) for t in np.linspace(0, 2 * math.pi, tseg, endpoint=False)])
        for i in range(seg):
            for j in range(tseg):
                bm.faces.new((rings[i][j], rings[(i + 1) % seg][j], rings[(i + 1) % seg][(j + 1) % tseg], rings[i][(j + 1) % tseg]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        return bm
    cy0 = 0.16
    for bm_, m in ((ring_bm(0.1, 0.009), 'gold'), (ring_bm(0.074, 0.004), 'goldDark'), (ring_bm(0.04, 0.003), 'goldDark')):
        for v in bm_.verts: v.co = Vector((v.co.x, v.co.y + cy0, v.co.z))
        me.take(bm_, m, True)
    q = bm_lathe([(0, -0.002), (0.095, -0.002), (0.095, 0.002), (0, 0.002)], 36); bm_transform(q, Matrix.Rotation(math.radians(90), 3, 'X'))
    for v in q.verts: v.co += Vector((0, cy0, -0.004))
    me.take(q, 'relBronze', True)
    for k in range(4):
        q = bm_box((0, 0, 0), (0.19, 0.006, 0.004)); bm_transform(q, Matrix.Rotation(k * math.pi / 4, 3, 'Z'))
        for v in q.verts: v.co += Vector((0, cy0, 0.006))
        me.take(q, 'gold')
    r2 = ring_bm(0.018, 0.004, 16, 6); bm_transform(r2, Matrix.Rotation(math.radians(90), 3, 'Y'))
    for v in r2.verts: v.co += Vector((0, cy0 + 0.118, 0))
    me.take(r2, 'gold', True)
    me.take(bm_box((0, cy0 + 0.103, 0), (0.02, 0.02, 0.012), 0.003), 'gold')
    me.take(bm_box((0, 0.012, 0), (0.16, 0.024, 0.06), 0.004), 'wood')
    me.take(bm_box((0, 0.04, 0), (0.03, 0.04, 0.03), 0.004), 'wood')
    done('relic_astrolabe', me)
    # golden mask: a face beaten in gold over a heightfield (brow, almond eyes cut through, the nose's ridge, cheeks,
    # closed lips), its edge turned back, on a tilted stand
    me = Mesh()
    sst = lambda a_, b_, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a_) / (b_ - a_))))
    def depth(u, v):
        d = 0.42 * math.sqrt(max(0.0, 1 - (u / 0.86) ** 2)) + 0.1 * (1 - v * v)
        nw = 0.06 + 0.07 * sst(0.25, -0.35, v)
        d += 0.26 * math.exp(-(u / nw) ** 2) * sst(0.32, 0.18, v) * sst(-0.42, -0.3, v)
        d += 0.06 * math.exp(-(u / 0.1) ** 2 - ((v + 0.33) / 0.06) ** 2)
        d += 0.09 * math.exp(-((v - 0.33) / 0.07) ** 2) * sst(0.62, 0.4, abs(u))
        d -= 0.11 * math.exp(-((abs(u) - 0.3) / 0.17) ** 2 - ((v - 0.16) / 0.1) ** 2)
        d += 0.06 * math.exp(-((abs(u) - 0.4) / 0.16) ** 2 - ((v + 0.12) / 0.16) ** 2)
        d += 0.07 * math.exp(-(u / 0.2) ** 2 - ((v + 0.56) / 0.07) ** 2)
        d -= 0.045 * math.exp(-(u / 0.17) ** 2 - ((v + 0.56) / 0.012) ** 2)
        d += 0.05 * math.exp(-(u / 0.22) ** 2 - ((v + 0.85) / 0.09) ** 2)
        return d
    def half(v): return 0.74 * math.sqrt(max(0.0, 1 - ((v - 0.1) / 1.02) ** 2)) * (0.8 + 0.2 * sst(-1, 0.2, v))
    bm = bmesh.new(); NU, NV = 44, 56; grid = {}
    for j in range(NV + 1):
        v = -0.92 + j / NV * 1.94
        for i in range(NU + 1):
            u = -1 + i / NU * 2
            hw = half(v)
            if abs(u) > hw: continue
            grid[i, j] = bm.verts.new((u * 0.09, v * 0.11, depth(u, v) * 0.1))
    def eye(u, v): return ((abs(u) - 0.3) / 0.14) ** 2 + ((v - 0.15 + 0.02 * (abs(u) - 0.3) / 0.14) / 0.04) ** 2 < 1
    for j in range(NV):
        for i in range(NU):
            q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
            if not all(k in grid for k in q): continue
            uc, vc_ = -1 + (i + 0.5) / NU * 2, -0.92 + (j + 0.5) / NV * 1.94
            if eye(uc, vc_): continue
            bm.faces.new([grid[k] for k in q])
    bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.004)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm_transform(bm, Matrix.Rotation(math.radians(-10), 3, 'X'))
    for v in bm.verts: v.co += Vector((0, 0.15, 0.0))
    me.take(bm, 'gold', True)
    me.take(bm_box((0, 0.012, -0.02), (0.12, 0.024, 0.08), 0.004), 'wood')
    me.take(bm_box((0, 0.09, -0.035), (0.02, 0.15, 0.02), 0.003), 'wood')
    done('relic_mask', me)
    # sun crown: a band of gold, rays round its top, set with rubies and sapphires
    me = Mesh()
    me.take(bm_lathe([(0.085, 0), (0.088, 0.004), (0.088, 0.05), (0.085, 0.055), (0.08, 0.055), (0.08, 0.0)], 40, cap_bottom=False, cap_top=False), 'gold', True)
    for k in range(10):
        a = k / 10 * 2 * math.pi; ca, sa = math.cos(a), math.sin(a)
        h = 0.07 if k % 2 == 0 else 0.045
        q = bm_prism([(-0.014, 0), (0.014, 0), (0.0, h)], -0.003, 0.003)
        bm_transform(q, Matrix.Rotation(-a + math.pi / 2, 3, 'Y'))
        for v in q.verts: v.co += Vector((ca * 0.086, 0.052, sa * 0.086))
        me.take(q, 'gold')
        if k % 2 == 0:
            me.take(bm_lathe([(0, -0.006), (0.007, 0), (0, 0.006)], 8, (ca * 0.09, 0.028, sa * 0.09)), 'ruby' if k % 4 == 0 else 'sapphire', True)
            me.take(bm_lathe([(0, -0.004), (0.004, 0), (0, 0.004)], 6, (ca * 0.092, 0.052 + h * 0.7, sa * 0.092)), 'ruby', True)
    done('relic_crown', me)
    return out

def fix_dagger(objs):
    """the dagger was made point along +x with its blade upright: lay it flat on a cradle"""
    for o in objs:
        if o.name != 'relic_dagger': continue
        me = o.data
        R = Matrix.Rotation(math.radians(90), 4, 'X')  # (Blender z-up: the blade's thin axis (−y here) to up)
        me.transform(R)
        zmin = min(v.co.z for v in me.vertices)
        for v in me.vertices: v.co.z -= zmin

# ================================================================ run
made = []
if ONLY in (None, 'museum'):
    made += museum()
    MATS.clear()
if ONLY in (None, 'relics'):
    rel = relics()
    ground = bpy.data.meshes.new('rground'); ground.from_pydata([(-1, -1, 0), (1, -1, 0), (1, 1, 0), (-1, 1, 0)], [], [(0, 1, 2, 3)])
    for o in rel:
        g = bpy.data.objects.new('rg', ground); scene.collection.objects.link(g)
        bake_ao([o], maxd=0.08, rays=12, floor=0.45, extra=[g])
        bpy.data.objects.remove(g)
    export(OUT_R, rel)
    made += rel

if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); scene.collection.objects.link(sun)
    sun.data.energy = 3.5; sun.rotation_euler = (math.radians(48), math.radians(12), math.radians(-30))
    world = bpy.data.worlds.new('w'); scene.world = world; world.use_nodes = True
    world.node_tree.nodes['Background'].inputs['Color'].default_value = (0.55, 0.65, 0.8, 1); world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0.9
    gm = bpy.data.meshes.new('pg'); gm.from_pydata([(-80, -80, -0.01), (80, -80, -0.01), (80, 80, -0.01), (-80, 80, -0.01)], [], [(0, 1, 2, 3)])
    gmat = bpy.data.materials.new('gm'); gmat.use_nodes = True; gmat.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.2, 0.3, 0.13, 1)
    gm.materials.append(gmat); gobj = bpy.data.objects.new('pg', gm); scene.collection.objects.link(gobj)
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 16; scene.cycles.device = 'CPU'
    scene.render.resolution_x, scene.render.resolution_y = 960, 600
    scene.view_settings.view_transform = 'Standard'
    def shoot(name, pos, look, lens=28, hide=()):
        for o in scene.objects: o.hide_render = any(o.name.startswith(h) for h in hide)
        cam.data.lens = lens
        cam.location = TO_B @ Vector(pos); d = TO_B @ Vector(look) - cam.location
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(PREVIEW, name); bpy.ops.render.render(write_still=True)
    if ONLY in (None, 'museum'):
        shoot('museum_front.png', (14, 4, 34), (0, 5, 0), 26, hide=('relic',))
        for pos, e in (((0, 8.0, -3), 4000), ((-8, 6, 2), 1500), ((8, 6, -6), 1500)):  # (a preview only: the game lights the hall itself)
            l = bpy.data.objects.new('pl', bpy.data.lights.new('pl', 'POINT')); l.data.energy = e; l.data.shadow_soft_size = 2
            l.location = TO_B @ Vector(pos); scene.collection.objects.link(l)
        shoot('museum_inside.png', (-9, 3.2, 3.5), (6, 2.2, -6), 18, hide=('relic', 'museum_glassout'))
        shoot('museum_inside2.png', (9, 2.6, -8.5), (-6, 3.0, 2), 18, hide=('relic', 'museum_glassout'))
    if ONLY in (None, 'relics'):
        for i, o in enumerate(rel):
            o.location = ((i % 6) * 0.42 - 1.05, (i // 6) * 0.55, 0)
        shoot('relics.png', (0, 1.25, 2.0), (0, 0.05, -0.3), 40, hide=('museum',))
