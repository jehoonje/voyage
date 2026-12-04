# Restyles a treehouse model to the game's look (run with bpy: python tools/treehouse.blend.py in.glb bark.png leaf.png out.glb).
#
# The source is a soft, clay-like model: blob crowns, a smooth brown trunk, a pastel cabin. The game's trees are
# bark-textured trunks with crowns of many alpha-cut leaf cards (treeModels.js), so:
#   · the trunk and branches keep their shape but wear the game's own bark texture (textures.js barkBrown),
#     wrapped around each limb, with the height-darkening the game bakes into its trees;
#   · every leaf blob is replaced by a crown of leaf cards built exactly as treeModels.js crown() builds them
#     (cards mostly near the surface and facing out, normals pointing out of the crown, darker inside and
#     below), with the broadleaf texture, cut out by alpha;
#   · the cabin keeps its painted texture, toned down from pastel to the weathered woods and terracotta of
#     the world, and the flat-coloured details (deck, door, trim) are moved onto the game's palette.
# Materials named *_vc carry their shading in vertex colours (glb.js keeps them).
import sys, math, random, colorsys
import bpy, bmesh
from mathutils import Vector, Matrix

SRC, BARK, LEAF, OUT = sys.argv[-4:]
random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene

def lin(h):  # sRGB hex → linear rgb
    return tuple(((int(h[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))

# ---------------------------------------------------------------- split the body and sort its pieces
body = bpy.data.objects['treehouse_body']
img = [i for i in bpy.data.images if 'basecolor' in i.name][0]
W, H = img.size
PX = list(img.pixels[:])
def texel(u, v):
    x = min(W - 1, max(0, int(u % 1 * W))); y = min(H - 1, max(0, int(v % 1 * H)))
    k = (y * W + x) * 4
    return PX[k:k + 3]

bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = body; body.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT')
parts = [o for o in scene.objects if o.name.startswith('treehouse_body')]
leaves, bark, house = [], [], []
for o in parts:
    me = o.data; uvl = me.uv_layers.active.data
    r = g = b = 0.0
    for p in me.polygons:
        u = sum(uvl[l].uv[0] for l in p.loop_indices) / p.loop_total; v = sum(uvl[l].uv[1] for l in p.loop_indices) / p.loop_total
        c = texel(u, v); r += c[0]; g += c[1]; b += c[2]
    n = max(1, len(me.polygons)); r, g, b = r / n, g / n, b / n
    h, s, val = colorsys.rgb_to_hsv(r, g, b); h *= 360
    if g > r and s > 0.15: leaves.append(o)
    elif 15 <= h <= 27 and s > 0.45 and val < 0.62: bark.append(o)
    else: house.append(o)
print('pieces: leaf', len(leaves), 'bark', len(bark), 'house', len(house))

# ---------------------------------------------------------------- materials
def image_mat(name, path, alpha=False, vc=True):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bsdf = nt.nodes['Principled BSDF']
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(path); tex.extension = 'REPEAT'
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    if alpha:
        nt.links.new(tex.outputs['Alpha'], bsdf.inputs['Alpha'])
        m.blend_method = 'CLIP'; m.alpha_threshold = 0.5
    bsdf.inputs['Roughness'].default_value = 0.9
    if vc:  # vertex colours multiply in (exported as COLOR_0; the exporter wants them on the base colour path)
        attr = nt.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
        mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'; mix.blend_type = 'MULTIPLY'; mix.inputs['Factor'].default_value = 1
        nt.links.new(tex.outputs['Color'], mix.inputs['A']); nt.links.new(attr.outputs['Color'], mix.inputs['B'])
        nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
    m.use_backface_culling = False
    return m

BARK_MAT = image_mat('bark_vc', BARK)
LEAF_MAT = image_mat('leaf_vc', LEAF, alpha=True)

def shade_layer(me):
    if 'Col' not in me.color_attributes: me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
    return me.color_attributes['Col']

# ---------------------------------------------------------------- bark: the game's texture around every limb
ys = [ (o.matrix_world @ v.co).z for o in bark for v in o.data.vertices ]
Y1 = max(ys) if ys else 1
for o in bark:
    me = o.data
    o.data.materials.clear(); o.data.materials.append(BARK_MAT)
    for p in me.polygons: p.material_index = 0
    pts = [o.matrix_world @ v.co for v in me.vertices]
    c = sum(pts, Vector()) / len(pts)
    # the limb's own axis (principal direction), so a branch's bark runs along it like a trunk's
    cov = [[0.0] * 3 for _ in range(3)]
    for p in pts:
        d = p - c
        for i in range(3):
            for j in range(3): cov[i][j] += d[i] * d[j]
    ax = Vector((0, 0, 1))
    for _ in range(30):
        ax = Vector([sum(cov[i][j] * ax[j] for j in range(3)) for i in range(3)]).normalized()
    ref = Vector((1, 0, 0)) if abs(ax.x) < 0.9 else Vector((0, 1, 0))
    e1 = (ref - ax * ref.dot(ax)).normalized(); e2 = ax.cross(e1)
    col = shade_layer(me)           # add the colour layer first: adding one reallocates the mesh's loop data
    uv = me.uv_layers.active.data
    for poly in me.polygons:
        us = []
        for li in poly.loop_indices:
            w = o.matrix_world @ me.vertices[me.loops[li].vertex_index].co
            d = w - c
            a = math.atan2(d.dot(e2), d.dot(e1)) / (2 * math.pi) + 0.5
            us.append([a * 2.0, d.dot(ax) / 1.6])
        # no seam smear: keep a face's u values on one side of the wrap
        if max(x[0] for x in us) - min(x[0] for x in us) > 1.0:
            for x in us:
                if x[0] < 1.0: x[0] += 2.0
        for li, (u, v) in zip(poly.loop_indices, us):
            uv[li].uv = (u, v)
            z = (o.matrix_world @ me.vertices[me.loops[li].vertex_index].co).z
            k = 0.55 + 0.5 * min(1, z / max(1, Y1 * 0.6))          # barkGeometry(): darker at the foot
            col.data[li].color = (k, k, k, 1)

# ---------------------------------------------------------------- crowns: leaf cards, as treeModels.js crown() makes them
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def rand_unit():
    z = random.random() * 2 - 1; a = random.random() * 6.283; r = math.sqrt(1 - z * z)
    return Vector((math.cos(a) * r, math.sin(a) * r, z))  # Blender is z-up

crown_bm = bmesh.new()
uvL = crown_bm.loops.layers.uv.new('UVMap')
colL = crown_bm.loops.layers.float_color.new('Col')
normals = []  # per loop, in creation order
blobs = []
for o in leaves:
    pts = [o.matrix_world @ v.co for v in o.data.vertices]
    mn = Vector([min(p[i] for p in pts) for i in range(3)]); mx = Vector([max(p[i] for p in pts) for i in range(3)])
    blobs.append(((mn + mx) / 2, (mx - mn) / 2))
# many small blobs overlap into a few big masses: leave the smallest out (the big ones cover them)
blobs.sort(key=lambda b: -(b[1].x * b[1].y * b[1].z))
SIZE, OUT_BIAS, SIZE_VAR, AO = 1.5, 0.65, 0.4, (0.5, 1.1)
for center, radii in blobs:
    radii = Vector((max(radii.x, 0.6) * 1.08, max(radii.y, 0.6) * 1.08, max(radii.z, 0.5) * 1.1))
    area = 4 * math.pi * ((radii.x * radii.y) ** 1.6 + (radii.x * radii.z) ** 1.6 + (radii.y * radii.z) ** 1.6) ** (1 / 1.6) / 3 ** (1 / 1.6)
    count = max(5, int(area * 0.7))  # overlapping blobs: thinner per blob, so the whole stays as airy as the game's oaks
    for _ in range(count):
        d = rand_unit(); r = random.random() ** 0.4
        p = Vector((center.x + d.x * radii.x * r, center.y + d.y * radii.y * r, center.z + d.z * radii.z * r))
        sz = SIZE * (1 - SIZE_VAR / 2 + random.random() * SIZE_VAR)
        facing = (d * OUT_BIAS + rand_unit() * (1 - OUT_BIAS)).normalized()
        up = (d + Vector((0, 0, 0.6))).normalized()
        up = up - facing * up.dot(facing)
        up = up.normalized() if up.length > 1e-3 else Vector((0, 0, 1))
        side = up.cross(facing).normalized()
        base = p - up * (sz * 0.35)
        corners = [base - side * sz / 2, base + side * sz / 2, base + side * sz / 2 + up * sz, base - side * sz / 2 + up * sz]
        vs = [crown_bm.verts.new(c) for c in corners]
        f = crown_bm.faces.new(vs)
        for li, (loop, c, uvc) in enumerate(zip(f.loops, corners, ((0, 0), (1, 0), (1, 1), (0, 1)))):
            loop[uvL].uv = uvc
            q = min(1.0, math.sqrt(((c.x - center.x) / radii.x) ** 2 + ((c.y - center.y) / radii.y) ** 2 + ((c.z - center.z) / radii.z) ** 2))
            below = sstep(0.2, -0.8, (c.z - center.z) / radii.z)
            k = (AO[0] + (AO[1] - AO[0]) * q) * (1 - 0.25 * below)
            loop[colL] = (k, k, k, 1)
            normals.append(Vector(((c.x - center.x) / radii.x, (c.y - center.y) / radii.y, (c.z - center.z) / radii.z + 0.25)).normalized())
crown_me = bpy.data.meshes.new('crown')
crown_bm.to_mesh(crown_me); crown_bm.free()
for p in crown_me.polygons: p.use_smooth = True
crown_me.normals_split_custom_set(normals)  # leaves shade like one soft volume, as in the game
crown = bpy.data.objects.new('crown', crown_me); scene.collection.objects.link(crown)
crown_me.materials.append(LEAF_MAT)
print('crown cards', len(crown_me.polygons), 'from', len(blobs), 'blobs')
for o in leaves: bpy.data.objects.remove(o, do_unlink=True)

# ---------------------------------------------------------------- the cabin: from pastel to weathered
# the painted atlas, graded: less candy, more sun-worn wood and terracotta

graded = PX[:]
for i in range(0, len(graded), 4):
    r, g, b = graded[i:i + 3]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    hd = h * 360
    if hd < 16 or hd > 340:  # the pink-red roof → terracotta
        h = 8 / 360; s = min(1, s * 1.15); v *= 0.82
    elif 190 < hd < 250:     # the sky-blue door and windows → the game's teal, muted
        h = 172 / 360; s *= 0.75; v *= 0.8
    elif 20 <= hd <= 45 and s > 0.35:  # the bright orange planks and rails → sun-bleached wood
        s *= 0.55; v *= 0.8
    else:
        s *= 0.82; v *= 0.9  # other woods: a little greyer and darker
    graded[i:i + 3] = colorsys.hsv_to_rgb(h, s, v)
img.pixels[:] = graded
img.scale(1024, 1024)
mat_pbr = bpy.data.materials['treehouse_body_pbr']
nt = mat_pbr.node_tree
for n in list(nt.nodes):  # the game's matte materials use colour only: drop the normal and metal/rough maps
    if (n.type == 'TEX_IMAGE' and n.image is not img) or n.type == 'NORMAL_MAP': nt.nodes.remove(n)
bs = nt.nodes['Principled BSDF']; bs.inputs['Metallic'].default_value = 0; bs.inputs['Roughness'].default_value = 0.9
for o in house: o.name = 'cabin'

# the flat-coloured details onto the world's palette
PAL = {
    'treehouse_deck_wood_x': '8B6A48',   # sun-bleached planks
    'treehouse_beams_x': '4A3424',       # dark posts, like the bark
    'treehouse_door_blue_x': '3E8C82',   # the game's teal, muted
    'treehouse_frame_white_x': 'D9D2C3', # warm off-white trim
    'treehouse_leaves_dark_x': '4E6B2F', # planter greens
    'treehouse_flowers_x': 'D46A7E',
}
for name, hexc in PAL.items():
    m = bpy.data.materials.get(name)
    if m: m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (*lin(hexc), 1)
for m in bpy.data.materials:
    if m.use_nodes and 'Principled BSDF' in m.node_tree.nodes:
        m.node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0

# ---------------------------------------------------------------- export
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_image_format='AUTO', export_jpeg_quality=85, export_vertex_color='MATERIAL')
print('wrote', OUT)
