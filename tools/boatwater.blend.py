# The water a boat throws (src/wake.js), modelled in Blender: run with bpy (Blender as a module, python3.11):
#
#     python3.11 tools/boatwater.blend.py
#
# writes public/assets/models/boat-water.glb, in the game's y-up metres, for a motorboat flat out (wake.js scales it
# to the boat and its speed):
#
#   bow_sheet    the bow wave on the starboard side: a sheet of water peeled up off the hull at the shoulder, rising,
#                leaning out and curling over as it runs aft, its lip torn into fingers of spray (mirrored for port).
#                Origin at the shoulder on the waterline, the flow toward -z. UV: u along the flow (3 repeats),
#                v root to lip. Vertex alpha fades it in at the bow and out at its tail.
#   stern_wash   the white water boiling up behind the transom: a churned crown over the prop wash, settling aft.
#                Origin at the transom on the waterline, running toward -z.
#   tex_spray    a card: a burst of spray torn off the lip, streaks breaking into drops (flown by wake.js)
#   tex_trail    a strip of the lace foam a wake leaves on the water, tileable along u (wake.js lays it as ribbons)
#
# Textures are made here with numpy (tileable noise), carry their own alpha and go out as PNG.
import os, math
import numpy as np
import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'boat-water.glb')
np.random.seed(7)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def G(x, y, z):
    """the game's y-up (bow +z) → Blender's z-up (export_yup turns it back)"""
    return Vector((x, -z, y))

# ================================================================ textures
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

def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)

def to_image(name, rgba, flip=True):
    """flip: the array's row 0 is the image's top (as drawn); without, row 0 lands at v = 0"""
    h, w, _ = rgba.shape
    img = bpy.data.images.new(name, w, h, alpha=True)
    img.alpha_mode = 'STRAIGHT'
    img.pixels.foreach_set(np.clip(rgba, 0, 1).astype(np.float32)[::-1 if flip else 1].ravel())
    img.file_format = 'PNG'
    img.pack()
    return img

def tex_sheet():
    """the bow sheet: x along the flow (tileable), y root (bottom) → lip (top).
    Thin clear green-blue water at the root, whitening with air toward the lip, jets streaking up it, the lip
    torn into ragged fingers and loose drops"""
    H, W = 256, 512
    v = np.linspace(0, 1, H)[:, None]                                    # root → lip
    jets = fbm(H, W, 2, 40, 3, 3)                                        # streaks running up the sheet
    jets2 = fbm(H, W, 3, 90, 2, 5)
    churn = fbm(H, W, 16, 64, 4, 9)                                      # air boiled into it
    fing = fbm(1, W, 1, 28, 3, 13)[0][None, :]                           # how far each finger reaches
    drops = fbm(H, W, 64, 128, 2, 21)
    air = np.clip(v ** 1.3 * 0.9 + (churn - 0.5) * 0.7 + (jets - 0.5) * 0.8, 0, 1)
    white = ss(0.25, 0.75, air)
    col = np.zeros((H, W, 4))
    clear = np.array([0.55, 0.78, 0.80]); foam = np.array([0.97, 0.99, 1.0])
    col[..., :3] = clear * (1 - white[..., None]) + foam * white[..., None]
    col[..., :3] *= (0.9 + 0.2 * jets2[..., None])
    a = 0.28 + 0.62 * white + 0.18 * (jets2 - 0.5)
    a *= ss(0.0, 0.1, v)                                                 # melts into the sea at its root
    lip = 0.7 + 0.25 * fing + 0.08 * (jets2 - 0.5)                       # the torn lip: fingers of different reach
    a *= 1 - ss(lip - 0.04, lip + 0.02, v)
    loose = (drops > 0.72) & (v > lip - 0.02) & (v < lip + 0.2)          # drops flung off past the fingers
    a = np.where(loose, np.maximum(a, ss(0.72, 0.8, drops) * 0.9), a)
    col[..., :3] = np.where(loose[..., None], foam, col[..., :3])
    col[..., 3] = np.clip(a, 0, 1)
    return to_image('sheet', col, flip=False)

def lace(H, W, cy, cx, seed, width):
    """foam lace: the thin bright network bubbles make on the water, holes of dark sea between"""
    n1 = fbm(H, W, cy, cx, 3, seed); n2 = fbm(H, W, cy * 2, cx * 2, 3, seed + 5)
    l1 = 1 - ss(0, width, np.abs(n1 - 0.5)); l2 = 1 - ss(0, width * 0.7, np.abs(n2 - 0.5))
    return np.clip(l1 + l2 * 0.7, 0, 1)

def tex_wash():
    """churned white water behind the transom: dense white with boils and lace at its thinner edges (tileable)"""
    H = W = 256
    dense = fbm(H, W, 6, 6, 5, 31)
    lc = lace(H, W, 6, 6, 37, 0.08)
    boil = fbm(H, W, 24, 24, 3, 41)
    a = np.clip(ss(0.35, 0.62, dense) * 0.95 + lc * 0.6 + (boil - 0.5) * 0.3, 0, 1)
    col = np.zeros((H, W, 4))
    shade = 0.82 + 0.18 * boil
    col[..., 0] = 0.93 * shade; col[..., 1] = 0.97 * shade; col[..., 2] = 1.0 * shade
    col[..., 3] = a
    return to_image('wash', col)

def tex_trail():
    """the wake's lace on the water: x along the track (tileable), y across the strip; thins to its edges"""
    H, W = 128, 512
    lc = lace(H, W, 3, 12, 51, 0.07)
    patch = fbm(H, W, 3, 10, 4, 57)
    y = np.linspace(-1, 1, H)[:, None]
    edge = 1 - ss(0.45, 1.0, np.abs(y) + (patch - 0.5) * 0.5)
    a = np.clip((lc * 0.85 + ss(0.55, 0.75, patch) * 0.6) * edge, 0, 1)
    col = np.ones((H, W, 4)); col[..., 0] = 0.92; col[..., 1] = 0.97; col[..., 3] = a
    return to_image('trail', col)

def tex_spray():
    """a burst of spray off a wave's lip, flying up and out to the right of the card: streaks from the bottom
    left, breaking into drops and a fine haze as they go"""
    S = 512
    acc = np.zeros((S, S)); haze = np.zeros((S, S))
    yy, xx = np.mgrid[0:S, 0:S]
    rs = np.random.RandomState(61)
    def splat(cx, cy, r, k, sx=1.0, ang=0.0, tgt=acc):
        x0, x1 = int(max(0, cx - r * sx * 3)), int(min(S, cx + r * sx * 3 + 1))
        y0, y1 = int(max(0, cy - r * sx * 3)), int(min(S, cy + r * sx * 3 + 1))
        if x0 >= x1 or y0 >= y1: return
        dx = xx[y0:y1, x0:x1] - cx; dy = yy[y0:y1, x0:x1] - cy
        ca, sa = math.cos(ang), math.sin(ang)
        u = (dx * ca + dy * sa) / sx; w = -dx * sa + dy * ca
        tgt[y0:y1, x0:x1] = np.maximum(tgt[y0:y1, x0:x1], k * np.exp(-(u * u + w * w) / (2 * r * r)))
    for _ in range(46):
        ang = math.radians(rs.uniform(20, 75))                          # up and out (image y runs down)
        L = rs.uniform(0.45, 0.95) * S * 0.85
        x, y = S * 0.08 + rs.uniform(-12, 12), S * 0.92 + rs.uniform(-12, 12)
        steps = int(L / 4); brk = rs.uniform(0.35, 0.7)
        for i in range(steps):
            t = i / steps
            px = x + math.cos(ang) * L * t; py = y - math.sin(ang) * L * t + (t * t) * L * 0.18
            if t < brk:      # a whole jet: a streak
                splat(px, py, 2.6 * (1 - t * 0.6), 0.85, sx=2.2, ang=-ang)
            elif rs.rand() < 0.35:   # torn into drops, stretched by their own flight
                splat(px + rs.uniform(-6, 6), py + rs.uniform(-6, 6), rs.uniform(1.2, 2.6), rs.uniform(0.6, 1.0), sx=rs.uniform(1.5, 3.2), ang=-ang)
            if rs.rand() < 0.25: splat(px, py, rs.uniform(8, 18), 0.18, tgt=haze)
    a = np.clip(np.maximum(acc, haze), 0, 1)
    edge = ss(0, 0.08, xx / S) * ss(0, 0.08, 1 - xx / S) * ss(0, 0.08, yy / S) * ss(0, 0.06, 1 - yy / S)
    col = np.ones((S, S, 4)); col[..., 0] = 0.95; col[..., 1] = 0.98; col[..., 3] = a * edge
    return to_image('spray', col)

def material(name, img):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = img; tex.extension = 'REPEAT'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
    m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    try: m.surface_render_method = 'BLENDED'
    except Exception: pass
    m.use_backface_culling = False
    return m

# ================================================================ meshes
def grid_mesh(name, nu, nv, P, UV, A, mat):
    """a (nu+1)×(nv+1) grid: P(i, j) → game position, UV(i, j), A(i, j) → vertex alpha"""
    me = bpy.data.meshes.new(name)
    verts = [G(*P(i, j)) for i in range(nu + 1) for j in range(nv + 1)]
    idx = lambda i, j: i * (nv + 1) + j
    faces = [(idx(i, j), idx(i + 1, j), idx(i + 1, j + 1), idx(i, j + 1)) for i in range(nu) for j in range(nv)]
    me.from_pydata(verts, [], faces)
    me.uv_layers.new(name='UVMap'); me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    uvl = me.uv_layers['UVMap']; ca = me.color_attributes['Col']   # (fetched after both exist: adding one moves the other)
    uvs, cols = [], []
    for lp in me.loops:
        i, j = divmod(lp.vertex_index, nv + 1)
        uvs += UV(i, j); cols += (1.0, 1.0, 1.0, A(i, j))
    uvl.data.foreach_set('uv', uvs); ca.data.foreach_set('color', cols)
    me.materials.append(mat)
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    return ob

def n1(u, freq, seed):
    """smooth 1-d noise in 0..1"""
    r = np.random.RandomState(seed).rand(freq + 2)
    x = u * freq; i = int(math.floor(x)); f = x - i; f = f * f * (3 - 2 * f)
    return r[i] * (1 - f) + r[i + 1] * f

def bow_sheet(mat):
    NU, NV, L = 44, 14, 3.0
    def prof(i):
        u = i / NU
        env = math.sin(math.pi * min(1, u * 1.15)) ** 0.75 * (1 - 0.35 * u)       # rises quick, dies away aft
        S = 0.06 + 1.35 * env * (0.85 + 0.3 * n1(u, 9, 3))                         # how far the sheet reaches
        pts = [(0.0, 0.0)]; x = -0.03; y = -0.04
        for j in range(1, NV + 1):
            v = j / NV
            th = 1.2 - 2.0 * v ** 1.7 + 0.15 * (n1(u, 7, 5) - 0.5)                 # steep up, over at the lip
            ds = S / NV
            x += math.cos(th) * ds; y += math.sin(th) * ds
            pts.append((x, y))
        pts[0] = (-0.03, -0.04)
        return pts
    profs = [prof(i) for i in range(NU + 1)]
    def P(i, j):
        u = i / NU; x, y = profs[i][j]
        lean = 0.75 * u ** 1.2 * (j / NV)                                          # thrown farther out as it runs aft
        return (0.1 * u + x + lean, max(-0.06, y), -L * u)
    UV = lambda i, j: (3.0 * i / NU, j / NV)
    A = lambda i, j: float(ss(0.0, 0.12, i / NU) * (1 - ss(0.7, 1.0, i / NU)))
    return grid_mesh('bow_sheet', NU, NV, P, UV, A, mat)

def stern_wash(mat):
    NX, NZ, L = 22, 36, 4.0
    hn = fbm(64, 64, 6, 6, 3, 71)
    def P(i, j):
        s = i / NX * 2 - 1; t = j / NZ                                             # across, aft
        half = 0.95 + 0.7 * t
        crown = 0.3 * math.exp(-t * 3.2) * (1 - min(1, abs(s)) ** 2) ** 1.4      # the boil over the prop wash
        chop = 0.07 * (hn[int(t * 63), int((s + 1) / 2 * 63)] - 0.5) * (1 - t)
        return (s * half, crown + chop, -0.05 - L * t)
    UV = lambda i, j: ((i / NX) * 1.6, (j / NZ) * 3.0)
    A = lambda i, j: float((1 - ss(0.55, 1.0, abs(i / NX * 2 - 1))) * ss(0.0, 0.06, j / NZ) * (1 - ss(0.45, 1.0, j / NZ)))
    return grid_mesh('stern_wash', NX, NZ, P, UV, A, mat)

def card(name, mat, w=1.0, h=1.0):
    me = bpy.data.meshes.new(name)
    me.from_pydata([G(0, 0, 0), G(w, 0, 0), G(w, h, 0), G(0, h, 0)], [], [(0, 1, 2, 3)])
    uvl = me.uv_layers.new(name='UVMap')
    for li, uv in zip(range(4), [(0, 0), (1, 0), (1, 1), (0, 1)]): uvl.data[li].uv = uv
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob); return ob

objs = [
    bow_sheet(material('water_sheet', tex_sheet())),
    stern_wash(material('water_wash', tex_wash())),
    card('tex_spray', material('water_spray', tex_spray())),
    card('tex_trail', material('water_trail', tex_trail())),
]
for o in objs: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                          export_vertex_color='ACTIVE', export_image_format='AUTO', export_apply=False)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
