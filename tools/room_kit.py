# Shared bench for the insides of the three newer houses (room-hanok / room-stilt / room-adobe .blend.py, src/cabin.js):
# the room's own measures, its walls round their openings, and saving each room and each piece of furniture with its
# shade baked in. The textures and pieces of the house's outside are borrowed from its own script (borrow), so that a
# door inside is the door outside.
#   python3 tools/room-hanok.blend.py [--only key,key] [--preview DIR]   → public/assets/models/room-hanok.glb and
#   public/assets/models/cabin/<key>.glb (then tools/pack-models.mjs, which finds them by cabin.js and cabinFiles.js)
#
# The room's frame is the game's (cabin.js: metres, the floor FLOOR over the plot, the door on the front wall), here with
# z up and the front toward -y. Its parts are nodes named floor, wall_back, wall_front, wall_left, wall_right, roof.
import ast, re
import house_kit
from house_kit import *

ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None
def borrow(script):
    """a house's own textures, materials and pieces (all of its script but the part that builds it)"""
    src = open(os.path.join(ROOT, 'tools', f'{script}.blend.py')).read()
    src = src[:src.index('\nt1_')].replace('from house_kit import *', '')
    g = {**{k: v for k, v in vars(house_kit).items() if not k.startswith('__')}, '__file__': __file__, '__name__': script}
    exec(compile(src, script, 'exec'), g)
    return g
def textures(script, *names):
    """only some of a script's texture functions"""
    src = open(os.path.join(ROOT, 'tools', f'{script}.blend.py')).read(); g = dict(vars(house_kit))
    fns = [n for n in ast.parse(src).body if isinstance(n, ast.FunctionDef) and n.name.startswith('tex_')]
    exec(compile(ast.Module(fns, []), script, 'exec'), g)
    return [g[n] for n in names]

FL = 0.45                                        # the floor's top
X0, X1, Y0, Y1 = -2.8, 5.3, -3.2, 3.2            # the walls' inner faces
WH, K = 2.4, 0.5                                 # the walls' height, the roof's pitch
SPAN = {'front': (X0, X1), 'back': (X0, X1), 'left': (Y0, Y1), 'right': (Y0, Y1)}
WINS = {'front': [-1.25, 3.75], 'back': [-1.25, 1.25, 3.75], 'left': [0.0], 'right': [0.0]}
DOOR = (0.7, 1.8, 2.1)
def holes(wall):
    """[from, to, bottom, top] along a wall, over the floor"""
    return ([(DOOR[0], DOOR[1], 0.0, DOOR[2])] if wall == 'front' else []) + [(m - 0.55, m + 0.55, 0.95, 1.95) for m in WINS[wall]]
def at(wall, u, o, z):
    """u along the wall, o out from its inner face"""
    return {'front': V(u, Y0 - o, z), 'back': V(u, Y1 + o, z), 'left': V(X0 - o, u, z), 'right': V(X1 + o, u, z)}[wall]
IN = {'front': V(0, 1, 0), 'back': V(0, -1, 0), 'left': V(1, 0, 0), 'right': V(-1, 0, 0)}
def bx(mb, wall, u0, u1, z0, z1, o0, o1, m, col=None, tile=1.0, along=None):
    p, q = at(wall, u0, o0, z0), at(wall, u1, o1, z1); s = q - p
    if along == 'u': along = 'x' if wall in ('front', 'back') else 'y'
    box(mb, (p + q) / 2, (abs(s.x), abs(s.y), abs(s.z)), m, col=col, tile=tile, along=along)
def fill(wall, u0, u1, z0, z1):
    """a stretch of wall less its openings, as rectangles"""
    out = []; us = sorted({u0, u1, *[c for h in holes(wall) for c in h[:2] if u0 < c < u1]})
    for a, b in zip(us, us[1:]):
        h = next((h for h in holes(wall) if h[0] <= a + 1e-6 and h[1] >= b - 1e-6), None)
        if not h: out.append((a, b, z0, z1)); continue
        if FL + h[2] > z0: out.append((a, b, z0, min(z1, FL + h[2])))
        if FL + h[3] < z1: out.append((a, b, max(z0, FL + h[3]), z1))
    return out
def cloth_(mb, rows, m, n, col=(1, 1, 1), uvs=None, gap=0.003):
    """a hanging cloth, seen from both sides (n: straight through it): two sheets a hair apart"""
    n = Vector(n)
    for s in (1, -1): loft(mb, [[p + n * gap * s for p in r] for r in rows], m, col, toward=n * s, uvs=uvs)
slope = lambda y: FL + WH + K * max(0.0, Y1 - abs(y))

# ================================================================ the shade, and out
DIRS = [(math.sqrt((i + 0.5) / 18) * math.cos(i * 2.399963), math.sqrt((i + 0.5) / 18) * math.sin(i * 2.399963), math.sqrt(1 - (i + 0.5) / 18)) for i in range(18)]
def bake(objs, maxd, strength, floor=None, skip=()):
    """skip: materials too small to throw a shade (hinges, pulls: a corner under one would go dark across its whole board)"""
    verts, polys = [], []
    for o in objs:
        no = {i for i, m in enumerate(o.data.materials) if m.name in skip}
        base = len(verts); verts.extend([v.co.copy() for v in o.data.vertices]); polys.extend([[base + i for i in p.vertices] for p in o.data.polygons if p.material_index not in no])
    if floor is not None: base = len(verts); verts += [V(-9, -9, floor), V(9, -9, floor), V(9, 9, floor), V(-9, 9, floor)]; polys.append([base, base + 1, base + 2, base + 3])
    tree = BVHTree.FromPolygons(verts, polys)
    for o in objs:
        me = o.data; vao = []
        for v in me.vertices:
            n = v.normal.copy()
            if n.length < 0.5: vao.append(1.0); continue
            t1 = n.orthogonal().normalized(); t2 = n.cross(t1); p = v.co + n * 0.006; occ = 0.0
            for dx, dy, dz in DIRS:
                hit = tree.ray_cast(p, t1 * dx + t2 * dy + n * dz, maxd)
                if hit[0] is not None: occ += 1 - hit[3] / maxd
            vao.append(max(0.3, 1 - strength * occ / len(DIRS)))
        ca = me.color_attributes['Col']; N = len(me.loops)
        cols = np.zeros(N * 4, dtype=np.float32); ca.data.foreach_get('color', cols); cols = cols.reshape(N, 4)
        vi = np.zeros(N, dtype=np.int32); me.loops.foreach_get('vertex_index', vi)
        cols[:, :3] *= np.array(vao, dtype=np.float32)[vi][:, None]; ca.data.foreach_set('color', cols.ravel())
def export(objs, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_image_format='JPEG', export_jpeg_quality=82, export_apply=False)
DONE = {}                                        # what was made: name → its objects
OUT = os.path.join(PREVIEW, 'models') if PREVIEW else os.path.join(ROOT, 'public', 'assets', 'models')
def room(name, objs):
    if ONLY and name not in ONLY: return
    bake(objs, 0.9, 0.8); export(objs, os.path.join(OUT, f'{name}.glb')); DONE[name] = objs
    print(name, 'triangles', sum(len(p.vertices) - 2 for o in objs for p in o.data.polygons), os.path.getsize(os.path.join(OUT, f'{name}.glb')) // 1024, 'KB')
def piece(key, make, hang=False, skip=()):
    """one piece of furniture: on z = 0, its front toward -y, its middle at the origin"""
    if ONLY and key not in ONLY: return
    mb = MB(); make(mb); o = mb.object(key); bake([o], 0.35, 0.8, None if hang else 0.0, skip)
    export([o], os.path.join(OUT, 'cabin', f'{key}.glb')); DONE[key] = [o]
    P = [v.co for v in o.data.vertices]; lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]
    print(f'{key}: w {hi[0] - lo[0]:.2f} d {hi[1] - lo[1]:.2f} h {hi[2] - lo[2]:.2f} from {lo[2]:.2f} middle {(hi[0] + lo[0]) / 2:.3f} {(hi[1] + lo[1]) / 2:.3f}  {sum(len(p.vertices) - 2 for p in o.data.polygons)} triangles', os.path.getsize(os.path.join(OUT, 'cabin', f'{key}.glb')) // 1024, 'KB')
def look(name, eye, tgt, show, lens=24, hide=(), res=(960, 640), lamp=(1.2, 0, 2.7), power=60):
    """a render of what is in show: names of DONE, or (name, x, y, turn, z) for a piece set down in the room"""
    if not PREVIEW or SHOTS and name not in SHOTS: return
    for o in scene.objects: o.hide_render = True
    made = []
    for s in show:
        n, x, y, r, z = s if isinstance(s, tuple) else (s, 0, 0, 0, 0)
        for o in DONE.get(n, []):
            if o.name in hide: continue
            c = o.copy(); scene.collection.objects.link(c); c.hide_render = False; c.location = (x, y, z); c.rotation_euler = (0, 0, r); made.append(c)
    L = bpy.data.objects.new('L', bpy.data.lights.new('L', 'POINT')); L.data.energy = power; L.data.color = (1, 0.86, 0.7); L.data.shadow_soft_size = 0.5; L.location = lamp; scene.collection.objects.link(L)
    w = bpy.data.worlds.new('w'); scene.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs['Color'].default_value = (0.8, 0.85, 0.95, 1); w.node_tree.nodes['Background'].inputs['Strength'].default_value = 1.0
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.lens = lens; cam.location = Vector(eye); cam.rotation_euler = (Vector(tgt) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.render.engine = 'CYCLES'; scene.cycles.samples = 24; scene.cycles.use_denoising = True; scene.cycles.max_bounces = 3
    scene.render.resolution_x, scene.render.resolution_y = res; scene.view_settings.view_transform = 'Standard'
    scene.render.filepath = os.path.join(PREVIEW, name + '.png'); bpy.ops.render.render(write_still=True)
    for o in made + [L, cam]: bpy.data.objects.remove(o)
