# Rigs and animates the swamps' birds in Blender (the models are Sketchfab's, CC BY 4.0: "Great blue heron" by
# faerbogdan99 and "Crane Male 001" by pitopuy — both came as still meshes):
#   · a skeleton for each: body, tail, a neck in two and the head; each leg in three (thigh, the long shank, the foot);
#     each wing in three (arm, forearm, hand);
#   · the heron stands with its wings folded into its flanks, so it is given wings to fly with: the crane's, tinted
#     the heron's blue-grey and fitted to its shoulders. Folded, they are drawn in to nothing (its own folded wings
#     show); in flight they open out;
#   · the crane's wings are spread in its file: folding them sweeps them back along the body, the outer parts drawn in;
#   · its motions, keyframed on that skeleton: Idle (wings folded, the head turning a little), Walk (one leg and then
#     the other, the shank folding as each foot comes forward, the head bobbing), Fly (wing beats, legs trailed behind;
#     the crane's neck stretched out, the heron's drawn back in an S) and Glide (wings held out).
#   Between them the game crossfades (swampLife.js): from Glide to Walk the wings fold as the bird comes down.
#
#   python3 tools/swamp-birds.blend.py heron.glb crane.glb out-dir/
import sys, math, os
import bpy, bmesh
from mathutils import Matrix, Vector

HERON_IN, CRANE_IN, OUT = sys.argv[-3], sys.argv[-2], sys.argv[-1]
FPS = 30

def fresh():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = FPS

def load(path, tag):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    objs = [o for o in bpy.data.objects if o not in before and o.type == 'MESH']
    for o in objs:  # apply the file's transforms into the vertices, then let go of its empties
        o.data.transform(o.matrix_world)
        o.parent = None; o.matrix_world = Matrix.Identity(4)
        o['src'] = tag
    for o in [o for o in bpy.data.objects if o not in before and o.type != 'MESH']: bpy.data.objects.remove(o)
    return objs

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = name; o.data.name = name
    return o

def mark(o, name, pred):
    """a vertex group of the vertices for which pred(co) is true"""
    g = o.vertex_groups.get(name) or o.vertex_groups.new(name=name)
    idx = [v.index for v in o.data.vertices if pred(v.co)]
    if idx: g.add(idx, 1.0, 'REPLACE')
    return g

def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length

def rig(o, J, name, regions):
    """J: joint name → Vector; regions(co, flags) → list of bone names a vertex may follow"""
    bones = [('hips', 'hips', 'chest', None), ('chest', 'chest', 'neck0', 'hips'), ('neck0', 'neck0', 'neck1', 'chest'),
             ('neck1', 'neck1', 'head', 'neck0'), ('head', 'head', 'bill', 'neck1'), ('tail', 'hips', 'tail', 'hips')]
    for s, S in ((1, 'R'), (-1, 'L')):
        bones += [('thigh_' + S, 'hip_' + S, 'knee_' + S, 'hips'), ('shank_' + S, 'knee_' + S, 'ankle_' + S, 'thigh_' + S),
                  ('foot_' + S, 'ankle_' + S, 'toe_' + S, 'shank_' + S),
                  ('arm_' + S, 'shoulder_' + S, 'elbow_' + S, 'chest'), ('fore_' + S, 'elbow_' + S, 'wrist_' + S, 'arm_' + S),
                  ('hand_' + S, 'wrist_' + S, 'tip_' + S, 'fore_' + S)]
    arm = bpy.data.armatures.new(name); ao = bpy.data.objects.new(name, arm)
    bpy.context.scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    for n, a, b, p in bones:
        eb = arm.edit_bones.new(n); eb.head = J[a]; eb.tail = J[b]
        if (eb.tail - eb.head).length < 1e-4: eb.tail = eb.head + Vector((0, 0, 0.02))
        if p: eb.parent = arm.edit_bones[p]
    bpy.ops.object.mode_set(mode='OBJECT')
    segs = {n: (J[a], J[b]) for n, a, b, p in bones}
    groups = {n: o.vertex_groups.new(name=n) for n, *_ in bones}
    wing = o.vertex_groups.get('wing')
    for v in o.data.vertices:
        isw = wing is not None and any(g.group == wing.index for g in v.groups)
        allowed = regions(v.co, isw)
        ds = sorted((seg_dist(v.co, *segs[n]), n) for n in allowed)[:3]
        d0 = ds[0][0]
        ws = [(1.0 / (d ** 4 + 1e-8), n) for d, n in ds if d < d0 * 1.6 + 0.01]
        tot = sum(w for w, _ in ws)
        for w, n in ws: groups[n].add([v.index], w / tot, 'REPLACE')
    if wing: o.vertex_groups.remove(wing)
    o.parent = ao
    m = o.modifiers.new('arm', 'ARMATURE'); m.object = ao
    return ao

# ------------------------------------------------------------------------------------------------- motions
SIDE, FWD, UP = Vector((1, 0, 0)), Vector((0, -1, 0)), Vector((0, 0, 1))

def bake_all(ao, motions):
    P = ao.pose.bones
    for pb in P: pb.rotation_mode = 'QUATERNION'
    order = []
    def walk(pb):
        order.append(pb)
        for c in pb.children: walk(c)
    for pb in P:
        if pb.parent is None: walk(pb)
    ao.animation_data_create()
    for name, secs, fn in motions:
        act = bpy.data.actions.new(name); ao.animation_data.action = act
        n = max(1, int(round(secs * FPS)))
        for f in range(n + 1):
            ph = 2 * math.pi * f / n
            rots, scales = {}, {}
            fn(rots, scales, ph)
            for pb in P:
                pb.matrix_basis = Matrix.Identity(4)
            bpy.context.view_layer.update()
            for pb in order:
                r = rots.get(pb.name)
                if r:
                    m = pb.matrix.copy(); h = m.to_translation(); R = Matrix.Identity(4)
                    for axis, ang in r: R = Matrix.Rotation(ang, 4, axis) @ R
                    pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ m
                    bpy.context.view_layer.update()
                if pb.name in scales: pb.scale = Vector([scales[pb.name]] * 3)
            bpy.context.view_layer.update()
            for pb in P:
                pb.keyframe_insert('rotation_quaternion', frame=f)
                pb.keyframe_insert('location', frame=f)
                pb.keyframe_insert('scale', frame=f)
        act.use_fake_user = True

def add(rots, b, axis, ang): rots.setdefault(b, []).append((axis, ang))

def wings_open(rots, scales, up, lag=0.0, flap=0.0, ph=0.0):
    """a wingbeat: a long, full downstroke with the wing spread wide, and an upstroke with the outer wing drawn in and
    swept back (as a real bird's does, to slip up through the air), the forearm and hand following the arm a little late"""
    for s, S in ((1, 'R'), (-1, 'L')):
        beat = math.sin(ph)                     # +1 top of the stroke, -1 bottom
        rising = max(0.0, math.cos(ph))         # how much of the upstroke this is
        add(rots, 'arm_' + S, FWD, s * (up + flap * beat))
        add(rots, 'fore_' + S, FWD, s * flap * 0.5 * math.sin(ph - 0.8))
        add(rots, 'hand_' + S, FWD, s * flap * 0.45 * math.sin(ph - 1.4))
        if flap:
            add(rots, 'fore_' + S, UP, s * 0.45 * rising)   # drawn in on the way up
            add(rots, 'hand_' + S, UP, s * 0.6 * rising)
            add(rots, 'arm_' + S, SIDE, -0.12 * beat)       # the wing's front edge leads on the way down

def wings_folded(rots, scales, hide):
    for s, S in ((1, 'R'), (-1, 'L')):
        if hide:  # (the heron: its own folded wings show; the flying ones are drawn in to nothing)
            scales['arm_' + S] = 0.02
            continue
        add(rots, 'arm_' + S, UP, s * 1.45)     # swept back along the body
        add(rots, 'arm_' + S, FWD, -s * 0.28)   # and down along the flank
        scales['fore_' + S] = 0.55; scales['hand_' + S] = 0.6

def legs_trailed(rots):
    for S in ('R', 'L'):
        add(rots, 'thigh_' + S, SIDE, 1.25)     # back under the tail
        add(rots, 'foot_' + S, SIDE, 0.6)

def make_motions(kind):
    hide = kind == 'heron'
    def neck_fly(rots):
        if kind == 'crane':  # neck stretched straight out ahead, the head level
            add(rots, 'neck0', SIDE, 1.15); add(rots, 'neck1', SIDE, 0.25); add(rots, 'head', SIDE, -1.2)
        else:                # the heron draws its neck back in an S
            add(rots, 'neck0', SIDE, 0.35); add(rots, 'neck1', SIDE, -0.55); add(rots, 'head', SIDE, 0.15)
    def idle(rots, scales, ph):
        wings_folded(rots, scales, hide)
        add(rots, 'neck1', UP, math.sin(ph) * 0.18); add(rots, 'head', UP, math.sin(ph * 2 + 1) * 0.12)
        add(rots, 'neck0', SIDE, math.sin(ph) * 0.03)
    def walk(rots, scales, ph):
        wings_folded(rots, scales, hide)
        for S, off in (('R', 0.0), ('L', math.pi)):
            p = ph + off
            add(rots, 'thigh_' + S, SIDE, -0.42 * math.sin(p))                # forward (-) and back
            lift = max(0.0, math.cos(p))
            add(rots, 'shank_' + S, SIDE, 0.75 * lift)                         # the shank folds as the foot comes forward
            add(rots, 'foot_' + S, SIDE, -0.5 * lift)
        add(rots, 'neck0', SIDE, math.sin(ph * 2) * 0.1)                     # the head bobs with each step
        add(rots, 'head', SIDE, -math.sin(ph * 2) * 0.08)
    def fly(rots, scales, ph):
        legs_trailed(rots); neck_fly(rots)
        wings_open(rots, scales, 0.1, flap=0.78, ph=ph)
    def glide(rots, scales, ph):
        legs_trailed(rots); neck_fly(rots)
        wings_open(rots, scales, 0.06 + math.sin(ph) * 0.03)
    return [('Idle', 4.0, idle), ('Walk', 1.1, walk), ('Fly', 0.9 if kind == 'crane' else 1.0, fly), ('Glide', 3.0, glide)]  # (slow, deep beats)

def export(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_animations=True,
                              export_animation_mode='ACTIONS', export_skins=True, export_yup=True, export_force_sampling=True)
    print('wrote', path)

# -------------------------------------------------------------------------------------------------- crane
fresh()
cr = load(CRANE_IN, 'crane')
X0, Z0 = -2.209, -0.942
for o in cr:
    o.data.transform(Matrix.Translation((-X0, 0, -Z0)))
    feathers = len(o.data.vertices) > 3000 and len(o.data.vertices) < 4000  # (the flight feathers: a mesh of their own)
    mark(o, 'wing', (lambda co: True) if feathers else (lambda co: abs(co.x) > 0.105 and 0.5 < co.z < 0.68))
crane = join(cr, 'crane_body')
J = {'hips': Vector((0, 0.66, 0.5)), 'chest': Vector((0, 0.45, 0.6)), 'neck0': Vector((0, 0.36, 0.64)), 'neck1': Vector((0, 0.35, 0.76)),
     'head': Vector((0, 0.34, 0.86)), 'bill': Vector((0, 0.03, 0.86)), 'tail': Vector((0, 0.98, 0.58))}
for s, S in ((1, 'R'), (-1, 'L')):
    J.update({'hip_' + S: Vector((0.06 * s, 0.63, 0.48)), 'knee_' + S: Vector((0.075 * s, 0.665, 0.3)), 'ankle_' + S: Vector((0.09 * s, 0.65, 0.05)),
              'toe_' + S: Vector((0.1 * s, 0.53, 0.01)), 'shoulder_' + S: Vector((0.09 * s, 0.56, 0.6)), 'elbow_' + S: Vector((0.36 * s, 0.6, 0.6)),
              'wrist_' + S: Vector((0.7 * s, 0.66, 0.59)), 'tip_' + S: Vector((1.07 * s, 0.78, 0.59))})
def crane_regions(co, isw):
    S = 'R' if co.x > 0 else 'L'
    if isw: return ['arm_' + S, 'fore_' + S, 'hand_' + S, 'chest']
    if co.z < 0.47: return ['thigh_' + S, 'shank_' + S, 'foot_' + S]
    if co.z > 0.66 or co.y < 0.32: return ['neck0', 'neck1', 'head', 'chest']
    return ['hips', 'chest', 'tail', 'thigh_' + S, 'neck0']
ao = rig(crane, J, 'crane', crane_regions)
bake_all(ao, make_motions('crane'))
export(os.path.join(OUT, 'crane-rig.glb'), [ao, crane])

# -------------------------------------------------------------------------------------------------- heron
fresh()
he = load(HERON_IN, 'heron')
for o in he: o.data.transform(Matrix.Translation((0, 0, 0.95)))
heron = join(he, 'heron_body')
# the crane's wings, fitted to the heron's shoulders and tinted its blue-grey
cw = load(CRANE_IN, 'wing')
keep = []
SC = 0.95
for o in cw:
    o.data.transform(Matrix.Translation((-X0, 0, -Z0)))
    feathers = len(o.data.vertices) > 3000 and len(o.data.vertices) < 4000
    bm = bmesh.new(); bm.from_mesh(o.data)
    gone = [v for v in bm.verts if not (feathers or (abs(v.co.x) > 0.11 and 0.5 < v.co.z < 0.68))]
    bmesh.ops.delete(bm, geom=gone, context='VERTS'); bm.to_mesh(o.data); bm.free()
    if not len(o.data.vertices): bpy.data.objects.remove(o); continue
    # crane shoulder (0, 0.56, 0.6) → heron shoulder (0, -0.05, 1.16), scaled
    o.data.transform(Matrix.Translation((0, -0.05, 1.16)) @ Matrix.Scale(SC, 4) @ Matrix.Translation((0, -0.56, -0.6)))
    mark(o, 'wing', lambda co: True)
    keep.append(o)
TINT = (0.46, 0.52, 0.62)  # the heron's blue-grey, painted into a copy of the crane's texture
done = {}
for o in keep:
    for i, m in enumerate(o.data.materials):
        if m.name not in done:
            t = m.copy(); t.name = 'heron_wing'
            for nd in t.node_tree.nodes:
                if nd.type == 'TEX_IMAGE' and nd.image:
                    img = nd.image.copy(); img.name = 'heron_wing_tex'
                    px = list(img.pixels)
                    for k in range(0, len(px), 4):
                        px[k] *= TINT[0]; px[k + 1] *= TINT[1]; px[k + 2] *= TINT[2]
                    img.pixels = px; img.pack()
                    nd.image = img
            done[m.name] = t
        o.data.materials[i] = done[m.name]
heron = join([heron] + keep, 'heron_body')
J = {'hips': Vector((0, 0.25, 0.78)), 'chest': Vector((0, -0.08, 0.98)), 'neck0': Vector((0, -0.24, 1.26)), 'neck1': Vector((0, -0.25, 1.46)),
     'head': Vector((0, -0.14, 1.74)), 'bill': Vector((0, -0.77, 1.73)), 'tail': Vector((0, 0.72, 0.76))}
for s, S in ((1, 'R'), (-1, 'L')):
    ws = lambda c: Vector((c[0] * SC * s, -0.05 + (c[1] - 0.56) * SC, 1.16 + (c[2] - 0.6) * SC))
    J.update({'hip_' + S: Vector((0.08 * s, 0.2, 0.72)), 'knee_' + S: Vector((0.1 * s, 0.22, 0.42)), 'ankle_' + S: Vector((0.105 * s, 0.2, 0.05)),
              'toe_' + S: Vector((0.1 * s, 0.0, 0.01)), 'shoulder_' + S: ws((0.09, 0.56, 0.6)), 'elbow_' + S: ws((0.36, 0.6, 0.6)),
              'wrist_' + S: ws((0.7, 0.66, 0.59)), 'tip_' + S: ws((1.07, 0.78, 0.59))})
def heron_regions(co, isw):
    S = 'R' if co.x > 0 else 'L'
    if isw: return ['arm_' + S, 'fore_' + S, 'hand_' + S]
    if co.z < 0.66: return ['thigh_' + S, 'shank_' + S, 'foot_' + S]
    if co.z > 1.3 or (co.y < -0.3 and co.z > 1.1): return ['neck0', 'neck1', 'head']
    return ['hips', 'chest', 'tail', 'neck0', 'thigh_' + S]
ao = rig(heron, J, 'heron', heron_regions)
bake_all(ao, make_motions('heron'))
export(os.path.join(OUT, 'heron-rig.glb'), [ao, heron])
