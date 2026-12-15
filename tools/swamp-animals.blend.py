# Builds the swamps' animals in Blender, the same way as the wild animals (tools/animals.blend.py: metaballs laid
# along a skeleton, decimated, vertex-painted, skinned to an armature the game moves):
#   · croc (a Nile crocodile, ~3.3 m: the long flat snout with its teeth showing, the eyes and nostrils on top so it
#     can lie with only those above the water, the double row of armoured scutes down the back and the tail's
#     crest, sprawled legs, olive-grey above with dark bands, pale yellow beneath);
#   · egret (a great egret, ~1 m tall: all white, the long S-curved neck, the yellow dagger bill, long black legs).
#
#   python3 tools/swamp-animals.blend.py public/assets/models/swamp-animals.glb
import sys, os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(os.path.join(HERE, 'animals.blend.py')).read()
exec(SRC.split('\nfor i, (name, fn) in enumerate(')[0])   # the helpers: Meta, finish, lin, mixc, sstep, …
OUT = sys.argv[-1]

def croc():
    J = dict(pelvis=(0, .55, .26), spine=(0, .05, .28), chest=(0, -.45, .26), neck0=(0, -.62, .25), neck1=(0, -.8, .25),
             nose=(0, -1.6, .19), tail0=(0, .75, .25), tail1=(0, 1.35, .2), tail2=(0, 1.9, .14),
             hip=(.2, .55, .22), stifle=(.46, .5, .17), hock=(.54, .62, .05), hfet=(.56, .55, .02), hhoof=(.58, .45, 0),
             sho=(.2, -.42, .22), elb=(.42, -.38, .15), carp=(.47, -.46, .04), ffet=(.49, -.52, .02), fhoof=(.51, -.58, 0))
    def body(m):
        m.blob((0, .45, .24), (.24, .35, .115)); m.blob((0, -.05, .25), (.27, .42, .125)); m.blob((0, -.45, .24), (.22, .25, .115))
        m.tube((0, -.6, .26), (0, -.8, .26), .16, .14)                           # the thick neck
        m.blob((0, -.92, .25), (.15, .17, .1))                                   # the back of the skull
        m.tube((0, -1.0, .235), (0, -1.58, .19), .08, .042)                      # the long snout
        m.blob((0, -1.12, .17), (.11, .4, .045))                                  # the lower jaw, wide at the back
        for s in (1, -1):
            m.blob((.07 * s, -.9, .335), (.04, .05, .035))                       # the eye bumps
        m.blob((0, -1.56, .225), (.042, .04, .022))                               # the nostril knob
        m.chain([J['tail0'], J['tail1'], J['tail2'], (0, 2.2, .1)], [.2, .14, .08, .03])
        for k in range(16):                                                     # the crest down the tail
            t = k / 15; y = .75 + 1.4 * t
            m.ball((0, y, .23 + (1 - t) * .12 - t * .05 + .07 * (1 - t * .7)), .028 * (1 - t * .5))
        for k in range(14):                                                     # the scutes down the back
            y = -.5 + k * .09
            for s in (1, -1): m.ball((.075 * s, y, .355 - abs(y) * .02), .022)
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f((.18, .55, .22)), f(J['stifle']), .09, .065); m.tube(f(J['stifle']), f(J['hock']), .06, .045)
            m.blob(f((.48, .55, .025)), (.06, .09, .022))
            m.tube(f((.18, -.42, .22)), f(J['elb']), .075, .055); m.tube(f(J['elb']), f(J['carp']), .05, .04)
            m.blob(f((.42, -.55, .025)), (.05, .07, .02))
    def parts(add):
        for s in (1, -1):
            def teeth(m, s=s):
                for k in range(12):
                    y = -1.52 + k * .045
                    m.tube((.052 * s + .003 * k * s, y, .18), (.06 * s + .003 * k * s, y, .135), .009, .003)
            add('tooth', 'head', 0.003, teeth, 600)
            add('eye', 'head', None, (V(.075 * s, -.9, .355), .02), 0)
    def coat(p, n, nz):
        top, band, belly = lin('5c6340'), lin('2e3322'), lin('d2c690')
        c = top
        c = mixc(c, band, sstep(.2, .7, n.z) * sstep(.6, .9, abs(((p.y * 2.6) % 1.0) - .5) * 2) * sstep(.1, .3, p.y) * .8)  # bands on back and tail
        c = mixc(c, lin('2f3420'), sstep(.3, .9, n.z) * sstep(.35, .42, p.z) * .7)              # the darker scutes
        c = mixc(c, belly, sstep(-.05, -.5, n.z))                                               # the pale belly
        c = mixc(c, mixc(top, belly, .45), sstep(.4, .9, abs(n.x)) * sstep(.25, .12, p.z) * .6)   # paler flanks low down
        c = mixc(c, lin('a99c6a'), sstep(-.98, -1.05, p.y) * sstep(.2, .14, p.z) * .7)            # the jaw's pale edge
        return (c[0] * (1 + nz), c[1] * (1 + nz), c[2] * (1 + nz))
    def part_col(kind, p, n):
        if kind == 'tooth': return lin('f2ecd8')
        return lin('9c8a2a')  # yellow-green eyes
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips'), ('tail2', 'tail1', 'tail2', 'tail')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.014, faces=7000)

def egret():
    # a bird on two legs: the 'legs' are its legs (thigh…toe) and its folded wings (arm…fing, along its sides)
    J = dict(pelvis=(0, .1, .6), spine=(0, 0, .64), chest=(0, -.1, .66), neck0=(0, -.13, .72), neck1=(0, -.07, .92),
             nose=(0, -.36, 1.0), tail0=(0, .18, .6), tail1=(0, .3, .55),
             hip=(.04, .03, .58), stifle=(.045, .06, .48), hock=(.045, .03, .26), hfet=(.045, .0, .02), hhoof=(.045, -.09, 0),
             sho=(.07, -.1, .66), elb=(.09, 0, .64), carp=(.08, .14, .62), ffet=(.06, .24, .59), fhoof=(.05, .3, .57))
    def body(m):
        m.blob((0, .02, .63), (.065, .17, .072), (-.25, 0, 0))                    # the body, tipped up at the breast
        for s in (1, -1): m.blob((.05 * s, .07, .64), (.04, .16, .06), (-.2, 0, 0))  # the folded wings
        m.blob((0, .22, .58), (.04, .1, .025), (.35, 0, 0))                      # the tail and the long plumes
        m.chain([(0, -.1, .68), (0, -.16, .76), (0, -.1, .84), (0, -.06, .92), (0, -.12, 1.0)], [.04, .03, .026, .024, .03])  # the S neck
        m.blob((0, -.14, 1.0), (.028, .045, .028))                               # the head
        for s in (1, -1):
            f = (lambda p: p) if s > 0 else mirror
            m.tube(f(J['hip']), f(J['stifle']), .03, .018)                        # the feathered thigh
            m.tube(f(J['stifle']), f(J['hock']), .014, .009); m.tube(f(J['hock']), f(J['hfet']), .008, .007)
            for a in (-.5, 0, .5): m.tube(f(J['hfet']), f((.045 + .06 * a, -.08 + abs(a) * .04, .006)), .006, .004)  # toes
            m.tube(f(J['hfet']), f((.045, .05, .006)), .005, .004)
    def parts(add):
        add('bill', 'head', 0.003, lambda m: m.tube((0, -.16, 1.0), (0, -.36, .985), .016, .003), 400)
        for s in (1, -1):
            add('eye', 'head', None, (V(.02 * s, -.155, 1.012), .007), 0)
    def coat(p, n, nz):
        c = lin('f4f2ec')
        c = mixc(c, lin('dcd8cc'), sstep(.2, -.5, n.z) * .5)                                    # a little grey beneath
        c = mixc(c, lin('15130f'), sstep(.49, .44, p.z) * sstep(.14, .08, abs(p.y + .0)))         # the black legs
        c = mixc(c, lin('b8c24a'), sstep(-.17, -.19, p.y) * sstep(.97, 1.0, p.z) * .6)           # a little green at the face
        return (c[0] * (1 + nz * .3), c[1] * (1 + nz * .3), c[2] * (1 + nz * .3))
    def part_col(kind, p, n):
        if kind == 'bill': return lin('e8b81c')
        return lin('d8b21a')
    bones = [('hips', 'pelvis', 'spine', None), ('spine', 'spine', 'chest', 'hips'), ('chest', 'chest', 'neck0', 'spine'),
             ('neck', 'neck0', 'neck1', 'chest'), ('head', 'neck1', 'nose', 'neck'), ('tail', 'tail0', 'tail1', 'hips')]
    legs = [('thigh', 'hip', 'stifle', 'hips'), ('shin', 'stifle', 'hock', 'thigh'), ('foot', 'hock', 'hfet', 'shin'), ('toe', 'hfet', 'hhoof', 'foot'),
            ('arm', 'sho', 'elb', 'chest'), ('fore', 'elb', 'carp', 'arm'), ('hand', 'carp', 'ffet', 'fore'), ('fing', 'ffet', 'fhoof', 'hand')]
    return dict(J=J, body=body, parts=parts, coat=coat, part_col=part_col, bones=bones, legs=legs, res=.006, faces=3500)

for i, (name, fn) in enumerate((('croc', croc), ('egret', egret))):
    ao = finish(name, fn(), i + 11)
    ao.location.x = i * 3.0
    print(name, 'built')

bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=False, export_skins=True,
                          export_animations=False, export_normals=True, export_attributes=False)
print('wrote', OUT)
