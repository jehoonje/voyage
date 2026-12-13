# The grapple hook in the hand, and the two moves made for it, animated in Blender on the game's own skeleton:
#   · grThrow — a quick overhand throw: the hook held up by the ear, the arm whips forward, the hook leaves the
#     hand at RELEASE s (its 'hook' curve drops to 0 there: from then on the game flies its own hook out)
#   · grHang  — hanging from the wire: both hands up on the rope over the head, one over the other, the legs
#     dangling and swaying a little (a loop)
#   · grLetGo — letting go of the rope: the fists come off it one after the other, the arms loose and uneven,
#     the knees tucking a little and hanging free again (once, in the air)
# and the prop: a thrown grappling hook, held by its shank (three prongs, a ring and a few loops of line).
# Run with bpy (Blender as a module), the same way as tools/roast.blend.py:
#
#     python tools/grapple.blend.py [--preview DIR]
#
# writes src/character/grappleMoves.js (clips in mocap.js's per-frame quaternion form, with the 'hook' prop curve)
# and public/assets/models/grapple-hook.glb (modelled in the right hand's space). Axes as in roast.blend.py: the
# armature is turned +90° about x so inside it everything is in the game's y-up model space; every bone points
# along +y with no roll, so a pose bone's rotation (mode 'ZYX') is exactly that bone's local rotation in the game.
import json
import math
import os
import subprocess
import sys

import bpy
import bmesh
import mathutils

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FPS = 30
NECK_TUCK = 0.07                 # character.js: the head rides this much lower than the sculpt's pivot
DROP_K = 0.42 / 0.93             # character.js: pose-key drop/back are in the old 0.93 m-hip units
RELEASE = 0.14                   # s into grThrow: the hook leaves the hand (grapple.js THROW_LEAD)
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
arm.rotation_euler = (math.pi / 2, 0, 0)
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

# ---------------------------------------------------------------- poses (the game's pose keys, as roast.blend.py)
STAND = dict(drop=0, back=0, lean=0, twist=0, legL=0, legR=0, kneeL=0.04, kneeR=0.04, armLX=0, armRX=0, armLZ=-0.06, armRZ=0.06, elbowL=-0.2, elbowR=-0.2)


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


def place(pose):
    for pb in arm.pose.bones:
        rot, loc = pose[pb.name]
        pb.rotation_euler = rot
        if loc is not None:
            pb.location = loc
    bpy.context.view_layer.update()


def at(bone, local):
    return arm.pose.bones[bone].matrix @ mathutils.Vector(local)


GRIP = (0.0, -0.06, 0.0)   # the fist, in the hand's space: 6 cm down from the wrist


def solve(keys, goals, free, weight=0.4):
    """nudge the free keys until each hand's grip sits on its goal (game model space); coordinate descent,
    held near the starting guess so the pose stays natural. goals: {'handL': (x, y, z), 'handR': …}"""
    k = dict(keys)
    start = {n: k.get(n, 0.0) for n in free}

    def cost(kk):
        place(bone_pose(kk))
        d = sum((at(h, GRIP) - mathutils.Vector(g)).length_squared for h, g in goals.items())
        return d + weight * 0.01 * sum((kk.get(n, 0.0) - start[n]) ** 2 for n in free)
    best, step = cost(k), 0.25
    while step > 0.003:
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
    for h, g in goals.items():
        print('solved %s: %.3f m from its goal' % (h, (at(h, GRIP) - mathutils.Vector(g)).length))
    return k


ARM_L = ['armLX', 'armLY', 'armLZ', 'elbowL']
ARM_R = ['armRX', 'armRY', 'armRZ', 'elbowR']

# ---- the hang: the rope comes down from the tree ahead and above; both fists on it, the right over the left,
# held up in front of the face (the hiker's arms are short and the head big: as high as the fists go, clear of it)
HANG0 = {**STAND, **dict(lean=-0.06, legL=-0.42, legR=-0.18, kneeL=0.75, kneeR=0.4, armLX=-2.7, armRX=-2.8, elbowL=-0.3, elbowR=-0.3,
                         handLX=0.2, handRX=0.2, headX=-0.22)}
ROPE_X, ROPE_Z = 0.0, 0.25
HANG = solve(HANG0, {'handR': (ROPE_X, 0.95, ROPE_Z + 0.02), 'handL': (ROPE_X, 0.85, ROPE_Z)}, ARM_L + ARM_R)
# the fists closed around the rope: the wrists turned so both grips face the line
HANG = {**HANG, **dict(handLY=0.5, handRY=-0.5)}
# a slow swing of the legs and the body under the rope
HANG_A = {**HANG, **dict(legL=HANG['legL'] - 0.16, legR=HANG['legR'] + 0.08, kneeL=HANG['kneeL'] + 0.12, sway=0.035, headX=HANG.get('headX', 0) - 0.04)}
HANG_B = {**HANG, **dict(legL=HANG['legL'] + 0.1, legR=HANG['legR'] - 0.14, kneeR=HANG['kneeR'] + 0.18, sway=-0.035)}

# ---- the throw (the upper body only in the game): the hook up by the right ear, the elbow high; whip it forward and
# up toward the tree; the arm follows through across the body
WIND = {**STAND, **dict(lean=-0.08, twist=0.32, armRX=-2.55, armRZ=-0.35, armRY=0.25, elbowR=-1.85, handRX=-0.35,
                        armLX=-1.0, armLZ=0.25, elbowL=-0.6, headX=-0.12)}
LET = {**STAND, **dict(lean=0.06, twist=-0.18, armRX=-1.95, armRZ=0.05, armRY=-0.05, elbowR=-0.15, handRX=0.2,
                       armLX=-0.55, armLZ=0.1, elbowL=-0.5, headX=-0.2)}
FOLLOW = {**STAND, **dict(lean=0.12, twist=-0.36, armRX=-1.25, armRZ=0.32, armRY=-0.2, elbowR=-0.35, handRX=0.35,
                          armLX=-0.3, armLZ=0.05, elbowL=-0.45, headX=-0.16)}

# ---- letting go: from the hang, the fists come off the rope one after the other (the upper right first, flicking up
# and out ahead; the left drops and swings back a little), never mirrored; a small twist in the chest; the knees tuck
# a touch and hang free again
OPEN = {**HANG, **dict(armRX=HANG['armRX'] + 0.35, armRZ=HANG['armRZ'] + 0.22, elbowR=-0.35, handRX=-0.35, handRY=0,
                       armLX=HANG['armLX'] + 0.15, elbowL=HANG['elbowL'] - 0.1, twist=-0.05, headX=-0.08)}
WIDE = {**STAND, **dict(lean=0.06, twist=-0.16, chestRoll=0.05,
                        armRX=-1.55, armRZ=0.62, armRY=-0.2, elbowR=-0.55, handRX=0.15,
                        armLX=-0.35, armLZ=-0.42, armLY=0.25, elbowL=-0.85, handLX=-0.2,
                        legL=-0.7, legR=-0.4, kneeL=1.1, kneeR=0.7, headX=0.02, headY=0.08)}
FREE = {**STAND, **dict(lean=0.04, twist=-0.06,
                        armRX=-0.75, armRZ=0.3, elbowR=-0.5,
                        armLX=-0.2, armLZ=-0.28, elbowL=-0.45,
                        legL=-0.35, legR=-0.18, kneeL=0.5, kneeR=0.32)}

f_of = lambda s: 1 + round(s * FPS)


def bake(name, keys, duration, props, loop=False):
    """keyframe keys [(s, pose)], bake every frame to the game's clip form; props: {curve: [(s, v)]} (constant steps)"""
    arm.animation_data_clear()
    for k in props:
        if k in arm.keys():
            del arm[k]
    for sec, pose in keys:
        bp = bone_pose(pose)
        f = f_of(sec)
        for pb in arm.pose.bones:
            rot, loc = bp[pb.name]
            pb.rotation_euler = rot
            pb.keyframe_insert('rotation_euler', frame=f)
            if pb.name == 'hips':
                pb.location = loc
                pb.keyframe_insert('location', frame=f)
    for k, pts in props.items():
        for sec, v in pts:
            arm[k] = float(v)
            arm.keyframe_insert(f'["{k}"]', frame=f_of(sec))
    act = arm.animation_data.action
    act.name = name
    fcs = []
    try:
        fcs = list(act.fcurves)
    except AttributeError:  # Blender 5: an action's curves live in its layers' channelbags
        for layer in act.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    fcs += list(cb.fcurves)
    for fc in fcs:
        for kp in fc.keyframe_points:
            if fc.data_path.startswith('["'):
                kp.interpolation = 'CONSTANT'
            else:
                kp.interpolation = 'BEZIER'
                kp.handle_left_type = kp.handle_right_type = 'AUTO_CLAMPED'
        fc.update()
    n = f_of(duration) - (1 if loop else 0)  # a loop's last key is its first again: leave it out
    q, p, pr = [], [], {k: [] for k in props}
    for fr in range(1, n + 1):
        scene.frame_set(fr)
        for nm in NAMES:
            w, x, y, z = arm.pose.bones[nm].matrix_basis.to_quaternion().normalized()
            q += [round(x, 4), round(y, 4), round(z, 4), round(w, 4)]
        loc = arm.pose.bones['hips'].matrix_basis.to_translation()
        p += [round(loc.x, 4), round(loc.y, 4), round(loc.z, 4)]
        for k in props:
            pr[k].append(round(float(arm[k]), 3))
    clip = {'n': n, 'duration': round(n / FPS, 3), 'speed': 0, 'pz': True, 'q': q, 'p': p}
    if props:
        clip['props'] = pr
    print('%s: %d frames, %.2f s' % (name, n, n / FPS))
    return clip


THROW_T = 0.36
clips = {
    'grThrow': bake('grThrow', [(0.0, WIND), (0.07, WIND), (RELEASE, LET), (0.24, FOLLOW), (THROW_T, FOLLOW)], THROW_T,
                    {'hook': [(0.0, 1), (RELEASE, 0)]}),
    'grHang': bake('grHang', [(0.0, HANG), (0.45, HANG_A), (0.9, HANG), (1.35, HANG_B), (1.8, HANG)], 1.8, {}, loop=True),
    'grLetGo': bake('grLetGo', [(0.0, HANG), (0.08, OPEN), (0.26, WIDE), (0.5, FREE)], 0.5, {}),
}
with open(os.path.join(ROOT, 'src', 'character', 'grappleMoves.js'), 'w') as fh:
    fh.write('// Generated by tools/grapple.blend.py: the grapple\'s throw, two-handed hang and letting go, keyframed in Blender on the\n')
    fh.write('// game\'s own skeleton. Same form as mocap.js (per frame: one quaternion per bone in rig.js order, then the hip\n')
    fh.write('// offset), with pz and props (grThrow\'s \'hook\': the hook in the right hand, 1 until it is thrown).\n')
    fh.write('export default ' + json.dumps(clips, separators=(',', ':')) + ';\n')
grip_r = at('handR', GRIP)


# ---------------------------------------------------------------- the prop: a grapple launcher, in the right hand's space
def mat(name, hexc, rough=0.6, metal=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    rgb = [int(hexc[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    bsdf.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    m.diffuse_color = (*[c ** 2.2 for c in rgb], 1)
    return m


G2B = lambda v: (v[0], -v[2], v[1])   # game (y up) → Blender world (z up), so the glTF comes out in game axes


def cyl(bm, a, b, r, seg=10):
    va, vb = mathutils.Vector(G2B(a)), mathutils.Vector(G2B(b))
    d = vb - va
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=d.length,
                          matrix=mathutils.Matrix.Translation((va + vb) / 2) @ mathutils.Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())


def part(name, build, material):
    bm = bmesh.new(); build(bm)
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for poly in me.polygons:
        poly.use_smooth = True
    o = bpy.data.objects.new(name, me); o.data.materials.append(material)
    scene.collection.objects.link(o)
    return o


# hand space: the wrist at the origin, the fingers down (−y), the fist closing ~6 cm down. A thrown grappling hook,
# held by its shank like the roast's stick: the shank runs down through the fist, three prongs curl out of its far
# end, and at the wrist end a ring with a few loops of line on it (the line pays out from there as it flies).
FIST_Y = -0.06
steel, dark, line = mat('steel', 'B8BEC4', 0.35, 0.9), mat('dark', '3A3F45', 0.45, 0.6), mat('line', 'D9D2BF', 0.9)
TIP_Y = FIST_Y - 0.13


def shank(bm):
    cyl(bm, (0, FIST_Y + 0.05, 0), (0, TIP_Y, 0), 0.011, 8)


def prongs(bm):
    for i in range(3):
        a = i * 2 * math.pi / 3 + 0.3
        out = (math.cos(a) * 0.05, TIP_Y + 0.02, math.sin(a) * 0.05)
        back = (math.cos(a) * 0.058, TIP_Y + 0.065, math.sin(a) * 0.058)
        cyl(bm, (0, TIP_Y - 0.005, 0), out, 0.0075, 6); cyl(bm, out, back, 0.006, 6)
    bmesh.ops.create_cone(bm, cap_ends=True, segments=8, radius1=0.014, radius2=0.0, depth=0.03,
                          matrix=mathutils.Matrix.Translation(G2B((0, TIP_Y - 0.02, 0))) @ mathutils.Matrix.Rotation(math.pi / 2, 4, 'X'))


def ring(bm):
    bmesh.ops.create_cone(bm, cap_ends=True, segments=12, radius1=0.02, radius2=0.02, depth=0.008,
                          matrix=mathutils.Matrix.Translation(G2B((0, FIST_Y + 0.065, 0))) @ mathutils.Matrix.Rotation(math.pi / 2, 4, 'Y'))


def coil(bm):  # loops of line hanging from the ring
    for k in range(3):
        cyl(bm, (-0.03, FIST_Y + 0.07 - k * 0.012, 0.03 + k * 0.004), (0.03, FIST_Y + 0.07 - k * 0.012, 0.03 + k * 0.004), 0.004, 6)


objs = [part('shank', shank, dark), part('prongs', prongs, steel), part('ring', ring, dark), part('coil', coil, line)]
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
out = os.path.join(ROOT, 'public', 'assets', 'models', 'grapple-hook.glb')
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', use_selection=True, export_yup=True, export_animations=False)
print('wrote', out)

# ---------------------------------------------------------------- a look at it (optional)
if PREVIEW:
    os.makedirs(PREVIEW, exist_ok=True)
    skin, cloth = mat('skin', 'E8B896'), mat('cloth', '3FC1A8')
    kids = {b['name']: [c['name'] for c in BONES if c['parent'] >= 0 and NAMES[c['parent']] == b['name']] for b in BONES}
    ends = {'head': [0, 1.06, 0.02], 'handL': [-0.18, 0.31, 0.02], 'handR': [0.18, 0.31, 0.02], 'footL': [-0.07, 0.03, 0.12], 'footR': [0.07, 0.03, 0.12], 'hips': None, 'spine': [0, 0.74, 0]}

    def limb(name, a, b, r):
        bm = bmesh.new()
        va, vb = mathutils.Vector(a), mathutils.Vector(b)
        d = vb - va
        bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=r, radius2=r, depth=max(1e-3, d.length),
                              matrix=mathutils.Matrix.Translation((va + vb) / 2) @ mathutils.Vector((0, 0, 1)).rotation_difference(d.normalized()).to_matrix().to_4x4())
        me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
        o = bpy.data.objects.new(name, me)
        o.data.materials.append(skin if name.startswith(('hand', 'head')) else cloth)
        scene.collection.objects.link(o)
        return o

    def attach(o, bone):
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
            r = 0.12 if nm == 'head' else 0.085 if nm == 'spine' else 0.03
            o = limb(f'{nm}{i}', POS[nm], e, r); attach(o, nm)
    for src in objs:
        o = src.copy(); o.data = src.data.copy(); scene.collection.objects.link(o)
        o.data.transform(mathutils.Matrix.Rotation(-math.pi / 2, 4, 'X'))
        o.data.transform(mathutils.Matrix.Translation(POS['handR']))
        attach(o, 'handR')
    # the rope for the hang, from the fists up toward the tree
    rope = limb('rope', [ROPE_X, 0.82, ROPE_Z], [ROPE_X, 1.9, ROPE_Z + 0.9], 0.008)
    rope.data.materials[0] = line
    rope.parent = arm  # (in the armature's own space: the game's axes)
    for o in objs:
        o.hide_render = True

    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); scene.collection.objects.link(cam); scene.camera = cam
    scene.render.engine = 'BLENDER_WORKBENCH'
    scene.display.shading.light = 'STUDIO'
    scene.display.shading.color_type = 'MATERIAL'
    scene.render.resolution_x, scene.render.resolution_y = 360, 360
    views = {'side': ((2.0, -0.4, 0.75), (0, 0, 0.75)), 'front': ((0.7, -2.0, 0.9), (0, 0, 0.75))}
    for clip_name, times in (('grThrow', (0.0, 0.07, RELEASE, 0.24)), ('grHang', (0.0, 0.45)), ('grLetGo', (0.08, 0.26, 0.5))):
        arm.animation_data_clear()
        keys = {'grThrow': [WIND, WIND, LET, FOLLOW], 'grHang': [HANG, HANG_A], 'grLetGo': [OPEN, WIDE, FREE]}[clip_name]
        rope.hide_render = clip_name != 'grHang'
        for vname, (loc, look) in views.items():
            cam.location = loc
            d = mathutils.Vector(look) - mathutils.Vector(loc)
            cam.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
            for sec, pose in zip(times, keys):
                place(bone_pose(pose))
                scene.render.filepath = os.path.join(PREVIEW, f'{clip_name}_{vname}_{sec:.2f}.png')
                bpy.ops.render.render(write_still=True)
    print('previews in', PREVIEW)
