# The plazas' Christmas pieces (xmasParty.js), from the downloaded models, made light for a phone:
#
#   python3 tools/xmas.blend.py <in> <out>      (pip install bpy; then node tools/xmas-assets.mjs --from <out>)
#
# <in> holds the files as downloaded (Sketchfab's .usdz / .glb / .fbx, the gingerbread man's glTF folder):
#   game_ready_free_christmas_gifts.usdz, game_ready_free_christmas_candy_canes.usdz, Christmas_Tree_Balls.fbx (+ its
#   textures/ folder), Santa_Clauss_Sleigh.usdz, Curved_Red_Bench.usdz, stylized_street_light.glb,
#   gingerbread man gltf 512/
# Each one: its meshes stood on the ground (z up in Blender, y up in the file), made lighter where they are heavy,
# and every material down to its colour map (and the lamp's glow), at most 256 px — the game shades with Lambert and
# reads nothing else. Each part keeps its own name, so the game can pick one (a present, a cane, a bauble).
import bpy, bmesh, sys, os, glob
from mathutils import Vector

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
IN, OUT = os.path.abspath(args[0]), os.path.abspath(args[1])
os.makedirs(OUT, exist_ok=True)

def find(pat):
    got = sorted(glob.glob(os.path.join(IN, '**', pat), recursive=True))
    if not got: raise SystemExit('missing: ' + pat)
    return got[0]

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)

def load(path):
    if path.endswith('.usdz') or path.endswith('.usdc'): bpy.ops.wm.usd_import(filepath=path)
    elif path.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=path)
    else: bpy.ops.import_scene.gltf(filepath=path)
    for o in list(bpy.data.objects):
        if o.type != 'MESH': continue
    return [o for o in bpy.data.objects if o.type == 'MESH']

def bake(objs):
    """transforms into the vertices, each mesh its own object at the origin"""
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
    for o in objs:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in list(bpy.data.objects):
        if o.type != 'MESH': bpy.data.objects.remove(o)

def bounds(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    return Vector([min(p[i] for p in pts) for i in range(3)]), Vector([max(p[i] for p in pts) for i in range(3)])

def ground(objs, center=True):
    """stood on z = 0, centred on x, y (measured off the vertices: a mesh's bounding box can be stale)"""
    vs = [o.matrix_world @ v.co for o in objs for v in o.data.vertices]
    mn = Vector([min(v[i] for v in vs) for i in range(3)]); mx = Vector([max(v[i] for v in vs) for i in range(3)])
    off = Vector(((mn.x + mx.x) / 2 if center else 0, (mn.y + mx.y) / 2 if center else 0, mn.z))
    for o in objs:
        o.data.transform(__import__('mathutils').Matrix.Translation(-off))
        o.data.update()

def lighter(o, faces):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons) # (in triangles: the decimate counts those)
    if n <= faces: return
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = faces / n
    m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier=m.name)

def image_of(mat, socket):
    """the image feeding a Principled BSDF socket (through any normal-map or mix node in between)"""
    if not mat or not mat.use_nodes: return None
    bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf or socket not in bsdf.inputs: return None
    seen, todo = set(), [l.from_node for l in bsdf.inputs[socket].links]
    while todo:
        n = todo.pop()
        if n in seen: continue
        seen.add(n)
        if n.type == 'TEX_IMAGE' and n.image: return n.image
        for i in n.inputs: todo += [l.from_node for l in i.links]
    return None

def plain(mat, size=256, glow=False, fallback=None):
    """the material down to its colour map (shrunk), and its glow for the lamp"""
    col = image_of(mat, 'Base Color') or fallback
    emi = image_of(mat, 'Emission Color') if glow else None
    tint = None
    if not col and mat and mat.use_nodes:
        b = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if b: tint = tuple(b.inputs['Base Color'].default_value)
    nt = mat.node_tree
    for n in list(nt.nodes): nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    b.inputs['Roughness'].default_value = 0.8
    b.inputs['Metallic'].default_value = 0.0
    nt.links.new(b.outputs[0], out.inputs[0])
    for img, sock in ((col, 'Base Color'), (emi, 'Emission Color')):
        if not img: continue
        if max(img.size) > size: img.scale(size, size) if img.size[0] == img.size[1] else img.scale(size, max(1, int(img.size[1] * size / img.size[0])))
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = img
        nt.links.new(t.outputs['Color'], b.inputs[sock])
    if emi: b.inputs['Emission Strength'].default_value = 1.0
    if tint and not col: b.inputs['Base Color'].default_value = tint

def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
                              export_image_format='JPEG', export_jpeg_quality=68, export_materials='EXPORT',
                              export_normals=True, export_texcoords=True, export_apply=True, export_animations=False)
    print('wrote', name, os.path.getsize(path) // 1024, 'kB', sum(len(o.data.polygons) for o in objs), 'faces')

def piece(name, path, faces=None, size=256, glow=False, rename=None, center=True, fallback=None, each=False):
    fresh()
    objs = load(path)
    bake(objs)
    objs = [o for o in bpy.data.objects if o.type == 'MESH']
    total = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in objs)
    if faces and total > faces:
        for o in objs: lighter(o, max(60, int(len(o.data.polygons) * faces / total)))
    for m in {s.material for o in objs for s in o.material_slots if s.material}: plain(m, size, glow, fallback)
    if each: # each part about its own middle, its foot on z = 0 (the game places them one by one)
        for o in objs: ground([o])
    else: ground(objs, center)
    if rename:
        for o in objs: o.name = rename(o.name)
    export(name, objs)

# the presents: four, and a heap of them (each its own part)
piece('gifts', find('*christmas_gifts*.usdz'), faces=3000, each=True,
      rename=lambda n: 'gift_extra' if 'Extra' in n else 'gift_' + n.split('Gift_')[1][:2])
# the candy canes: six, each a part
piece('canes', find('*candy_canes*.usdz'), each=True, rename=lambda n: 'cane_' + n.split('Cane_')[1][:2])
# the baubles: twelve, each a part (their colour map from the textures folder beside the .fbx)
fresh()
objs = load(find('*Tree_Balls.fbx'))
bake(objs)
objs = [o for o in bpy.data.objects if o.type == 'MESH']
for o in objs: lighter(o, 160)
img = bpy.data.images.load(find('*Tree_Balls_BaseColor.png'))
for m in {s.material for o in objs for s in o.material_slots if s.material}: plain(m, 256, fallback=img)
for o in objs: o.name = 'ball_' + o.name.split('_')[-1]
# each bauble about its own middle, hanging from its cap (the game hangs them on the branches)
for o in objs:
    mn, mx = bounds([o])
    o.data.transform(__import__('mathutils').Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, (mn.z + mx.z) / 2))))
export('balls', objs)
# the sleigh with its presents, and the plaza's lamp post and bench
piece('sleigh', find('*Sleigh*.usdz'), faces=7000)
piece('light', find('*street_light*.glb'), faces=2500, glow=True)
piece('bench', find('*Bench*.usdz'), faces=2500)
# the gingerbread man: the lightest of his three bakes ('b'), stood up on the ground
fresh()
bpy.ops.import_scene.gltf(filepath=find('gingebreadman b.gltf'))
parts = [o for o in bpy.data.objects if o.type == 'MESH']
for o in parts: o.name = 'ginger'
bake(parts)
parts = [o for o in bpy.data.objects if o.type == 'MESH']
for m in {s.material for o in parts for s in o.material_slots if s.material}: plain(m, 128)
import math
for o in parts: # (it comes lying on its back: stood up, its face to the front; its feet on z = 0, measured off its vertices)
    o.data.transform(__import__('mathutils').Matrix.Rotation(math.radians(90), 4, 'X'))
    vs = [v.co for v in o.data.vertices]
    mn = Vector([min(v[i] for v in vs) for i in range(3)]); mx = Vector([max(v[i] for v in vs) for i in range(3)])
    o.data.transform(__import__('mathutils').Matrix.Translation(-Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))))
    o.data.update()
export('ginger', parts)
