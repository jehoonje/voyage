# Restyles the hammock and spyglass models to the game's look (run with bpy: python tools/props.blend.py hammock|spyglass in.glb out.glb).
#
# Both come as soft, clay-like models with a painted 2048² atlas plus normal and metal/rough maps. The game is
# matte and flat-shaded on a weathered palette (see treehouse.blend.py), so:
#   · the atlas is graded the same way as the treehouse cabin: candy pastels → sun-worn cloth and wood, the
#     sky blue → the game's muted teal, the bright gold → old brass; then shrunk to 512²;
#   · the normal and metal/rough maps go (the game's Lambert materials use colour only);
#   · the mesh is thinned (it is a small prop: a third of the triangles reads the same at play distance);
#   · the spyglass, which lies on its side, gets a turned wooden post and a brass yoke to stand on, tilted a
#     little up, so it can be bolted to a railing and looked through.
import sys, math, colorsys
import bpy, bmesh
from mathutils import Vector, Matrix

KIND, SRC, OUT = sys.argv[-3:]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
scene = bpy.context.scene
body = [o for o in scene.objects if o.type == 'MESH'][0]

# ---------------------------------------------------------------- the atlas
img = [i for i in bpy.data.images if 'basecolor' in i.name][0]
W, H = img.size
px = list(img.pixels[:])
for i in range(0, len(px), 4):
    r, g, b = px[i:i + 3]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    hd = h * 360
    if hd < 14 or hd > 340:            # salmon and pink → faded terracotta
        h = 9 / 360; s = min(1, s * 0.95); v *= 0.8
    elif 185 < hd < 250:               # sky blue → the game's teal, muted
        h = 172 / 360; s *= 0.7; v *= 0.78
    elif 38 <= hd <= 60 and s > 0.4:   # bright gold → old brass
        h = 40 / 360; s *= 0.72; v *= 0.8
    elif 14 <= hd < 38 and s > 0.35:   # orange woods and rope → weathered
        s *= 0.62; v *= 0.8
    else:                              # cream cloth, pale wood
        s *= 0.8; v *= 0.88
    px[i:i + 3] = colorsys.hsv_to_rgb(h, s, v)
img.pixels[:] = px

def texel_find(test):
    """a UV in the graded atlas whose colour passes test(h, s, v) (in the middle of a patch of it)"""
    best = None
    for y in range(64, H - 64, 16):
        for x in range(64, W - 64, 16):
            ok = True
            for dx, dy in ((0, 0), (-6, 0), (6, 0), (0, -6), (0, 6)):
                k = ((y + dy) * W + x + dx) * 4
                h, s, v = colorsys.rgb_to_hsv(*px[k:k + 3])
                if not test(h * 360, s, v): ok = False; break
            if ok: return ((x + 0.5) / W, (y + 0.5) / H)
    return best

img.scale(512, 512)
mat = body.data.materials[0]
nt = mat.node_tree
for n in list(nt.nodes):
    if (n.type == 'TEX_IMAGE' and n.image is not img) or n.type in ('NORMAL_MAP', 'SEPARATE_COLOR'): nt.nodes.remove(n)
bs = nt.nodes['Principled BSDF']; bs.inputs['Metallic'].default_value = 0; bs.inputs['Roughness'].default_value = 0.9

# ---------------------------------------------------------------- fewer triangles
dec = body.modifiers.new('thin', 'DECIMATE'); dec.ratio = 0.4 if KIND == 'hammock' else 0.5
bpy.context.view_layer.objects.active = body; body.select_set(True)
bpy.ops.object.modifier_apply(modifier='thin')

# ---------------------------------------------------------------- the spyglass's stand
if KIND == 'spyglass':
    # the tube lies along x, 0.44 long, resting on z = 0; tilt it up a little about its middle
    lo = min((body.matrix_world @ v.co).z for v in body.data.vertices)
    hi = max((body.matrix_world @ v.co).z for v in body.data.vertices)
    mid = (lo + hi) / 2
    body.data.transform(Matrix.Translation((0, 0, -mid)))
    body.data.transform(Matrix.Rotation(math.radians(9), 4, 'Y'))  # the wide lens (−x) tipped up, the eyepiece (+x) low
    POST = 0.42  # the tube's axis this high above the foot
    body.data.transform(Matrix.Translation((0, 0, POST)))
    wood = texel_find(lambda h, s, v: 12 <= h <= 34 and s > 0.25 and 0.2 < v < 0.5)
    brass = texel_find(lambda h, s, v: 35 <= h <= 50 and s > 0.4 and v > 0.55)
    print('stand colours at', wood, brass)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    def piece(geom, uv):
        for f in geom:
            if isinstance(f, bmesh.types.BMFace):
                for l in f.loops: l[uvl].uv = uv
    def cyl(r1, r2, z0, z1, seg=10, uv=wood, x=0.0, y=0.0):
        res = bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r1, radius2=r2, depth=z1 - z0,
                                    matrix=Matrix.Translation((x, y, (z0 + z1) / 2)))
        faces = {f for v in res['verts'] for f in v.link_faces}
        piece(faces, uv)
    cyl(0.07, 0.06, 0.0, 0.03)            # a foot plate, screwed to the rail
    cyl(0.026, 0.02, 0.03, POST - 0.07)   # the turned post
    cyl(0.032, 0.032, 0.12, 0.15, uv=brass)  # a brass ring on it
    cyl(0.03, 0.03, POST - 0.09, POST - 0.06, uv=brass)  # the swivel
    for side in (-1, 1):                  # the yoke's two arms, either side of the tube
        cyl(0.009, 0.009, POST - 0.07, POST + 0.005, seg=6, uv=brass, y=side * 0.045)
    res = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, POST - 0.072)) @ Matrix.Diagonal((0.03, 0.1, 0.012, 1)))
    piece({f for v in res['verts'] for f in v.link_faces}, brass)
    me = bpy.data.meshes.new('stand'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = False
    stand = bpy.data.objects.new('stand', me); scene.collection.objects.link(stand)
    me.materials.append(mat)
    body.select_set(True); stand.select_set(True); bpy.context.view_layer.objects.active = body
    bpy.ops.object.join()

print(KIND, 'triangles', sum(len(p.vertices) - 2 for p in body.data.polygons))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True,
                          export_image_format='JPEG', export_jpeg_quality=85)
print('wrote', OUT)
