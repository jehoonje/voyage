# The campfire roast, animated in Blender: the hiker, sitting by the fire, holds a fish out on a stick, turns it
# over the flames, brings it in, blows, and eats it in three bites. Run with bpy (Blender 4.x as a module):
#
#     python tools/roast.blend.py [--preview DIR]
#
# It builds an armature on the game's own skeleton (src/character/rig.js, read through node), keyframes the
# action on it, bakes the frames and writes:
#   · src/character/clips.js            — the clip, in the same per-frame quaternion form as mocap.js,
#                                          plus the prop's own curves (stick shown, fish cooked, fish eaten)
#   · public/assets/models/fish-stick.glb — the stick and the fish, modelled in the right hand's space
# With --preview it also renders a few frames (Workbench) to DIR to look at.
#
# Axes: the armature object is turned +90° about x, so inside it everything is in the game's own y-up model
# space, and every bone points along +y with no roll — its rest frame is the identity. A pose bone's rotation
# (mode 'ZYX', which composes like three.js's default 'XYZ' Euler) is then exactly that bone's local rotation
# in the game, and its location is the hip's offset from rest.
import json
import math
import os
import subprocess
import sys

import bpy
import bmesh

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS = 24
NECK_TUCK = 0.07                 # character.js: the head rides this much lower than the sculpt's pivot
DROP_K = 0.42 / 0.93             # character.js: pose-key drop/back are in the old 0.93 m-hip units
PREVIEW = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None

BONES = json.loads(subprocess.check_output(
    ['node', '-e', "import('./src/character/rig.js').then(m=>console.log(JSON.stringify(m.BONES.map(b=>({name:b.name,parent:b.parent,pos:b.pos})))))"],
    cwd=ROOT))
NAMES = [b['name'] for b in BONES]
POS = {b['name']: list(b['pos']) for b in BONES}
POS['head'][1] -= NECK_TUCK

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = FPS

# ---------------------------------------------------------------- the skeleton
arm_data = bpy.data.armatures.new('hiker')
arm = bpy.data.objects.new('hiker', arm_data)
scene.collection.objects.link(arm)
arm.rotation_euler = (math.pi / 2, 0, 0)   # its inside = the game's y-up model space
bpy.context.view_layer.objects.active = arm
bpy.ops.object.mode_set(mode='EDIT')
eb = {}
for b in BONES:
    e = arm_data.edit_bones.new(b['name'])
    h = POS[b['name']]
    e.head = h
    e.tail = (h[0], h[1] + 0.04, h[2])
    e.roll = 0
    if b['parent'] >= 0:
        e.parent = eb[NAMES[b['parent']]]
        e.use_connect = False
    eb[b['name']] = e
bpy.ops.object.mode_set(mode='OBJECT')
for pb in arm.pose.bones:
    pb.rotation_mode = 'ZYX'

# ---------------------------------------------------------------- poses
# Written in the game's pose keys (the same numbers actions.js uses for sitting by a fire), turned into
# bone rotations exactly as character.js does; hand keys are extra (the procedural rig leaves hands alone).
STAND = dict(drop=0, back=0, lean=0, twist=0, legL=0, legR=0, kneeL=0.04, kneeR=0.04, armLX=0, armRX=0, armLZ=-0.06, armRZ=0.06, elbowL=-0.2, elbowR=-0.2)
SIT = {**STAND, **dict(drop=-0.76, back=-0.3, lean=-0.1, legL=-2.0, legR=-1.9, kneeL=1.5, kneeR=1.45, armLX=-0.9, armRX=-0.9, armLZ=0.1, armRZ=-0.1, elbowL=-0.55, elbowR=-0.55)}


def bone_pose(k):
    g = lambda n: k.get(n, 0.0)
    return {
        'hips': ((0, g('hipYaw'), g('sway')), (g('shiftX'), g('drop') * DROP_K, g('back') * DROP_K)),
        'spine': ((g('lean'), g('twist') - g('hipYaw') * 1.8, g('chestRoll') - g('sway') * 1.2), None),
        'neck': ((g('neckX'), 0, 0), None),
        'head': ((-g('lean') * 0.6 + g('headX'), g('hipYaw') * 0.8 - g('twist') * 0.6 + g('headY'), -(g('chestRoll') - g('sway') * 0.2) * 0.8), None),
        'thighL': ((g('legL'), 0, -g('sway')), None), 'thighR': ((g('legR'), 0, -g('sway')), None),
        'shinL': ((g('kneeL'), 0, 0), None), 'shinR': ((g('kneeR'), 0, 0), None),
        'footL': ((-(g('legL') + g('kneeL')) * 0.85 + g('toeL'), 0, 0), None),
        'footR': ((-(g('legR') + g('kneeR')) * 0.85 + g('toeR'), 0, 0), None),
        'upperArmL': ((g('armLX'), g('armLY'), g('armLZ')), None), 'upperArmR': ((g('armRX'), g('armRY'), g('armRZ')), None),
        'foreArmL': ((g('elbowL'), 0, 0), None), 'foreArmR': ((g('elbowR'), 0, 0), None),
        'handL': ((g('handLX'), g('handLY'), g('handLZ')), None), 'handR': ((g('handRX'), g('handRY'), g('handRZ')), None),
    }


# reach out over the fire: right arm long, the stick tipped down toward the flames; the left forearm rests on the knee
REACH = {**SIT, **dict(lean=0.1, armRX=-1.32, armRZ=-0.16, armRY=0.1, elbowR=-0.18, handRX=-0.25,
                       armLX=-0.62, armLZ=0.2, elbowL=-1.05, headX=0.26)}
# bring it in: elbow folded, the stick standing up in front of the face
NEAR = {**SIT, **dict(lean=0.06, armRX=-0.75, armRZ=-0.3, armRY=-0.2, elbowR=-1.0, handRX=-1.6, handRZ=0.3,
                      armLX=-0.62, armLZ=0.2, elbowL=-1.05, headX=-0.02)}
BITE = {**NEAR, **dict(lean=0.16, headX=0.14, neckX=0.08)}

# The stick (in the right hand's space, model metres down from the wrist) and where the fish sits on it
STICK_TOP, STICK_END = 0.05, -0.64
FISH_A, FISH_B = -0.4, -0.62
FISH_MID = (0.0, (FISH_A + FISH_B) / 2, 0.0)


def place(pose):
    for pb in arm.pose.bones:
        rot, loc = pose[pb.name]
        pb.rotation_euler = rot
        if loc is not None:
            pb.location = loc
    bpy.context.view_layer.update()


def at(bone, local):
    import mathutils
    return arm.pose.bones[bone].matrix @ mathutils.Vector(local)


def solve(keys, target, free, weight=0.6, target_of=None):
    """nudge the free keys until the fish sits at target (game model space): coordinate descent in Blender,
    held near the starting guess so the pose stays natural"""
    import mathutils
    k = dict(keys)
    start = {n: k.get(n, 0.0) for n in free}

    def cost(kk):
        place(bone_pose(kk))
        tg = target_of() if target_of else mathutils.Vector(target)
        d = (at('handR', FISH_MID) - tg).length
        return d * d + weight * 0.01 * sum((kk.get(n, 0.0) - start[n]) ** 2 for n in free)
    best, step = cost(k), 0.2
    while step > 0.004:
        moved = False
        for n in free:
            for sgn in (1, -1):
                kk = dict(k); kk[n] = k.get(n, 0.0) + sgn * step
                c = cost(kk)
                if c < best:
                    best, k, moved = c, kk, True
        if not moved:
            step *= 0.5
    place(bone_pose(k))
    print('solved: fish %.3f m from target' % (at('handR', FISH_MID) - (target_of() if target_of else mathutils.Vector(target))).length)
    return k


ARM = ['armRX', 'armRY', 'armRZ', 'elbowR', 'handRX', 'handRZ']
# over the fire: the fish in the flames, 1 m (model) in front of the seat and a little above the logs
REACH = solve(REACH, (0.0, 0.32, 0.8), ARM, weight=0.2)


def mouth():
    # in front of the lips: the head bone's pivot sits at the jaw; the face is forward and a little up
    return at('head', (0.0, 0.07, 0.17))


# eating: lean in and bring the fish to the mouth, the stick slanting away below it
NEAR = solve(NEAR, None, ARM, target_of=lambda: mouth() + __import__('mathutils').Vector((0.0, -0.01, 0.07)))
BITE = solve(BITE, None, ARM, target_of=lambda: mouth() + __import__('mathutils').Vector((0.0, -0.01, 0.02)))
CHEW = {**NEAR, **dict(lean=0.04, headX=-0.04)}

# (seconds, pose, extra keys) — the extra keys ride on the pose; props are the stick's own curves
KEYS = [
    (0.00, SIT, {}),
    (0.75, REACH, {}),
    (1.10, REACH, dict(handRY=0.0, twist=0.0)),
]
# turning the fish over the fire: the wrist rolls the stick back and forth, the body sways a touch with it
t, side = 1.55, 1
while t < 4.4:
    KEYS.append((t, REACH, dict(handRY=0.95 * side, twist=0.04 * side, elbowR=REACH['elbowR'] - 0.06 * (side > 0), headX=0.28)))
    t += 0.55
    side = -side
KEYS += [
    (4.55, REACH, dict(handRY=0.0)),
    (5.05, NEAR, dict(lean=-0.02)),             # in close: a breath to cool it
    (5.30, NEAR, dict(headX=0.05, neckX=0.04)),
    (5.55, BITE, {}), (5.80, CHEW, {}),
    (6.10, BITE, {}), (6.35, CHEW, {}),
    (6.65, BITE, {}), (6.95, CHEW, dict(headX=0.02)),
    (7.35, {**SIT, **dict(armRX=-0.85, elbowR=-0.9)}, {}),
    (7.75, SIT, {}),
]
DURATION = 7.75
PROPS = {  # stick shown (0/1), fish cooked (0..1), fish eaten (0..1: whole → gone)
    'show': [(0.0, 0), (0.22, 1), (7.0, 1), (7.05, 0)],
    'cook': [(0.0, 0), (1.2, 0), (4.4, 1)],
    'eaten': [(0.0, 0), (5.62, 0), (5.66, 0.34), (6.17, 0.34), (6.21, 0.68), (6.72, 0.68), (6.76, 1.0)],
}

f_of = lambda s: 1 + round(s * FPS)
for sec, base, extra in KEYS:
    pose = bone_pose({**base, **extra})
    f = f_of(sec)
    for pb in arm.pose.bones:
        rot, loc = pose[pb.name]
        pb.rotation_euler = rot
        pb.keyframe_insert('rotation_euler', frame=f)
        if pb.name == 'hips':
            pb.location = loc
            pb.keyframe_insert('location', frame=f)
for name, pts in PROPS.items():
    for sec, v in pts:
        arm[name] = float(v)
        arm.keyframe_insert(f'["{name}"]', frame=f_of(sec))
act = arm.animation_data.action
act.name = 'roast'
for fc in act.fcurves:
    for kp in fc.keyframe_points:
        if fc.data_path.startswith('["show') or fc.data_path.startswith('["eaten'):
            kp.interpolation = 'CONSTANT'
        elif fc.data_path.startswith('["cook'):
            kp.interpolation = 'LINEAR'
        else:
            kp.interpolation = 'BEZIER'
            kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
    fc.update()
# a little life in the torso while the fish turns: Blender's noise modifier on the spine's lean
for fc in act.fcurves:
    if fc.data_path == 'pose.bones["spine"].rotation_euler' and fc.array_index == 0:
        m = fc.modifiers.new('NOISE')
        m.scale, m.strength, m.phase = 14, 0.035, 3
        m.use_restricted_range = True
        m.frame_start, m.frame_end, m.blend_in, m.blend_out = f_of(1.2), f_of(4.4), 8, 8
scene.frame_start, scene.frame_end = 1, f_of(DURATION)

# ---------------------------------------------------------------- bake to the game's clip form
n = f_of(DURATION)
q, p, props = [], [], {k: [] for k in PROPS}
for fr in range(1, n + 1):
    scene.frame_set(fr)
    for name in NAMES:
        pb = arm.pose.bones[name]
        w, x, y, z = pb.matrix_basis.to_quaternion().normalized()
        q += [round(x, 4), round(y, 4), round(z, 4), round(w, 4)]
    loc = arm.pose.bones['hips'].matrix_basis.to_translation()
    p += [round(loc.x, 4), round(loc.y, 4), round(loc.z, 4)]
    for k in PROPS:
        props[k].append(round(float(arm[k]), 3))
clip = {'roast': {'n': n, 'duration': round(n / FPS, 3), 'speed': 0, 'pz': True, 'q': q, 'p': p, 'props': props}}
with open(os.path.join(ROOT, 'src', 'character', 'clips.js'), 'w') as fh:
    fh.write('// Generated by tools/roast.blend.py: clips keyframed in Blender on the game\'s own skeleton.\n')
    fh.write('// Same form as mocap.js (per frame: one quaternion per bone in rig.js order, then the hip offset),\n')
    fh.write('// with pz (the hip offset\'s z is used) and props (the prop\'s own per-frame curves).\n')
    fh.write('export default ' + json.dumps(clip, separators=(',', ':')) + ';\n')
print('clip: %d frames, %.2f s' % (n, n / FPS))

# ---------------------------------------------------------------- the prop: a green stick with a fish on it
# Modelled in the right hand's space (game axes, metres of model space; the hand's origin is the wrist):
# the fist closes about 6 cm below the wrist, the stick runs on down past it, and the fish is skewered
# lengthwise near its far end.
def mat(name, hexc, rough=0.8):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    rgb = [int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    bsdf.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    bsdf.inputs['Roughness'].default_value = rough
    m.diffuse_color = (*[c ** 2.2 for c in rgb], 1)  # the viewport / Workbench colour
    return m

G2B = lambda v: (v[0], -v[2], v[1])   # game (y up) → Blender world (z up), so the glTF comes out in game axes


def stick_mesh():
    bm = bmesh.new()
    r0, r1, sides = 0.011, 0.007, 7
    rings = []
    for y, r in ((STICK_TOP, r0), (-0.3, r0 * 0.9), (STICK_END, r1)):
        ring = [bm.verts.new(G2B((math.cos(a) * r, y, math.sin(a) * r))) for a in [i * 2 * math.pi / sides for i in range(sides)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    # a stub of a side twig near the grip, so it reads as a branch
    bmesh.ops.create_cone(bm, cap_ends=True, segments=5, radius1=0.005, radius2=0.002, depth=0.07,
                          matrix=__import__('mathutils').Matrix.Translation(G2B((0.02, -0.12, 0))) @ __import__('mathutils').Matrix.Rotation(0.9, 4, 'Y'))
    me = bpy.data.meshes.new('stick'); bm.to_mesh(me); bm.free()
    return me


def fish_mesh():
    # a plump body along the stick (lofted ellipses), a forked tail at the far end, a dorsal fin
    bm = bmesh.new()
    sides, L = 10, FISH_A - FISH_B
    prof = [(0.0, 0.004), (0.06, 0.03), (0.2, 0.046), (0.45, 0.05), (0.7, 0.036), (0.88, 0.016), (0.95, 0.008)]
    rings = []
    for u, r in prof:
        y = FISH_A - u * L
        ring = [bm.verts.new(G2B((math.cos(a) * r * 0.62, y, math.sin(a) * r + 0.004))) for a in [i * 2 * math.pi / sides for i in range(sides)]]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
    yb = FISH_A - 0.95 * L
    tail = [bm.verts.new(G2B(v)) for v in ((0, yb + 0.005, 0.004), (0.004, yb - 0.06, 0.05), (0.004, yb - 0.035, 0.004), (0.004, yb - 0.06, -0.042))]
    bm.faces.new(tail)
    yd = FISH_A - 0.3 * L
    fin = [bm.verts.new(G2B(v)) for v in ((0, yd, 0.045), (0, yd - 0.1, 0.04), (0, yd - 0.07, 0.072))]
    bm.faces.new(fin)
    me = bpy.data.meshes.new('fish'); bm.to_mesh(me); bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    return me


bark, fishm = mat('bark', '6B4A2E'), mat('fish', '8FA3AE', 0.5)
stick = bpy.data.objects.new('stick', stick_mesh()); stick.data.materials.append(bark)
fish = bpy.data.objects.new('fish', fish_mesh()); fish.data.materials.append(fishm)
for o in (stick, fish):
    scene.collection.objects.link(o)
bpy.ops.object.select_all(action='DESELECT')
for o in (stick, fish):
    o.select_set(True)
out = os.path.join(ROOT, 'public', 'assets', 'models', 'fish-stick.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
print('wrote', out)

# ---------------------------------------------------------------- a look at it (optional)
if PREVIEW:
    import mathutils
    os.makedirs(PREVIEW, exist_ok=True)
    skin = mat('skin', 'E8B896')
    cloth = mat('cloth', '3FC1A8')
    kids = {b['name']: [c['name'] for c in BONES if c['parent'] >= 0 and NAMES[c['parent']] == b['name']] for b in BONES}
    ends = {'head': [0, 1.06, 0.02], 'handL': [-0.18, 0.31, 0.02], 'handR': [0.18, 0.31, 0.02], 'footL': [-0.07, 0.03, 0.12], 'footR': [0.07, 0.03, 0.12], 'hips': None, 'spine': [0, 0.74, 0]}

    def limb(name, a, b, r):
        bm = bmesh.new()
        va, vb = mathutils.Vector(a), mathutils.Vector(b)
        d = vb - va
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r, radius2=r, depth=d.length,
                              matrix=mathutils.Matrix.Translation((va + vb) / 2) @ mathutils.Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me)
        o.data.materials.append(skin if name.startswith(('hand', 'head')) else cloth)
        scene.collection.objects.link(o)
        return o

    def attach(o, bone):
        # bone parenting hangs an object off the bone's tail: shift by the tail's rest offset (0, 0.04, 0)
        h = POS[bone]
        o.data.transform(mathutils.Matrix.Translation((-h[0], -h[1] - 0.04, -h[2])))
        o.parent = arm; o.parent_type = 'BONE'; o.parent_bone = bone
        o.matrix_parent_inverse = mathutils.Matrix.Identity(4)

    for b in BONES:
        nm = b['name']
        tgt = [POS[c] for c in kids[nm]]
        if nm in ends and ends[nm]:
            tgt = [ends[nm]]
        if nm == 'hips':
            o = limb('hips', [-0.08, 0.42, 0], [0.08, 0.42, 0], 0.07); attach(o, nm); continue
        for i, e in enumerate(tgt):
            r = 0.1 if nm == 'head' else 0.085 if nm == 'spine' else 0.03
            o = limb(f'{nm}{i}', POS[nm], e, r); attach(o, nm)
    # the stick in the hand: its mesh is in hand space (Blender axes), so take it back to game axes for parenting
    for src in (stick, fish):
        o = src.copy(); o.data = src.data.copy(); scene.collection.objects.link(o)
        o.data.transform(mathutils.Matrix.Rotation(-math.pi / 2, 4, 'X'))  # undo G2B: Blender world → game axes
        o.data.transform(mathutils.Matrix.Translation(POS['handR']))
        attach(o, 'handR')
        o.name = 'prev_' + src.name
    # the fire: 1 m (model) in front of where the hiker sits
    bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.12, radius2=0.0, depth=0.25,
                                           matrix=mathutils.Matrix.Translation((0, -1.0, 0.12)))
    me = bpy.data.meshes.new('fire'); bm.to_mesh(me); bm.free()
    fire = bpy.data.objects.new('fire', me); fire.data.materials.append(mat('flame', 'F2B53C')); scene.collection.objects.link(fire)
    bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=2)
    me = bpy.data.meshes.new('ground'); bm.to_mesh(me); bm.free()
    gnd = bpy.data.objects.new('ground', me); gnd.data.materials.append(mat('grass', '6E8B4E')); scene.collection.objects.link(gnd)

    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.display.shading.show_shadows = True
    scene.render.resolution_x, scene.render.resolution_y = 480, 360
    views = {'side': ((2.1, -0.55, 0.55), (0, -0.45, 0.32)), 'front': ((0.9, -2.0, 0.75), (0, -0.25, 0.35))}
    for vname, (loc, look) in views.items():
        cam.location = loc
        d = mathutils.Vector(look) - mathutils.Vector(loc)
        cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
        for sec in (0.0, 0.8, 2.4, 5.1, 5.6, 6.7, 7.75):
            scene.frame_set(f_of(sec))
            scene.render.filepath = os.path.join(PREVIEW, f'{vname}_{sec:.2f}.png')
            bpy.ops.render.render(write_still=True)
    print('previews in', PREVIEW)
