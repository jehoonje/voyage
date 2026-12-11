# The jungle's ferns (src/grass.js), from Poly Haven's "Fern 02" (CC0, https://polyhaven.com/a/fern_02), made light
# enough to grow by the hundred on a phone: run with bpy (Blender as a module, python3.11):
#
#     python3.11 tools/fern.blend.py SOURCE.blend DIFFUSE.jpg ALPHA.png
#
# (the 1k .blend and its diffuse and alpha maps as Poly Haven gives them). Writes public/assets/models/fern.glb:
#   fern_a, fern_b   two of its clumps, each cut down to a few hundred triangles, standing on y = 0 with their
#                    height 1 (grass.js scales each one), centred on their own footprint
#   one material     the diffuse with the alpha map folded in, 512 px (the normal and roughness maps are not used:
#                    the grass shader lights by its own simple rule)
import sys, os
import numpy as np
import bpy

SRC, DIFF, ALPHA = sys.argv[-3:]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'assets', 'models', 'fern.glb')
TRIS = 300            # per clump
KEEP = {'fern_02_a': 'fern_a', 'fern_02_d': 'fern_b'}   # the two smaller, rounder clumps (b and c are big sprawls)

bpy.ops.wm.open_mainfile(filepath=SRC, load_ui=False, use_scripts=False)

# the texture: colour + alpha in one 512 px PNG
def load(path):
    im = bpy.data.images.load(path); im.colorspace_settings.name = 'Non-Color'
    px = np.array(im.pixels[:], dtype=np.float32).reshape(im.size[1], im.size[0], im.channels); return px
d = load(DIFF); a = load(ALPHA)
rgba = np.concatenate([d[..., :3], a[..., :1]], axis=-1)
img = bpy.data.images.new('fern', 1024, 1024, alpha=True); img.alpha_mode = 'STRAIGHT'
img.pixels.foreach_set(rgba.ravel()); img.scale(512, 512); img.file_format = 'PNG'; img.pack()
mat = bpy.data.materials.new('fern'); mat.use_nodes = True
nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']
tx = nt.nodes.new('ShaderNodeTexImage'); tx.image = img
nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color']); nt.links.new(tx.outputs['Alpha'], bsdf.inputs['Alpha'])

keep = []
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o.name not in KEEP: bpy.data.objects.remove(o); continue
    bpy.context.view_layer.objects.active = o
    tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = min(1.0, TRIS / tris); m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    o.data.materials.clear(); o.data.materials.append(mat)
    # standing on its own footprint's middle at z = 0, height 1
    vs = np.array([v.co[:] for v in o.data.vertices]); lo, hi = vs.min(0), vs.max(0)
    mid = (lo + hi) / 2; h = hi[2] - lo[2]
    for v in o.data.vertices:
        v.co.x = (v.co.x - mid[0]) / h; v.co.y = (v.co.y - mid[1]) / h; v.co.z = (v.co.z - lo[2]) / h
    o.location = (0, 0, 0); o.rotation_euler = (0, 0, 0); o.scale = (1, 1, 1)
    o.name = o.data.name = KEEP[o.name]
    print(o.name, 'tris', sum(len(p.vertices) - 2 for p in o.data.polygons), 'footprint', round((hi[0] - lo[0]) / h, 2), 'x', round((hi[1] - lo[1]) / h, 2))
    keep.append(o)

for o in keep: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_yup=True, export_animations=False,
                          export_image_format='AUTO', export_apply=False, export_normals=False)
print('wrote', OUT, os.path.getsize(OUT) // 1024, 'KB')
