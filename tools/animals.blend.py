# Builds the wild animals in Blender (run with bpy: python3 tools/animals.blend.py public/assets/models/animals.glb).
#
# Five animals, each sculpted from metaballs laid along its own skeleton so the muscles blend the way they do on the
# real thing (haunch into flank, shoulder into a deep chest, a neck thick at the base), then decimated to a game-sized
# mesh and skinned to an armature built on the same skeleton:
#   · deer (a red deer stag: antlers, the cream rump patch, a darker line down the back);
#   · rabbit (agouti grey-brown, white belly and scut, long ears, the big hind feet folded under it);
#   · boar (heavy forequarters, a bristled mane, a wedge of a head, tusks);
#   · wolf (grey with a dark saddle, cream cheeks and legs, a deep narrow chest, a bushy tail);
#   · bear (a brown bear: the shoulder hump, a dished face, round ears, plantigrade feet).
# Colour is painted into the vertices (coat_vc: base coat, darker back, pale belly and inner legs, the markings);
# eyes are their own glossy material (eye). The body carries a UV map for the fur detail the game lays on top.
# No animation is baked: the game moves the bones itself (animals.js), so every bone is rolled to the same frame —
# local Y along the bone, local X pointing to the animal's left (Blender +X) — and a turn about local X swings a
# limb fore and aft. Each animal is an armature named after it, with its mesh <name>_body under it.
# Bones are named <animal>_<bone> (thigh_L, shin_L, foot_L, toe_L; arm_L, fore_L, hand_L, fing_L; hips, spine, chest,
# neck, head, tail). Blender is z-up and the animals face Blender -Y; the exporter makes that y-up, facing +Z.
import sys, math, random
import bpy, bmesh
from mathutils import Vector, Quaternion, Matrix, noise

OUT = sys.argv[-1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
V = lambda x=0.0, y=0.0, z=0.0: Vector((x, y, z))
def lin(hx): return tuple(((int(hx[i:i + 2], 16) / 255) ** 2.2) for i in (0, 2, 4))
def mixc(a, b, t): t = max(0.0, min(1.0, t)); return tuple(a[i] + (b[i] - a[i]) * t for i in range(3))
def sstep(a, b, x):
    t = max(0.0, min(1.0, (x - a) / (b - a))); return t * t * (3 - 2 * t)

def mat(name, rough, metal=0.0, vc=True):
    m = bpy.data.materials.new(name); m.use_nodes = True
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if vc:
        attr = m.node_tree.nodes.new('ShaderNodeVertexColor'); attr.layer_name = 'Col'
        m.node_tree.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    return m
MAT_COAT = mat('coat_vc', 0.92)
MAT_EYE = mat('eye', 0.08)

KT, KB = 1 / 0.65, 1 / 0.57  # metaball radius → the surface it gives: a tube of balls, a lone ellipsoid

# ---------------------------------------------------------------------------------------------------------------
# metaball parts → mesh
class Meta:
    def __init__(self, res):
        self.mb = bpy.data.metaballs.new('mb'); self.mb.resolution = res; self.mb.render_resolution = res
        self.mb.threshold = 0.6
    def ball(self, p, r):
        e = self.mb.elements.new(); e.co = p; e.radius = r * KT; e.stiffness = 2.0
    def tube(self, a, b, r0, r1):
        a, b = V(*a), V(*b); n = max(2, int((b - a).length / (min(r0, r1) * 0.4)) + 1)
        for i in range(n + 1):
            t = i / n; self.ball(a.lerp(b, t), r0 + (r1 - r0) * t)
    def chain(self, pts, rs):
        for i in range(len(pts) - 1): self.tube(pts[i], pts[i + 1], rs[i], rs[i + 1])
    def blob(self, p, size, rot=(0, 0, 0)):
        e = self.mb.elements.new(); e.type = 'ELLIPSOID'; e.co = V(*p); e.radius = 1.0; e.stiffness = 2.0
        e.size_x, e.size_y, e.size_z = (s * KB for s in size)
        q = Quaternion((1, 0, 0), rot[0]) @ Quaternion((0, 1, 0), rot[1]) @ Quaternion((0, 0, 1), rot[2])
        e.rotation = q
    def mesh(self, faces):
        o = bpy.data.objects.new('mb', self.mb); scene.collection.objects.link(o)
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        bpy.data.objects.remove(o)
        # down to a game-sized mesh
        tmp = bpy.data.objects.new('tmp', me); scene.collection.objects.link(tmp)
        tris = sum(len(p.vertices) - 2 for p in me.polygons)
        if tris > faces:
            d = tmp.modifiers.new('dec', 'DECIMATE'); d.ratio = faces / tris; d.use_collapse_triangulate = True
            dg = bpy.context.evaluated_depsgraph_get()
            me2 = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
            bpy.data.objects.remove(tmp); bpy.data.meshes.remove(me); me = me2
        else:
            bpy.data.objects.remove(tmp)
        return me

def mirror(p): return (-p[0], p[1], p[2])

# ---------------------------------------------------------------------------------------------------------------
# the animals: joints, bones (name, from, to, parent), the sculpt, rigid parts and the coat
def deer():
    J = dict(pelvis=(0, .48, 1.02), spine=(0, .12, 1.05), chest=(0, -.28, 1.03), neck0=(0, -.42, 1.08), neck1=(0, -.6, 1.42),
             nose=(0, -.93, 1.40), tail0=(0, .62, 1.02), tail1=(0, .7, .9),
             hip=(.12, .44, .98), stifle=(.14, .32, .66), hock=(.12, .52, .46), hfet=(.11, .47, .1), hhoof=(.11, .43, 0),
             sho=(.12, -.3, .96), elb=(.13, -.25, .64), carp=(.11, -.28, .36), ffet=(.11, -.27, .1), fhoof=(.11, -.31, 0))
    def body(m):
        m.blob((0, .36, .98), (.16, .25, .21)); m.blob((0, .08, .96), (.18, .28, .23)); m.blob((0, -.24, .96), (.17, .2, .25))
        m.blob((0, -.28, 1.13), (.09, .12, .08))
        m.tube((0, -.38, 1.04), (0, -.6, 1.4), .135, .085)
        m.blob((0, -.69, 1.5), (.07, .11, .075), (.35, 0, 0))
        m.tube((0, -.72, 1.48), (0, -.9, 1.405), .058, .038)
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f((.11, .44, .96)), f(J['stifle']), .12, .07); m.tube(f(J['stifle']), f(J['hock']), .06, .034)
            m.tube(f(J['hock']), f(J['hfet']), .03, .023); m.tube(f(J['hfet']), f((.11, .44, .015)), .023, .03)
            m.tube(f((.12, -.3, .94)), f(J['elb']), .09, .052); m.tube(f(J['elb']), f(J['carp']), .045, .03)
            m.tube(f(J['carp']), f(J['ffet']), .026, .022); m.tube(f(J['ffet']), f((.11, -.3, .015)), .022, .028)
        m.tube(J['tail0'], J['tail1'], .045, .03)
    def parts(add):
        for s in (1, -1):  # ears: a leaf, tipped out and back
            add('ear', 'head', 0.006, lambda m, s=s: m.blob((.075 * s, -.63, 1.62), (.016, .04, .085), (-.35, .6 * s, 0)), 500)
            def antler(m, s=s):
                beam = [(.04 * s, -.66, 1.59), (.11 * s, -.62, 1.8), (.17 * s, -.53, 2.0), (.16 * s, -.44, 2.2), (.12 * s, -.4, 2.34)]
                m.chain(beam, [.026, .021, .017, .014, .009])
                m.tube((.07 * s, -.645, 1.68), (.08 * s, -.82, 1.76), .016, .007)   # brow tine
                m.tube((.11 * s, -.62, 1.8), (.15 * s, -.78, 1.92), .014, .007)    # bez tine
                m.tube((.17 * s, -.53, 2.0), (.24 * s, -.62, 2.12), .013, .006)    # trez tine
                m.tube((.16 * s, -.44, 2.2), (.25 * s, -.36, 2.3), .011, .005)     # crown
            add('antler', 'head', 0.005, antler, 1400)
            add('eye', 'head', None, (V(.064 * s, -.745, 1.535), .017), 0)
    def coat(p, n, nz):
        base, back, belly, rump = lin('7a5a3e'), lin('4a3422'), lin('c9b69c'), lin('ece2cc')
        c = base
        c = mixc(c, back, sstep(.2, .9, n.z) * sstep(.75, 1.0, p.z) * (1 - sstep(.07, .14, abs(p.x))) * .9)  # the dark line down the back
        c = mixc(c, belly, sstep(-.1, -.6, n.z) * sstep(.6, .95, p.z))                          # belly
        c = mixc(c, belly, sstep(.04, .0, abs(p.x) - .09) * sstep(.75, .45, p.z) * .55)        # inner legs
        c = mixc(c, rump, sstep(.5, .62, p.y) * sstep(.7, .85, p.z) * sstep(1.1, .95, p.z) * sstep(.1, .5, n.y))  # rump patch
        c = mixc(c, lin('6e5240'), sstep(.42, .2, p.z) * .7)                                    # greyer lower legs
        c = mixc(c, lin('1d1714'), sstep(.04, .0, p.z))                                          # hooves
        c = mixc(c, lin('6a4a32'), sstep(1.38, 1.5, p.z) * sstep(-.62, -.75, p.y))               # face
        c = mixc(c, lin('d8ccb8'), sstep(-.84, -.88, p.y) * sstep(1.44, 1.39, p.z) * .8)         # pale chin
        c = mixc(c, lin('141210'), sstep(-.9, -.94, p.y))                                        # nose
        c = mixc(c, lin('3a2a1e'), sstep(.6, .75, p.y) * sstep(.95, .9, p.z) * sstep(.3, .7, n.y))  # tail top
        return mixc(c, (c[0] * (1 + nz), c[1] * (1 + nz), c[2] * (1 + nz)), 1)
    def part_col(kind, p, n):
        if kind == 'antler': return mixc(lin('6b5640'), lin('e8dcc0'), sstep(2.0, 2.3, p.z) + sstep(.0, .02, 0) * 0)
        if kind == 'ear': return mixc(lin('7c5232'), lin('d8c6ae'), sstep(.2, .7, abs(n.y)) * .6)
        return lin('120d0a')
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.016, faces=7000)

def wolf():
    J = dict(pelvis=(0, .38, .74), spine=(0, .05, .79), chest=(0, -.25, .77), neck0=(0, -.36, .8), neck1=(0, -.5, .96),
             nose=(0, -.8, .9), tail0=(0, .46, .74), tail1=(0, .62, .56), tail2=(0, .7, .36),
             hip=(.09, .36, .72), stifle=(.1, .25, .48), hock=(.09, .4, .27), hfet=(.08, .35, .04), hhoof=(.08, .3, 0),
             sho=(.09, -.24, .7), elb=(.1, -.2, .45), carp=(.08, -.22, .17), ffet=(.08, -.24, .04), fhoof=(.08, -.29, 0))
    def body(m):
        m.blob((0, -.18, .69), (.15, .22, .22)); m.blob((0, .08, .75), (.125, .21, .14)); m.blob((0, .32, .72), (.13, .16, .15))
        m.blob((0, -.2, .82), (.11, .15, .08))
        m.tube((0, -.32, .8), (0, -.5, .95), .15, .11)                          # the ruff
        m.blob((0, -.54, .96), (.085, .1, .075))
        m.tube((0, -.6, .945), (0, -.8, .895), .055, .028)
        m.blob((0, -.66, .91), (.05, .09, .035))                                # jaw
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f((.085, .36, .7)), f(J['stifle']), .105, .058); m.tube(f(J['stifle']), f(J['hock']), .05, .03)
            m.tube(f(J['hock']), f(J['hfet']), .024, .02); m.blob(f((.08, .31, .02)), (.03, .045, .022))
            m.tube(f((.09, -.24, .68)), f(J['elb']), .085, .05); m.tube(f(J['elb']), f(J['carp']), .04, .027)
            m.tube(f(J['carp']), f(J['ffet']), .022, .02); m.blob(f((.08, -.28, .02)), (.032, .047, .022))
        m.chain([J['tail0'], J['tail1'], J['tail2']], [.045, .07, .04])
    def parts(add):
        for s in (1, -1):
            def ear(m, s=s):
                for i in range(7):
                    t = i / 6; m.ball((.05 * s + .012 * s * t, -.5 + .02 * t, 1.04 + .08 * t), .03 * (1 - t) + .006)
            add('ear', 'head', 0.005, ear, 500)
            add('eye', 'head', None, (V(.048 * s, -.62, .99), .013), 0)
    def coat(p, n, nz):
        base, saddle, cream = lin('8c877d'), lin('45403a'), lin('ddd3c2')
        c = base
        c = mixc(c, saddle, sstep(.1, .8, n.z) * sstep(.62, .82, p.z) * sstep(-.3, -.15, p.y) * sstep(.55, .4, p.y) * .85)
        c = mixc(c, cream, sstep(-.1, -.6, n.z) * sstep(.45, .65, p.z))
        c = mixc(c, cream, sstep(.45, .25, p.z) * .55)                                            # legs
        c = mixc(c, cream, sstep(-.56, -.64, p.y) * sstep(.95, .9, p.z) * .8)                    # cheeks and muzzle sides
        c = mixc(c, lin('9a7e60'), sstep(-.62, -.72, p.y) * sstep(.1, .8, n.z) * .7)              # tan on the muzzle top
        c = mixc(c, lin('111111'), sstep(-.77, -.81, p.y))                                        # nose
        c = mixc(c, lin('1b1a18'), sstep(.44, .34, p.z) * sstep(.6, .68, p.y))                    # tail tip
        return (c[0] * (1 + nz), c[1] * (1 + nz), c[2] * (1 + nz))
    def part_col(kind, p, n):
        if kind == 'ear': return mixc(lin('3c3732'), lin('d6cab6'), sstep(.3, .8, -n.y) * .6)
        return lin('b08a2a')  # amber eyes
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips'), ('tail2', 'tail1', 'tail2', 'tail')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.013, faces=6500)

def bear():
    J = dict(pelvis=(0, .55, .95), spine=(0, .1, 1.02), chest=(0, -.35, 1.0), neck0=(0, -.5, .98), neck1=(0, -.7, .95),
             nose=(0, -1.04, .82), tail0=(0, .78, .9), tail1=(0, .84, .84),
             hip=(.17, .55, .86), stifle=(.2, .42, .5), hock=(.18, .6, .16), hfet=(.18, .5, .04), hhoof=(.18, .4, 0),
             sho=(.18, -.35, .86), elb=(.2, -.3, .5), carp=(.18, -.32, .14), ffet=(.18, -.4, .04), fhoof=(.18, -.48, 0))
    def body(m):
        m.blob((0, .45, .86), (.31, .32, .34)); m.blob((0, .05, .84), (.33, .38, .37)); m.blob((0, -.32, .86), (.3, .3, .35))
        m.blob((0, -.3, 1.12), (.2, .26, .15))                                   # the shoulder hump
        m.tube((0, -.45, .96), (0, -.68, .93), .24, .2)
        m.blob((0, -.76, .93), (.17, .17, .155))
        m.tube((0, -.82, .89), (0, -1.0, .83), .095, .062)
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f((.15, .52, .8)), f(J['stifle']), .17, .12); m.tube(f(J['stifle']), f(J['hock']), .11, .085)
            m.blob(f((.18, .5, .05)), (.085, .15, .055))
            m.tube(f((.16, -.34, .82)), f(J['elb']), .15, .1); m.tube(f(J['elb']), f(J['carp']), .095, .08)
            m.blob(f((.18, -.4, .05)), (.085, .13, .055))
        m.ball(J['tail0'], .06)
    def parts(add):
        for s in (1, -1):
            add('ear', 'head', 0.006, lambda m, s=s: m.blob((.12 * s, -.72, 1.07), (.05, .025, .048), (0, .3 * s, 0)), 400)
            add('eye', 'head', None, (V(.085 * s, -.88, .97), .015), 0)
    def coat(p, n, nz):
        base, dark, tip = lin('5a3c25'), lin('34221a'), lin('8c6a46')
        c = base
        c = mixc(c, tip, sstep(.3, .9, n.z) * sstep(.95, 1.2, p.z) * .6)                         # grizzled hump and back
        c = mixc(c, dark, sstep(.55, .25, p.z) * .85)                                             # legs
        c = mixc(c, lin('9c7a56'), sstep(-.86, -.94, p.y) * .8)                                   # muzzle
        c = mixc(c, lin('120e0c'), sstep(-1.0, -1.04, p.y))                                       # nose
        c = mixc(c, lin('2a1c14'), sstep(.06, .0, p.z))                                           # pads
        return (c[0] * (1 + nz), c[1] * (1 + nz), c[2] * (1 + nz))
    def part_col(kind, p, n):
        if kind == 'ear': return mixc(lin('4a3020'), lin('2a1a12'), sstep(.3, .8, -n.y) * .7)
        return lin('0e0a08')
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.02, faces=7000)

def boar():
    J = dict(pelvis=(0, .42, .7), spine=(0, .05, .76), chest=(0, -.24, .76), neck0=(0, -.33, .74), neck1=(0, -.48, .68),
             nose=(0, -.86, .47), tail0=(0, .55, .7), tail1=(0, .6, .5),
             hip=(.1, .4, .64), stifle=(.11, .31, .4), hock=(.1, .42, .2), hfet=(.09, .39, .04), hhoof=(.09, .36, 0),
             sho=(.11, -.24, .62), elb=(.12, -.2, .4), carp=(.1, -.22, .17), ffet=(.1, -.22, .04), fhoof=(.1, -.26, 0))
    def body(m):
        m.blob((0, -.18, .6), (.2, .25, .26)); m.blob((0, .1, .6), (.19, .3, .23)); m.blob((0, .36, .6), (.17, .14, .19))
        m.blob((0, -.15, .84), (.05, .3, .07))                                   # the bristled mane
        m.blob((0, -.48, .62), (.12, .16, .14))
        m.tube((0, -.56, .6), (0, -.82, .48), .1, .056)
        m.blob((0, -.85, .47), (.052, .02, .046))                                # snout disc
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f((.1, .4, .62)), f(J['stifle']), .1, .058); m.tube(f(J['stifle']), f(J['hock']), .045, .03)
            m.tube(f(J['hock']), f(J['hfet']), .026, .022); m.tube(f(J['hfet']), f((.09, .37, .015)), .022, .027)
            m.tube(f((.11, -.24, .6)), f(J['elb']), .095, .055); m.tube(f(J['elb']), f(J['carp']), .042, .03)
            m.tube(f(J['carp']), f(J['ffet']), .027, .023); m.tube(f(J['ffet']), f((.1, -.25, .015)), .023, .028)
        m.tube(J['tail0'], J['tail1'], .018, .01)
    def parts(add):
        for s in (1, -1):
            add('ear', 'head', 0.005, lambda m, s=s: m.blob((.075 * s, -.42, .77), (.022, .03, .055), (-.4, .5 * s, 0)), 400)
            add('tusk', 'head', 0.004, lambda m, s=s: m.chain([(.045 * s, -.74, .455), (.07 * s, -.79, .5), (.07 * s, -.77, .55)], [.013, .01, .005]), 300)
            add('eye', 'head', None, (V(.07 * s, -.58, .67), .012), 0)
    def coat(p, n, nz):
        base, tip = lin('453a31'), lin('7c6c5c')
        c = mixc(base, tip, max(0, nz) * 5)                                                       # bristle tips
        c = mixc(c, lin('2a221c'), sstep(.4, .15, p.z) * .8)                                      # dark legs
        c = mixc(c, lin('1e1814'), sstep(.8, .9, p.z) * sstep(-.45, -.3, p.y) * sstep(.25, -.1, p.y))  # mane
        c = mixc(c, lin('6b5048'), sstep(-.83, -.86, p.y))                                        # snout disc
        c = mixc(c, lin('141010'), sstep(.04, .0, p.z))
        return (c[0] * (1 + nz * .4), c[1] * (1 + nz * .4), c[2] * (1 + nz * .4))
    def part_col(kind, p, n):
        if kind == 'tusk': return lin('efe6d2')
        if kind == 'ear': return lin('3a2f28')
        return lin('0e0a08')
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.012, faces=6000)

def rabbit():
    J = dict(pelvis=(0, .09, .14), spine=(0, .0, .16), chest=(0, -.07, .16), neck0=(0, -.1, .18), neck1=(0, -.12, .215),
             nose=(0, -.2, .195), tail0=(0, .15, .14), tail1=(0, .17, .15),
             hip=(.045, .08, .12), stifle=(.055, .03, .07), hock=(.05, .1, .025), hfet=(.05, .02, .008), hhoof=(.05, -.02, 0),
             sho=(.035, -.07, .12), elb=(.04, -.075, .07), carp=(.035, -.09, .025), ffet=(.035, -.1, .008), fhoof=(.035, -.115, 0))
    def body(m):
        m.blob((0, .04, .13), (.075, .115, .09)); m.blob((0, -.06, .13), (.058, .06, .072))
        for s in (1, -1): m.blob((.042 * s, .085, .1), (.042, .06, .06))
        m.blob((0, -.135, .2), (.044, .058, .045)); m.blob((0, -.18, .19), (.03, .025, .028))
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f(J['hock']), f((.05, -.03, .006)), .018, .012)
            m.tube(f(J['sho']), f(J['elb']), .016, .012); m.tube(f(J['elb']), f(J['carp']), .011, .009); m.tube(f(J['carp']), f((.035, -.11, .006)), .009, .009)
        m.blob((0, .15, .145), (.026, .024, .026))
    def parts(add):
        for s in (1, -1):
            add('ear', 'head', 0.003, lambda m, s=s: m.blob((.022 * s, -.105, .3), (.011, .022, .075), (.35, .25 * s, 0)), 400)
            add('eye', 'head', None, (V(.033 * s, -.155, .21), .009), 0)
    def coat(p, n, nz):
        base = lin('86705a')
        c = mixc(base, lin('5a4a3c'), sstep(.3, .9, n.z) * .5)
        c = mixc(c, lin('f0ebe2'), sstep(-.1, -.6, n.z) * sstep(.05, .1, p.z))                  # white belly
        c = mixc(c, lin('f4f0ea'), sstep(.13, .16, p.y) * sstep(.0, -.6, n.z + .5))              # the scut's underside
        c = mixc(c, lin('d8ccbc'), sstep(-.17, -.19, p.y) * .7)                                   # muzzle
        c = mixc(c, lin('3a2c24'), sstep(-.195, -.205, p.y))
        return (c[0] * (1 + nz), c[1] * (1 + nz), c[2] * (1 + nz))
    def part_col(kind, p, n):
        if kind == 'ear': return mixc(lin('86705a'), lin('2c2420'), sstep(.34, .37, p.z))
        return lin('0c0806')
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.0045, faces=3200)

# ---------------------------------------------------------------------------------------------------------------
def seg_dist(p, a, b):
    ab = b - a; t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length

def finish(name, spec, seed):
    random.seed(seed)
    J = {k: V(*v) for k, v in spec['J'].items()}
    bdefs = [(n, J[a], J[b], p) for n, a, b, p in spec['bones']]
    for s, suf in ((1, '_L'), (-1, '_R')):
        for n, a, b, p in spec['legs']:
            fa, fb = J[a].copy(), J[b].copy(); fa.x *= s; fb.x *= s
            bdefs.append((n + suf, fa, fb, p if p in ('hips', 'chest') else p + suf))

    m = Meta(spec['res']); spec['body'](m)
    me = m.mesh(spec['faces'])
    bm = bmesh.new(); bm.from_mesh(me); bpy.data.meshes.remove(me)
    tag = bm.verts.layers.int.new('part')   # 0 body; >0 rigid part id
    parts = [None]
    def add(kind, bone, res, what, faces):
        parts.append((bone, kind)); pid = len(parts) - 1
        if kind == 'eye':
            c, r = what
            before = set(bm.verts)
            bmesh.ops.create_uvsphere(bm, u_segments=14, v_segments=10, radius=r, matrix=Matrix.Translation(c))
            new = [v for v in bm.verts if v not in before]
            for f in {f for v in new for f in v.link_faces}: f.material_index = 1
            for v in new: v[tag] = pid
            return
        pm = Meta(res); what(pm); pme = pm.mesh(faces)
        before = set(bm.verts)
        bm.from_mesh(pme); bpy.data.meshes.remove(pme)
        for v in bm.verts:
            if v not in before: v[tag] = pid
    spec['parts'](add)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.normal_update()

    # colour, per vertex (point domain), and a UV map wrapped round the body for the fur detail
    cols, uvs = [], []
    zc = sum(v.co.z for v in bm.verts) / len(bm.verts)
    for v in bm.verts:
        p, n = v.co, v.normal
        nz = (noise.noise(p * 9.0) * .07 + noise.noise(p * 31.0) * .05)  # mottling
        pid = v[tag]
        c = spec['coat'](p, n, nz) if pid == 0 else spec['part_col'](parts[pid][1], p, n)
        cols.append(c)
    uv_lay = bm.loops.layers.uv.new('UVMap')
    for f in bm.faces:
        for lp in f.loops:
            p = lp.vert.co
            ang = math.atan2(p.x, p.z - zc) / math.pi
            lp[uv_lay].uv = (ang * 2.0, p.y * 3.0 + p.z * .5)
    me = bpy.data.meshes.new(name + '_body'); bm.to_mesh(me)
    ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for i, c in enumerate(cols): ca.data[i].color = (c[0], c[1], c[2], 1)
    me.color_attributes.active_color = ca
    part_of = [v[tag] for v in bm.verts]
    bm.free()
    me.materials.append(MAT_COAT); me.materials.append(MAT_EYE)
    for p in me.polygons: p.use_smooth = True

    # the armature
    arm = bpy.data.armatures.new(name)
    ao = bpy.data.objects.new(name, arm); scene.collection.objects.link(ao)
    bpy.context.view_layer.objects.active = ao
    bpy.ops.object.mode_set(mode='EDIT')
    X = V(1, 0, 0)
    for n, a, b, p in bdefs:
        eb = arm.edit_bones.new(name + '_' + n); eb.head = a; eb.tail = b
        y = (b - a).normalized()
        z = X.cross(y)
        if z.length < 1e-4: z = V(0, 0, 1)
        eb.align_roll(z.normalized())
        if p: eb.parent = arm.edit_bones[name + '_' + p]; eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')

    mo = bpy.data.objects.new(name + '_body', me); scene.collection.objects.link(mo)
    mo.parent = ao
    mod = mo.modifiers.new('arm', 'ARMATURE'); mod.object = ao
    groups = {n: mo.vertex_groups.new(name=name + '_' + n) for n, *_ in bdefs}
    segs = [(n, a, b) for n, a, b, _ in bdefs]
    for i, v in enumerate(me.vertices):
        pid = part_of[i]
        if pid:
            groups[parts[pid][0]].add([i], 1.0, 'REPLACE'); continue
        p = v.co
        ds = sorted(((seg_dist(p, a, b), n) for n, a, b in segs))[:4]
        ws = [(1.0 / (d ** 4 + 1e-7), n) for d, n in ds]
        # a bone much further than the nearest one has no say (keeps a flank off the far leg)
        d0 = ds[0][0]
        ws = [(w, n) for (w, n), (d, _) in zip(ws, ds) if d < d0 * 1.8 + .01]
        tot = sum(w for w, _ in ws)
        for w, n in ws: groups[n].add([i], w / tot, 'REPLACE')
    return ao

for i, (name, fn) in enumerate((('deer', deer), ('wolf', wolf), ('bear', bear), ('boar', boar), ('rabbit', rabbit))):
    ao = finish(name, fn(), i + 1)
    ao.location.x = i * 3.0  # side by side in the file (the game takes each by name and puts it where it belongs)
    print(name, 'built')

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_skins=True,
                          export_animations=False, export_normals=True, export_attributes=False)
print('wrote', OUT)
