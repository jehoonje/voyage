# Gives the crocodile (Sketchfab "Nile Crocodile (Crocodylus niloticus) Animated" by Animal Animator, CC BY 4.0; its
# USDZ carried only its "Idle_Bask_Gape" clip) the motions the game needs, keyframed on its own skeleton:
#   · Idle  — lying still with the mouth shut, breathing, the tail end stirring;
#   · Walk  — the belly crawl: diagonal pairs of legs (right fore with left hind) stepping in turn, each foot lifted as it
#             swings forward, the spine and tail swinging side to side with the stride;
#   · Swim  — legs folded back along the body, the tail sweeping in a wave that grows toward its tip;
#   · Gape  — the original clip (mouth open), kept.
# The jaw is shut in all of these; the game opens and closes it itself (swampLife.js), now and then, and wide to bite.
#
#   python3 tools/croc-anims.blend.py croc-in.glb croc-out.glb
import sys, math
import bpy
from mathutils import Matrix, Vector, Quaternion

IN, OUT = sys.argv[-2], sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN)
arm = [o for o in bpy.data.objects if o.type == 'ARMATURE'][0]
sc = bpy.context.scene
orig = arm.animation_data.action
orig.name = 'Gape'
FPS = 30
sc.render.fps = FPS
P = arm.pose.bones
for pb in P: pb.rotation_mode = 'QUATERNION'

# the pose at the clip's start is the base every motion is built on
sc.frame_set(0)
base = {pb.name: pb.matrix_basis.copy() for pb in P}
order = []  # bones root first
def walk(pb):
    order.append(pb)
    for c in pb.children: walk(c)
for pb in P:
    if pb.parent is None: walk(pb)

# the body's axes in armature space (Blender: the head toward -Y, up +Z, the animal's right +X)
inv = arm.matrix_world.inverted().to_3x3()
UP, FWD, SIDE = (inv @ Vector((0, 0, 1))).normalized(), (inv @ Vector((0, -1, 0))).normalized(), (inv @ Vector((1, 0, 0))).normalized()

JAW_SHUT = -0.40  # rad about the side axis: the clip's gape closed
LEGS = {  # upper limb, elbow/knee, side (+1 right), fore?
    'RF': ('n43', 'n44', 1, True), 'LF': ('n60', 'n61', -1, True), 'RH': ('n89', 'n90', 1, False), 'LH': ('n102', 'n103', -1, False)}
SPINE = ['n22', 'n23', 'n24']
NECK = ['n25', 'n26']
TAIL = ['n79', 'n80', 'n81', 'n82', 'n83', 'n84', 'n85', 'n86', 'n87', 'n88']

def pose(rots):
    """rots: {bone: [(axis, angle), …]} applied about the bone's own head, in armature space, root first"""
    for pb in P: pb.matrix_basis = base[pb.name].copy()
    bpy.context.view_layer.update()
    for pb in order:
        r = rots.get(pb.name)
        if not r: continue
        m = pb.matrix.copy()
        h = m.to_translation()
        R = Matrix.Identity(4)
        for axis, ang in r: R = Matrix.Rotation(ang, 4, axis) @ R
        pb.matrix = Matrix.Translation(h) @ R @ Matrix.Translation(-h) @ m
        bpy.context.view_layer.update()

def key(f):
    for pb in P:
        pb.keyframe_insert('rotation_quaternion', frame=f)
        pb.keyframe_insert('location', frame=f)

def add(rots, name, k, axis, ang):
    rots.setdefault(name, []).append((axis, ang))

def bake(name, secs, fn):
    act = bpy.data.actions.new(name)
    arm.animation_data.action = act
    n = int(round(secs * FPS))
    for f in range(n + 1):
        ph = 2 * math.pi * f / n
        rots = {}
        add(rots, 'n28', 0, SIDE, JAW_SHUT)
        fn(rots, ph)
        pose(rots)
        key(f)
    act.use_fake_user = True
    return act

def idle(rots, ph):
    for i, b in enumerate(SPINE): add(rots, b, 0, UP, 0)
    for i, b in enumerate(TAIL[5:]): add(rots, b, 0, UP, math.sin(ph - i * 0.5) * 0.035 * (1 + i * 0.3))
    add(rots, 'n24', 0, SIDE, math.sin(ph * 2) * 0.012)  # breathing

def walk_(rots, ph):
    for leg, (up, mid, s, fore) in LEGS.items():
        p = ph + (0 if leg in ('RF', 'LH') else math.pi)
        w = math.sin(p) * (0.62 if fore else 0.7)         # + forward
        lift = max(0.0, math.cos(p)) * 0.4                 # off the ground as it swings forward
        add(rots, up, 0, UP, -s * w)
        add(rots, up, 0, FWD, s * lift)
        add(rots, mid, 0, FWD, -s * lift * 0.5)            # the elbow/knee folds as it lifts
    for i, b in enumerate(SPINE): add(rots, b, 0, UP, math.sin(ph) * 0.07)
    for i, b in enumerate(NECK): add(rots, b, 0, UP, -math.sin(ph) * 0.06)
    for i, b in enumerate(TAIL): add(rots, b, 0, UP, math.sin(ph - 0.6 - i * 0.45) * 0.07 * (1 + i * 0.12))

def swim(rots, ph):
    for leg, (up, mid, s, fore) in LEGS.items():
        add(rots, up, 0, UP, s * (0.95 if fore else 1.15))   # folded back along the flanks
        add(rots, up, 0, FWD, s * 0.25)                     # in against the body
    for i, b in enumerate(SPINE): add(rots, b, 0, UP, math.sin(ph) * 0.05)
    for i, b in enumerate(NECK): add(rots, b, 0, UP, -math.sin(ph) * 0.05)
    for i, b in enumerate(TAIL): add(rots, b, 0, UP, math.sin(ph - 0.8 - i * 0.55) * 0.1 * (1 + i * 0.18))

bake('Idle', 4.0, idle)
bake('Walk', 1.25, walk_)
bake('Swim', 1.6, swim)
arm.animation_data.action = orig
for a in bpy.data.actions: print('ACTION', a.name, a.frame_range[:])
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=True, export_animation_mode='ACTIONS',
                          export_skins=True, export_apply=False, export_yup=True, export_force_sampling=True)
print('wrote', OUT)
