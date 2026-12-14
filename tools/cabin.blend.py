# The cabin room's furniture (src/cabin.js CATALOG) made ready for the game in Blender, headless:
#   pip install bpy --break-system-packages            (Blender as a Python module)
#   node tools/cabin-assets.mjs --fetch <dir>          (Poly Haven 1k glTFs, colour maps only, into <dir>/<id>/)
#   python3 tools/cabin.blend.py <dir> <out>           (this: one <key>.glb per piece into <out>)
#   node tools/cabin-assets.mjs --from <out>           (meshopt-packed into public/assets/models/cabin/, cabinFiles.js)
# Per piece: join to one object, decimate to a triangle budget, turn so its front faces Blender -Y (the game's +z),
# stand it on z=0 centred on its footprint, shrink colour maps to 512 px and soften them (less saturation, a touch
# warmer, lifted darks) to sit with the cabin's own tones, lamp glass and flames made a warm glow, a frame's glass
# dropped from over its picture. The game scales each to its catalog width.
import bpy, bmesh, json, os, sys, math
import numpy as np

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
IN, OUT = args[0], args[1]
only = set(args[2:])
# Poly Haven id → the catalog key, a triangle budget, a turn (degrees about up), and material handling
CFG = {
    'barrel_stove': {"key": "stove", "tris": 3000},
    'lantern_chandelier_01': {"key": "chandelier", "tris": 3000, "glow": ["_glass", "_lamp"]},
    'wooden_lantern_01': {"key": "woodLantern", "tris": 1500, "glow": ["_glass"]},
    'vintage_oil_lamp': {"key": "oilLantern", "tris": 1500, "glow": ["_flame", "_glass"]},
    'dining_table': {"key": "diningTable", "tris": 3000},
    'small_wooden_table_01': {"key": "smallTable", "tris": 1500},
    'wooden_table_02': {"key": "simpleTable", "tris": 3000},
    'painted_wooden_chair_01': {"key": "chair", "tris": 1500},
    'painted_wooden_bench': {"key": "bench", "tris": 1500},
    'ArmChair_01': {"key": "armchair", "tris": 3000},
    'vintage_day_bed': {"key": "bed", "tris": 3000},
    'wooden_display_shelves_01': {"key": "shelves", "tris": 3000, "turn": -90},
    'painted_wooden_cabinet': {"key": "cabinet", "tris": 3000},
    'wooden_crate_02': {"key": "crate", "tris": 1500, "turn": -90},
    'wall_clock': {"key": "clock", "tris": 1500},
    'throw_pillows_01': {"key": "pillows", "tris": 1500},
    'ceramic_pot': {"key": "pot", "tris": 1500},
    'wooden_bookshelf_worn': {"key": "bookcase", "tris": 3000},
    'painted_wooden_shelves': {"key": "paintedShelves", "tris": 3000},
    'potted_plant_04': {"key": "succulent", "tris": 1500},
    'planter_pot_clay': {"key": "clayPlanter", "tris": 1500},
    'wicker_basket_02': {"key": "basket", "tris": 1500},
    'wooden_axe': {"key": "axe", "tris": 1500, "turn": 90},
    'pot_enamel_01': {"key": "enamelPot", "tris": 1500},
    'hanging_picture_frame_01': {"key": "frame", "tris": 1500, "drop": ["_glass"]},
    'hanging_picture_frame_02': {"key": "print", "tris": 1500, "drop": ["_glass"]},
    'fancy_picture_frame_01': {"key": "painting", "tris": 1500},
    'Shelf_01': {"key": "tallShelf", "tris": 1500},
    'ornate_mirror_01': {"key": "mirror", "tris": 1500},
    'Rockingchair_01': {"key": "rockingChair", "tris": 3000},
    'painted_wooden_sofa': {"key": "woodSofa", "tris": 3000},
    'Sofa_01': {"key": "sofa", "tris": 3000},
    'Ottoman_01': {"key": "ottoman", "tris": 1500},
    'painted_wooden_stool': {"key": "stool", "tris": 1500},
    'painted_wooden_chair_02': {"key": "chair2", "tris": 1500},
    'painted_wooden_table': {"key": "paintedTable", "tris": 3000},
    'painted_wooden_nightstand': {"key": "nightstand", "tris": 1500},
    'side_table_01': {"key": "sideTable", "tris": 1500},
    'painted_wooden_cabinet_02': {"key": "hutch", "tris": 3000},
    'wooden_bucket_01': {"key": "bucket", "tris": 1500},
    'Ukulele_01': {"key": "ukulele", "tris": 1500},
}
os.makedirs(OUT, exist_ok=True)

def clean_gltf(path):
    """drop references to maps we did not download (normal, roughness, AO)"""
    d = json.load(open(path))
    base = os.path.dirname(path)
    missing = set()
    for i, im in enumerate(d.get('images', [])):
        if 'uri' in im and not os.path.exists(os.path.join(base, im['uri'])):
            missing.add(i)
    bad_tex = {i for i, t in enumerate(d.get('textures', [])) if t.get('source') in missing}
    for m in d.get('materials', []):
        for k in ('normalTexture', 'occlusionTexture', 'emissiveTexture'):
            if k in m and m[k]['index'] in bad_tex: del m[k]
        pbr = m.get('pbrMetallicRoughness', {})
        if 'metallicRoughnessTexture' in pbr and pbr['metallicRoughnessTexture']['index'] in bad_tex:
            del pbr['metallicRoughnessTexture']
        pbr['metallicFactor'] = 0.0
    out = path.replace('.gltf', '.clean.gltf')
    json.dump(d, open(out, 'w'))
    return out

def soften(img, size, sat, warm, lift):
    if img.source != 'FILE' or img.size[0] == 0: return
    w, h = img.size
    if max(w, h) > size:
        img.scale(size, max(1, round(h * size / w)))
    px = np.empty(img.size[0] * img.size[1] * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    p = px.reshape(-1, 4)
    rgb = p[:, :3]
    lum = (rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32))[:, None]
    rgb = lum + (rgb - lum) * sat                            # softer colour
    rgb = rgb * np.array([1 + warm, 1 + warm * 0.4, 1 - warm], dtype=np.float32)  # warmer
    rgb = lift + rgb * (1 - lift)                            # lift the darks a little
    p[:, :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px)
    img.update()

def tris_of(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)

for pid, cfg in CFG.items():
    if only and pid not in only: continue
    src = None
    for f in os.listdir(os.path.join(IN, pid)):
        if f.endswith('.gltf') and not f.endswith('.clean.gltf'): src = os.path.join(IN, pid, f)
    if not src: print('NOFILE', pid); continue
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=clean_gltf(src))
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    for o in bpy.context.scene.objects: o.select_set(o.type == 'MESH')
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM')
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for o in [o for o in bpy.context.scene.objects if o.type != 'MESH']: bpy.data.objects.remove(o)
    if len(meshes) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = pid
    drop = cfg.get('drop', [])
    if drop:   # parts not wanted at all (a frame's glass over its picture)
        bm = bmesh.new(); bm.from_mesh(ob.data)
        idx = {i for i, mm in enumerate(ob.data.materials) if mm and any(mm.name.lower().endswith(k) for k in drop)}
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.material_index in idx], context='FACES')
        bm.to_mesh(ob.data); bm.free()
        for i in sorted(idx, reverse=True): ob.data.materials.pop(index=i)
    before = tris_of(ob)
    budget = cfg.get('tris', 2500)
    if before > budget:
        m = ob.modifiers.new('dec', 'DECIMATE'); m.ratio = budget / before; m.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier='dec')
    # turn so the front faces -Y (in the game: +z)
    from mathutils import Matrix
    ob.data.transform(Matrix.Rotation(math.radians(cfg.get('turn', 0)), 4, 'Z'))
    # stand on z=0, centred on the footprint
    xs = [v.co.x for v in ob.data.vertices]; ys = [v.co.y for v in ob.data.vertices]; zs = [v.co.z for v in ob.data.vertices]
    off = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2, min(zs))
    for v in ob.data.vertices: v.co.x -= off[0]; v.co.y -= off[1]; v.co.z -= off[2]
    dims = (max(xs) - min(xs), max(ys) - min(ys), max(zs) - min(zs))
    # materials: no metal, glass and flames made simple
    for mat in ob.data.materials:
        if not mat or not mat.use_nodes: continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf: continue
        bsdf.inputs['Metallic'].default_value = 0.0
        nm = mat.name.lower()
        if any(nm.endswith(k) for k in cfg.get('glow', [])):          # lamp glass / flame: warm light
            for l in list(bsdf.inputs['Base Color'].links): mat.node_tree.links.remove(l)
            bsdf.inputs['Base Color'].default_value = (1.0, 0.85, 0.6, 1)
            bsdf.inputs['Emission Color'].default_value = (1.0, 0.62, 0.25, 1)
            bsdf.inputs['Emission Strength'].default_value = 0.5
            bsdf.inputs['Alpha'].default_value = 1.0
            for l in list(bsdf.inputs['Alpha'].links): mat.node_tree.links.remove(l)
        elif any(nm.endswith(k) for k in cfg.get('glass', [])):       # plain glass: a pale solid tint, no texture
            for l in list(bsdf.inputs['Base Color'].links): mat.node_tree.links.remove(l)
            for l in list(bsdf.inputs['Alpha'].links): mat.node_tree.links.remove(l)
            bsdf.inputs['Base Color'].default_value = (0.78, 0.82, 0.8, 1)
            bsdf.inputs['Alpha'].default_value = 1.0
    for img in bpy.data.images:
        soften(img, cfg.get('tex', 512), cfg.get('sat', 0.82), cfg.get('warm', 0.03), cfg.get('lift', 0.04))
        img.pack()
    out = os.path.join(OUT, f"{cfg['key']}.glb")
    bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=False, export_image_format='JPEG',
                              export_jpeg_quality=78, export_tangents=False, export_animations=False,
                              export_cameras=False, export_lights=False)
    print('DONE', pid, cfg['key'], before, '->', tris_of(ob), 'dims %.3f %.3f %.3f' % dims,
          'mats', len(ob.data.materials), '%d KB' % (os.path.getsize(out) // 1024))
