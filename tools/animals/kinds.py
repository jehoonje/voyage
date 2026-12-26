# The five wild animals of the hunting grounds, from the skeleton out (sculpt.py says how the solids melt together).
# Proportions are taken from life: a red deer stag 1.2 m at the withers, a grey wolf 0.8 m, a brown bear 1.15 m over
# the hump, a wild boar 0.85 m, a brown hare 0.55 m long.
import numpy as np
from sculpt import Body, axis, lin, ss, mix, noise, tube, leaf, eyeball

def sym(bones):
    """the left side's bones, and the right side's from them"""
    out = []
    for n, p, c in bones:
        if n.endswith('_L'):
            out.append((n, p, c)); out.append((n[:-1] + 'R', p[:-1] + 'R' if p and p.endswith('_L') else p, (-c[0], c[1], c[2])))
        else: out.append((n, p, c))
    return out
def legbones(hip, knee, hock, fet, blade, sho, elb, carp, ffet):
    return [('thigh_L', 'hips', hip), ('shin_L', 'thigh_L', knee), ('foot_L', 'shin_L', hock), ('toe_L', 'foot_L', fet),
            ('blade_L', 'chest', blade), ('arm_L', 'blade_L', sho), ('fore_L', 'arm_L', elb), ('hand_L', 'fore_L', carp), ('fing_L', 'hand_L', ffet)]
TRUNK = ['hips', 'spine', 'chest', 'belly', 'thigh_L', 'thigh_R', 'blade_L', 'blade_R', 'arm_L', 'arm_R']
def charts(J, r):
    """how the hair's map unrolls: the trunk, neck, head, tail and each leg along its own length. r: how far round"""
    P = {b[0]: np.array(b[2], float) for b in J}; c = []; m = {}
    def ch(a, b, rad, names):
        c.append((tuple(a), tuple(b), rad))
        for n in names: m[n] = len(c) - 1
    ch(P['chest'] * [0, 0, 0] + [0, r['mid'], P['chest'][2]], [0, r['mid'], P['hips'][2]], r['trunk'], TRUNK)
    ch(P['neck2'] + (P['head'] - P['neck2']), P['neck'], r['neck'], ['neck', 'neck2'])
    ch(r['nose'], P['head'], r['head'], ['head', 'jaw', 'ear_L', 'ear_R', 'antler'])
    ch(P['tail'], P['tail2'] + (P['tail2'] - P['tail']) * .01, r['tail'], ['tail', 'tail2', 'tail3'])
    for s in 'LR':
        ch(P['shin_' + s], P['foot_' + s], r['leg'], ['shin_' + s]); ch(P['foot_' + s], P['toe_' + s], r['leg'], ['foot_' + s, 'toe_' + s])
        ch(P['fore_' + s], P['fing_' + s], r['leg'], ['fore_' + s, 'hand_' + s, 'fing_' + s])
    for b in J: m.setdefault(b[0], 0)
    return c, m

def eye_set(B, c, r, out, lid=1.32, gape=(.95, .62), brow=.4, tilt=0.):
    """the eye's place in the head: lids round it, open in an almond"""
    o = np.array(out, float); o /= np.linalg.norm(o); c = np.array(c, float); yaw = np.arctan2(o[0], o[2]); pitch = -np.arcsin(o[1])
    B.mass(c - o * r * .15, (r * lid, r * lid, r * lid), 'head', k=r * .9)
    B.mass(c + o * r * 1.05, (r * gape[0], r * gape[1], r * 1.1), 'head', pitch=pitch, yaw=yaw, roll=tilt, k=r * .35, cut=True)

def flow_quad(headz, necky, up=.0):
    """hair on a four-legged animal: back along the body and a little down, down the legs, back from the nose"""
    def f(P, N):
        d = np.zeros_like(P); d[:, 2] = -1; d[:, 1] = -.45 * np.clip(1 - np.abs(N[:, 1]), 0, 1) + up
        return d
    return f

# ------------------------------------------------------------------------------------------------------------------
def deer():
    B = Body(); L = B.limb; M = B.mass
    J = sym([('hips', None, (0, 1.02, -.38)), ('spine', 'hips', (0, 1.05, -.08)), ('chest', 'spine', (0, 1.04, .22)), ('belly', 'spine', (0, .93, .02)),
             ('neck', 'chest', (0, 1.08, .40)), ('neck2', 'neck', (0, 1.31, .565)), ('head', 'neck2', (0, 1.555, .69)), ('jaw', 'head', (0, 1.515, .735)),
             ('ear_L', 'head', (.052, 1.612, .672)), ('antler', 'head', (0, 1.625, .70)), ('tail', 'hips', (0, 1.10, -.585)), ('tail2', 'tail', (0, 1.03, -.645))]
            + legbones((.10, .97, -.41), (.125, .72, -.255), (.108, .505, -.545), (.102, .115, -.50),
                       (.075, 1.15, .27), (.115, .92, .425), (.115, .75, .265), (.103, .425, .305), (.10, .115, .30)))
    # the trunk: a deep narrow chest, the belly tucked up behind it
    M((0, .985, .20), (.158, .235, .27), 'chest', pitch=.12, k=.06); M((0, .985, -.07), (.170, .195, .32), 'spine', pitch=.10, k=.10)
    M((0, 1.015, -.36), (.145, .170, .235), 'hips', k=.09); M((0, 1.165, .23), (.042, .07, .17), 'chest', k=.07)
    M((0, 1.105, -.40), (.095, .085, .19), 'hips', pitch=-.1, k=.07); L((0, 1.17, .16), (0, 1.15, -.36), .035, .04, 'spine', k=.08)
    M((0, .91, .37), (.090, .15, .11), 'chest', pitch=-.25, k=.09)
    # hindquarters
    M((.098, .94, -.40), (.072, .20, .15), 'thigh_L', pitch=-.35, k=.07); L((.10, .93, -.36), (.125, .735, -.265), .10, .060, 'thigh_L', k=.05)
    L((.082, 1.01, -.55), (.112, .71, -.40), .062, .030, 'thigh_L', k=.05)
    L((.125, .72, -.262), (.111, .545, -.505), .056, .030, 'shin_L', k=.04); L((.118, .70, -.36), (.110, .525, -.553), .038, .015, 'shin_L', k=.03)
    M((.108, .505, -.55), (.026, .046, .036), 'foot_L', pitch=.3, k=.03); L((.108, .49, -.547), (.103, .15, -.507), .0225, .0185, 'foot_L', k=.02)
    L((.108, .50, -.572), (.104, .16, -.525), .010, .009, 'foot_L', k=.015)
    # forequarters: the shoulder blade's muscle over the ribs, the forearm's bulge above a clean knee
    M((.100, 1.03, .27), (.050, .19, .095), 'blade_L', pitch=-.35, k=.05); M((.112, .925, .385), (.052, .085, .075), 'arm_L', k=.05)
    L((.112, .92, .38), (.116, .765, .272), .072, .052, 'arm_L', k=.05); M((.112, .86, .24), (.042, .10, .07), 'arm_L', k=.045)
    L((.116, .755, .270), (.105, .46, .302), .050, .026, 'fore_L', k=.035); M((.118, .69, .292), (.032, .08, .034), 'fore_L', k=.03)
    M((.103, .425, .307), (.027, .044, .030), 'hand_L', k=.025); L((.103, .40, .302), (.101, .15, .30), .0215, .0185, 'hand_L', k=.02)
    L((.103, .40, .282), (.101, .16, .283), .010, .009, 'hand_L', k=.015)
    for z, t in ((-.50, 'toe_L'), (.30, 'fing_L')):  # pasterns, cloven hooves, dew claws
        M((.101, .118, z), (.022, .027, .027), t, k=.02); L((.101, .108, z + .004), (.101, .05, z + .038), .0185, .0195, t, k=.015)
        for s in (-.0125, .0125): L((.101 + s, .032, z + .044), (.101 + s * 1.05, .012, z + .072), .0165, .0125, t, k=.005)
        L((.101 - .013, .105, z - .026), (.101 - .014, .085, z - .032), .007, .005, t, k=.008); L((.101 + .013, .105, z - .026), (.101 + .014, .085, z - .032), .007, .005, t, k=.008)
    # the neck, thick and shaggy underneath (a stag's), and the head: long, fine-muzzled, wide between the eyes
    L((0, 1.03, .31), (0, 1.29, .545), .158, .116, 'neck', k=.10); L((0, 1.29, .545), (0, 1.52, .670), .112, .072, 'neck2', k=.06)
    L((0, 1.00, .42), (0, 1.27, .60), .085, .070, 'neck', k=.10)
    M((0, 1.572, .722), (.057, .056, .082), 'head', pitch=.35, k=.04); L((0, 1.56, .76), (0, 1.462, .955), .052, .031, 'head', k=.03)
    M((0, 1.457, .975), (.031, .029, .030), 'head', k=.02); M((0, 1.520, .775), (.045, .046, .066), 'head', pitch=.3, k=.03)
    L((0, 1.500, .765), (0, 1.430, .945), .032, .017, 'jaw', k=.018); M((0, 1.430, .958), (.018, .012, .017), 'jaw', k=.012)
    M((.036, 1.603, .748), (.018, .012, .030), 'head', pitch=.4, k=.02); L((.030, 1.618, .700), (.036, 1.650, .692), .021, .017, 'head', k=.02)
    M((.0165, 1.466, 1.000), (.0055, .0085, .009), 'head', yaw=.5, k=.006, cut=True); L((.026, 1.446, .965), (.036, 1.463, .895), .0028, .0020, 'head', k=.004, cut=True)
    EYE = (.0465, 1.570, .776); OUT = (.90, .10, .42); eye_set(B, EYE, .0155, OUT, tilt=.35)
    L((0, 1.10, -.565), (0, 1.03, -.645), .035, .026, 'tail', k=.03); M((0, 1.02, -.650), (.024, .045, .022), 'tail2', pitch=-.6, k=.025)
    B.lump = [(lambda P: .0045 * ss(.55, .8, P[..., 1]) * (1 - ss(1.42, 1.5, P[..., 1])), 9., (1, .7, 1)), (lambda P: .006 * ss(1.0, 1.1, P[..., 1]) * ss(.42, .55, P[..., 2]) * (1 - ss(1.4, 1.5, P[..., 1])), 26., (1, .35, 1))]
    c = {k: lin(v) for k, v in dict(base='71492e', back='46301f', flank='7f583a', belly='9c856a', rump='c4a878', leg='584334', neck='55402f', face='664a36', muzzle='78624f', chin='b3a187', dark='17110e', horn='2a221d', tail='8a5630').items()}
    def coat(P, N, A):
        x, y, z = P.T; ax = np.abs(x); n1 = noise(P, 7); n2 = noise(P * [1, 1, .35], 60, 2); hd = ss(1.44, 1.52, y + (z - .7) * .35) * ss(.60, .66, z)
        C = np.tile(c['base'], (len(P), 1)); C = mix(C, c['flank'], ss(-.3, .6, n1) * .6)
        C = mix(C, c['back'], (1 - ss(.02, .10, ax)) * ss(.3, .9, N[:, 1]) * ss(.95, 1.08, y) * .85)
        C = mix(C, c['neck'], ss(.36, .52, z) * ss(.95, 1.1, y) * (1 - hd) * .8); C = mix(C, c['back'], ss(.42, .56, z) * ss(.1, -.5, N[:, 1]) * ss(1.0, 1.1, y) * (1 - hd) * .55)
        C = mix(C, c['belly'], ss(-.15, -.75, N[:, 1]) * ss(.66, .76, y) * (1 - ss(1.0, 1.1, y)) * (1 - ss(.20, .32, z)) * .9)
        C = mix(C, c['belly'], ss(.09, .04, ax) * ss(.62, .72, y) * (1 - ss(.86, .95, y)) * .7)
        r = np.sqrt((x / .125) ** 2 + ((y - 1.0) / .155) ** 2); rump = ss(1.12, .85, r + n2 * .05) * ss(-.44, -.50, z) * ss(-.05, -.3, N[:, 2])
        C = mix(C, c['dark'], ss(1.30, 1.12, r) * ss(-.46, -.52, z) * .35 * (1 - rump)); C = mix(C, c['rump'], rump)
        C = mix(C, c['leg'], ss(.62, .45, y) * .85); C = mix(C, c['belly'], ss(.55, .3, y) * ss(.105, .085, ax) * .35)
        C = mix(C, c['face'], hd); C = mix(C, c['back'], hd * ss(.35, .9, N[:, 1]) * (1 - ss(.015, .045, ax)) * .55)
        C = mix(C, c['muzzle'], hd * ss(.86, .93, z)); C = mix(C, c['chin'], hd * ss(.87, .90, z) * ss(1.452, 1.436, y - (z - .95) * -.3) * .9)
        C = mix(C, c['dark'], ss(.972, .990, z) * ss(1.446, 1.456, y)); d = np.linalg.norm(np.abs(P) * [1, 1, 1] - np.array(EYE), axis=1)
        C = mix(C, c['chin'], ss(.034, .024, d) * .28); C = mix(C, c['dark'], ss(.0225, .0185, d) * .95)
        C = mix(C, c['tail'], ss(-.60, -.63, z) * ss(1.12, .9, y) * ss(.4, -.4, N[:, 1] * 0 + N[:, 2] * -1) * .6)
        C = mix(C, c['horn'], ss(.055, .045, y)); C = C * (1 + n1 * .10 + n2 * .10)[:, None]
        return C * (.50 + .50 * A)[:, None]
    def gloss(P, N): return np.maximum(ss(.972, .990, P[:, 2]) * ss(1.446, 1.456, P[:, 1]) * .75, ss(.055, .045, P[:, 1]) * .45)
    f0 = flow_quad(.7, 1.2)
    def hair(P, N):
        x, y, z = P.T; d = f0(P, N); hd = ss(1.44, 1.52, y + (z - .7) * .35) * ss(.60, .66, z); nk = ss(.34, .46, z) * ss(1.0, 1.1, y) * (1 - hd)
        d = mix(d, np.array([0, -.85, -.35]), nk); d = mix(d, np.array([0, .45, -1.]), hd); leg = ss(.80, .66, y); d = mix(d, np.array([0, -1., -.12]), leg)
        l = np.full(len(P), .022); l = np.where(leg > .5, .008, l); l = l + nk * (.022 + .035 * ss(.2, -.4, N[:, 1]) + .02 * ss(.5, .6, z)); l = l * (1 - hd) + .005 * hd
        l = np.maximum(l, .055 * ss(-.48, -.56, z) * ss(.9, 1.0, y)); l = l * ss(.10, .14, y); return d, l * (1 - ss(.93, .96, z))
    def ears(M_, ix, lv):
        for s in (1, -1):
            nm = 'ear_L' if s > 0 else 'ear_R'
            P, F, t, i, v = leaf((.050 * s, 1.606, .676), (.88 * s, .52, -.30), (.25 * s, .10, 1.), .175, .082, cup=.62, nu=(7, 4, 2)[lv], nv=(4, 2, 2)[lv], thick=.005)
            C = mix(np.tile(c['face'] * .9, (len(P), 1)), c['dark'], ss(.75, 1., t) * .6); C = mix(C, lin('c9b9a2'), i * (.35 + .5 * np.abs(v)) * ss(1., .8, t)); C = mix(C, lin('8a6a58'), i * (1 - np.abs(v)) * .5)
            M_.part(P, F, C, ix[nm], H=None)
            if lv < 2:
                p, f, col, n = eyeball(np.array(EYE) * [s, 1, 1], .0155, np.array(OUT) * [s, 1, 1], '2a1a10', pupil=.62, slot=.55, seg=(12, 6)[lv]); M_.part(p, f, col, ix['head'], 1.0, N=n)
            sd = (7, 5, 3)[lv]
            def tine(pth, rd, burr=0):
                p, f = tube([(a * s, b, z) for a, b, z in pth], rd, sd); u = np.repeat(np.arange(len(pth)) / (len(pth) - 1), sd); u = np.append(u, 1.); yy = p[:, 1]
                col = mix(np.tile(lin('4a3625'), (len(p), 1)), lin('d9cba9'), ss(.62, 1., u)); col = mix(col, lin('2c2018'), ss(1.70, 1.64, yy) * .5) * (1 + noise(p, 70)[:, None] * .22); M_.part(p, f, col, ix['antler'], .35)
            q = lambda *a: a if lv == 0 else (a if lv == 1 else (a[0], a[len(a) // 2], a[-1]))
            r_ = lambda *a: a if lv < 2 else (a[0] * 1.15, a[len(a) // 2] * 1.15, a[-1])
            tine(q((.036, 1.640, .692), (.066, 1.715, .668), (.128, 1.830, .610), (.195, 1.965, .575), (.222, 2.095, .590), (.198, 2.215, .635), (.170, 2.290, .665)), r_(.0235, .0195, .0175, .0165, .0145, .0105, .004))
            tine(q((.050, 1.672, .690), (.066, 1.690, .765), (.082, 1.745, .845), (.080, 1.810, .872)), r_(.0135, .0125, .009, .003))
            if lv < 2:
                tine([(.072, 1.725, .664), (.100, 1.765, .735), (.122, 1.830, .785)], (.012, .010, .003)); tine([(.176, 1.925, .584), (.232, 1.965, .645), (.262, 2.045, .690)], (.013, .0105, .003))
            tine(q((.219, 2.110, .594), (.276, 2.175, .580), (.300, 2.255, .600)), r_(.0115, .0085, .003))
            if lv < 2: tine([(.205, 2.180, .620), (.215, 2.250, .570), (.210, 2.310, .545)], (.009, .007, .003))
    ch, cm = charts(J, dict(mid=1.0, trunk=.17, neck=.10, nose=(0, 1.44, 1.0), head=.05, tail=.03, leg=.03))
    return dict(name='deer', body=B, bones=J, axes=(axis(-.32, .32, .0085, [(-.07, .07, .0042)]), axis(-.02, 1.72, .0085, [(1.42, 1.66, .0042), (0, .12, .005)]), axis(-.74, 1.06, .0085, [(.68, 1.03, .0042)])),
                soft=.012, spread=30, coat=coat, gloss=gloss, hair=hair, parts=ears, charts=ch, chart=cm, tile=.30, fluff=.2,
                imp=lambda P: 1 + 2.2 * ss(1.44, 1.52, P[:, 1] + (P[:, 2] - .7) * .35) * ss(.60, .7, P[:, 2]) + .8 * ss(.16, .08, P[:, 1]), tris=(5200, 1700, 420))


def paw(B, x, z, w, l, h, bone, toes, claw=None):
    """a soft foot: the pad and its toes, pointing the way it goes"""
    B.mass((x, h, z), (w, h * 1.05, l), bone, k=h * .7)
    for i in range(toes):
        s = (i / (toes - 1) * 2 - 1); r = w * (1.05 / toes + .06); q = 1 - .22 * abs(s) ** 1.6
        B.limb((x + s * w * .62, h * .85, z + l * .35 * q), (x + s * w * .74, h * .62, z + l * 1.08 * q), r, r * .82, bone, k=h * .22)

# ------------------------------------------------------------------------------------------------------------------
def wolf():
    B = Body(); L = B.limb; M = B.mass
    J = sym([('hips', None, (0, .70, -.27)), ('spine', 'hips', (0, .73, -.04)), ('chest', 'spine', (0, .72, .19)), ('belly', 'spine', (0, .63, .02)),
             ('neck', 'chest', (0, .755, .31)), ('neck2', 'neck', (0, .855, .415)), ('head', 'neck2', (0, .935, .495)), ('jaw', 'head', (0, .908, .548)),
             ('ear_L', 'head', (.043, .985, .497)), ('tail', 'hips', (0, .725, -.405)), ('tail2', 'tail', (0, .60, -.535)), ('tail3', 'tail2', (0, .46, -.60))]
            + legbones((.072, .665, -.27), (.088, .465, -.165), (.083, .275, -.40), (.080, .055, -.355),
                       (.055, .79, .19), (.083, .625, .305), (.088, .475, .185), (.078, .155, .205), (.078, .050, .228)))
    M((0, .628, .165), (.148, .208, .220), 'chest', pitch=.10, k=.05); M((0, .655, -.06), (.150, .172, .255), 'spine', pitch=.08, k=.08)
    M((0, .682, -.265), (.134, .146, .172), 'hips', k=.07); L((0, .775, .15), (0, .772, -.29), .036, .036, 'spine', k=.07); M((0, .79, .18), (.045, .05, .12), 'chest', k=.06)
    M((0, .58, .28), (.092, .122, .088), 'chest', k=.07)
    M((.070, .63, -.265), (.068, .162, .136), 'thigh_L', pitch=-.3, k=.05); L((.072, .63, -.235), (.088, .480, -.172), .096, .066, 'thigh_L', k=.04)
    L((.060, .685, -.365), (.083, .45, -.285), .052, .030, 'thigh_L', k=.04)
    L((.088, .465, -.17), (.084, .305, -.375), .062, .038, 'shin_L', k=.03); L((.084, .45, -.27), (.083, .285, -.412), .034, .019, 'shin_L', k=.025)
    M((.083, .275, -.405), (.028, .039, .036), 'foot_L', pitch=.3, k=.02); L((.083, .265, -.400), (.080, .065, -.358), .0305, .0290, 'foot_L', k=.015)
    M((.074, .69, .205), (.050, .142, .087), 'blade_L', pitch=-.35, k=.04); L((.083, .62, .295), (.088, .480, .19), .080, .064, 'arm_L', k=.04)
    M((.084, .555, .165), (.040, .082, .057), 'arm_L', k=.035)
    L((.088, .47, .187), (.079, .175, .206), .061, .0385, 'fore_L', k=.025); M((.078, .16, .207), (.035, .037, .036), 'hand_L', k=.02); L((.078, .15, .206), (.078, .060, .224), .0330, .0310, 'hand_L', k=.015)
    paw(B, .080, -.335, .047, .049, .031, 'toe_L', 4); paw(B, .078, .248, .051, .053, .033, 'fing_L', 4)
    # the ruff and the head: a broad skull, a long muzzle with a step down from the brow
    L((0, .735, .25), (0, .86, .42), .162, .134, 'neck', k=.08); L((0, .86, .42), (0, .925, .495), .122, .094, 'neck2', k=.05)
    M((0, .945, .523), (.076, .063, .076), 'head', k=.035); M((0, .962, .565), (.044, .028, .040), 'head', pitch=.4, k=.025)
    M((.044, .905, .512), (.043, .060, .055), 'head', yaw=.4, k=.035)
    L((0, .927, .580), (0, .897, .738), .044, .0290, 'head', k=.022); M((0, .910, .757), (.0165, .0135, .013), 'head', k=.007)
    L((0, .900, .560), (0, .871, .712), .035, .0185, 'jaw', k=.012); M((0, .870, .722), (.014, .010, .012), 'jaw', k=.008)
    M((.030, .976, .585), (.020, .010, .022), 'head', pitch=.5, yaw=.5, k=.014)
    L((.012, .880, .752), (.029, .893, .640), .0026, .0020, 'head', k=.004, cut=True); M((.009, .911, .768), (.0035, .0045, .006), 'head', yaw=.6, k=.004, cut=True)
    EYE = (.0335, .953, .597); OUT = (.62, .16, .77); eye_set(B, EYE, .0112, OUT, gape=(1.0, .60), tilt=-.35)
    for a, b, r0, r1, t in (((0, .725, -.395), (0, .60, -.53), .044, .064, 'tail'), ((0, .60, -.53), (0, .46, -.60), .064, .056, 'tail2'), ((0, .46, -.60), (0, .345, -.635), .054, .024, 'tail3')): L(a, b, r0, r1, t, k=.03)
    B.lump = [(lambda P: .0045 * ss(.45, .6, P[..., 1]) * (1 - ss(.60, .66, P[..., 2])), 14., (1, .7, 1)), (lambda P: .006 * ss(.62, .72, P[..., 1]) * ss(.18, .3, P[..., 2]) * (1 - ss(.50, .56, P[..., 2])), 34., (1, .4, .7))]
    c = {k: lin(v) for k, v in dict(base='6f675d', pale='a59a89', saddle='35312d', tan='85694c', cream='c0b5a2', white='d2c9ba', dark='141211', leg='8f7c65').items()}
    def coat(P, N, A):
        x, y, z = P.T; ax = np.abs(x); n1 = noise(P, 11); n2 = noise(P * [1, 1, .3], 75, 2); hd = ss(.50, .56, z + (y - .93) * .5) * ss(.83, .87, y); nk = ss(.22, .34, z) * (1 - hd)
        C = np.tile(c['base'], (len(P), 1)); C = mix(C, c['pale'], ss(-.2, .7, n1) * .35)
        sad = ss(.0, .75, N[:, 1] + n2 * .25 + n1 * .2) * ss(.62, .74, y) * (1 - hd); C = mix(C, c['saddle'], sad * .82)
        C = mix(C, c['tan'], ss(.02, .06, ax) * nk * ss(.4, -.2, N[:, 1]) * .45); C = mix(C, c['cream'], ss(-.05, -.65, N[:, 1]) * ss(.40, .52, y) * (1 - hd) * .85)
        C = mix(C, c['leg'], ss(.50, .38, y) * .85); C = mix(C, c['cream'], ss(.42, .2, y) * ss(.080, .062, ax) * .55); C = mix(C, c['cream'], ss(.12, .04, y) * .15)
        C = mix(C, c['saddle'], ss(.45, .40, y) * ss(.14, .2, y) * ss(.55, .95, N[:, 2]) * ss(.1, .2, z) * .45)
        tl = ss(-.40, -.47, z) * ss(.33, .4, y); C = mix(C, c['base'], tl * .5); C = mix(C, c['saddle'], tl * ss(-.2, -.7, N[:, 2] - .3 * N[:, 1]) * .7); C = mix(C, c['dark'], ss(.44, .39, y) * ss(-.55, -.58, z) * .92)
        h = np.tile(c['base'], (len(P), 1)); h = mix(h, c['tan'], ss(.60, .66, z) * .55); h = mix(h, c['saddle'], ss(.4, .9, N[:, 1]) * ss(.50, .54, z) * (1 - ss(.60, .68, z)) * .45)
        low = ss(.915, .893, y - (z - .6) * -.12); h = mix(h, c['white'], low * ss(.52, .56, z)); h = mix(h, c['cream'], ss(.035, .055, ax) * ss(.945, .92, y) * ss(.61, .57, z) * .85)
        d = np.linalg.norm(np.abs(P) - np.array(EYE), axis=1); h = mix(h, c['cream'], ss(.030, .020, np.linalg.norm(np.abs(P) - np.array([.030, .977, .592]), axis=1)) * .5)
        h = mix(h, c['dark'], ss(.0185, .0145, d) * .95); h = mix(h, c['dark'], ss(.742, .752, z) * ss(.893, .899, y)); h = mix(h, c['dark'], ss(.0035, .001, np.abs(y - (.880 + (.752 - z) * .116))) * ss(.63, .66, z) * .8)
        C = C * (1 - hd[:, None]) + h * hd[:, None]; C = C * (1 + n1 * .08 + n2 * .14)[:, None]; return C * (.50 + .50 * A)[:, None]
    def gloss(P, N): return ss(.742, .752, P[:, 2]) * ss(.893, .899, P[:, 1]) * .8
    def hair(P, N):
        x, y, z = P.T; hd = ss(.50, .56, z + (y - .93) * .5) * ss(.83, .87, y); nk = ss(.18, .32, z) * ss(.52, .62, y) * (1 - hd); tl = ss(-.42, -.47, z) * ss(.3, .36, y) * ss(.05, .03, np.abs(x) - .02)
        d = np.zeros_like(P); d[:, 2] = -1; d[:, 1] = -.40 * (1 - np.abs(N[:, 1])); d = mix(d, np.array([0, -.75, -.65]), nk); d[:, 0] += nk * np.sign(x) * .25 * ss(.80, .9, y)
        d = mix(d, np.array([0, .30, -1.]), hd); d[:, 0] += hd * np.sign(x) * ss(.60, .54, z) * .5; leg = ss(.52, .40, y) * (1 - tl); d = mix(d, np.array([0, -1., -.1]), leg); d = mix(d, np.array([0, -.9, -.45]), tl)
        l = .060 + .014 * ss(.4, .9, N[:, 1]) + .024 * ss(-.2, -.7, N[:, 1]); l = l * (1 - leg) + (.018 + .026 * ss(.22, .44, y)) * leg; l = l + nk * .042; l = l * (1 - hd) + hd * (.008 + .050 * ss(.575, .53, z) * ss(.95, .92, y)); l = l * (1 - tl) + .085 * tl
        return d, l * ss(.045, .07, y) * (1 - ss(.70, .74, z))
    def parts(M_, ix, lv):
        for s in (1, -1):
            P, F, t, i, v = leaf((.043 * s, .985, .503), (.22 * s, 1., -.06), (.42 * s, .05, 1.), .092, .078, cup=.50, nu=(6, 3, 2)[lv], nv=(4, 2, 2)[lv], shape=lambda t: (1 - t ** 1.7) ** .8 * (.92 + .25 * t), thick=.010)
            C = mix(np.tile(c['tan'], (len(P), 1)), c['saddle'], ss(.4, 1., t) * .75 + .1); C = mix(C, c['cream'], i * (.75 - .5 * ss(.6, 1., t))); C = mix(C, c['dark'], i * ss(.55, .1, np.abs(v)) * ss(.7, .2, t) * .5)
            M_.part(P, F, C, ix['ear_L' if s > 0 else 'ear_R'], H=np.concatenate([np.tile([.2 * s, .9, -.2], (len(P), 1)), np.where((i < .5) & (t < .5), .016, .0)[:, None]], 1))
            if lv < 2: p, f, col, n = eyeball(np.array(EYE) * [s, 1, 1], .0112, np.array(OUT) * [s, 1, 1], 'b98a36', pupil=.36, seg=(12, 6)[lv]); M_.part(p, f, col, ix['head'], 1.0, N=n)
            if lv == 0:
                for bx, bz, bn, w in ((.080, -.335, 'toe_', .047), (.078, .248, 'fing_', .051)):
                    for k in (-1, -.34, .34, 1):
                        q = 1 - .22 * abs(k) ** 1.6; zt = bz + .046 * 1.12 * q; p, f = tube([((bx + k * w * .74) * s, .022, zt), ((bx + k * w * .78) * s, .017, zt + .011), ((bx + k * w * .8) * s, .008, zt + .018)], (.0045, .0035, .001), 4); M_.part(p, f, lin('2a2420'), ix[bn + ('L' if s > 0 else 'R')], .3)
        if lv == 0:  # teeth, for when the jaws open
            for s in (1, -1):
                for z, y, l, up in ((.728, .888, .017, 0), (.700, .890, .008, 0), (.675, .892, .008, 0), (.720, .880, -.014, 1), (.690, .882, -.007, 1)):
                    p, f = tube([(.0125 * s + .004 * s * (z < .71), y, z), (.0135 * s + .004 * s * (z < .71), y - l, z + .002)], (.0032, .0008), 4); M_.part(p, f, lin('e6dcc4'), ix['jaw' if up else 'head'], .5)
    ch, cm = charts(J, dict(mid=.67, trunk=.12, neck=.10, nose=(0, .89, .77), head=.05, tail=.05, leg=.025))
    return dict(name='wolf', body=B, bones=J, axes=(axis(-.20, .20, .006, [(-.05, .05, .0032)]), axis(-.02, 1.05, .006, [(.85, 1.0, .0032), (0, .05, .0036)]), axis(-.68, .80, .006, [(.54, .78, .0032)])),
                soft=.010, spread=26, coat=coat, gloss=gloss, hair=hair, parts=parts, charts=ch, chart=cm, tile=.26, fluff=.3,
                imp=lambda P: 1 + 2.4 * ss(.52, .60, P[:, 2] + (P[:, 1] - .93) * .5) * ss(.83, .87, P[:, 1]) + .6 * ss(.09, .05, P[:, 1]), tris=(4800, 1600, 420))

# ------------------------------------------------------------------------------------------------------------------
def bear():
    B = Body(); L = B.limb; M = B.mass
    J = sym([('hips', None, (0, .82, -.46)), ('spine', 'hips', (0, .87, -.06)), ('chest', 'spine', (0, .85, .34)), ('belly', 'spine', (0, .68, -.02)),
             ('neck', 'chest', (0, .85, .53)), ('neck2', 'neck', (0, .855, .67)), ('head', 'neck2', (0, .865, .80)), ('jaw', 'head', (0, .795, .885)),
             ('ear_L', 'head', (.098, .965, .800)), ('tail', 'hips', (0, .87, -.755)), ('tail2', 'tail', (0, .82, -.80))]
            + legbones((.155, .76, -.48), (.185, .46, -.345), (.170, .125, -.60), (.172, .050, -.43),
                       (.13, 1.00, .32), (.18, .74, .49), (.19, .50, .345), (.175, .130, .375), (.175, .050, .44)))
    M((0, .80, .28), (.250, .295, .32), 'chest', pitch=.05, k=.10); M((0, 1.00, .30), (.135, .135, .21), 'chest', k=.13); M((0, .765, -.09), (.272, .285, .41), 'spine', k=.13)
    M((0, .80, -.47), (.245, .265, .285), 'hips', k=.12); M((0, .92, -.40), (.16, .14, .24), 'hips', k=.12)
    M((.140, .67, -.47), (.115, .245, .205), 'thigh_L', pitch=-.25, k=.09); L((.155, .62, -.40), (.183, .475, -.350), .155, .118, 'thigh_L', k=.07)
    L((.185, .46, -.355), (.170, .165, -.580), .112, .068, 'shin_L', k=.06); L((.170, .085, -.590), (.172, .060, -.45), .060, .062, 'foot_L', k=.04)
    M((.165, .87, .30), (.095, .235, .165), 'blade_L', pitch=-.3, k=.08); L((.175, .72, .455), (.190, .525, .355), .130, .100, 'arm_L', k=.07); M((.185, .63, .285), (.07, .13, .09), 'arm_L', k=.06)
    L((.190, .50, .350), (.176, .155, .375), .100, .072, 'fore_L', k=.05); L((.176, .15, .375), (.175, .075, .41), .072, .062, 'hand_L', k=.04)
    paw(B, .172, -.405, .076, .082, .046, 'toe_L', 5); paw(B, .175, .455, .086, .076, .048, 'fing_L', 5)
    # a thick neck carried low, a broad round skull, the dished face
    L((0, .85, .44), (0, .855, .70), .215, .165, 'neck', k=.12); L((0, .855, .66), (0, .865, .80), .165, .135, 'neck2', k=.07)
    M((0, .885, .835), (.122, .100, .115), 'head', k=.05); M((.070, .845, .840), (.066, .075, .085), 'head', k=.05); M((0, .945, .850), (.070, .038, .075), 'head', pitch=.25, k=.04)
    L((0, .850, .930), (0, .812, 1.055), .071, .047, 'head', k=.035); M((0, .828, 1.093), (.0285, .021, .019), 'head', k=.012)
    L((0, .790, .900), (0, .757, 1.040), .056, .028, 'jaw', k=.018); M((0, .757, 1.055), (.024, .015, .018), 'jaw', k=.012)
    L((.018, .776, 1.085), (.050, .797, .950), .0042, .0032, 'head', k=.006, cut=True); M((.0145, .828, 1.108), (.0062, .0075, .010), 'head', yaw=.6, k=.006, cut=True)
    M((.052, .930, .925), (.030, .016, .034), 'head', pitch=.5, yaw=.4, k=.025)
    EYE = (.0565, .902, .946); OUT = (.60, .16, .78); eye_set(B, EYE, .0118, OUT, lid=1.5, gape=(.98, .72))
    L((0, .87, -.735), (0, .80, -.79), .062, .040, 'tail', k=.05)
    B.lump = [(lambda P: .014 * ss(.2, .5, P[..., 1]) * (1 - ss(.84, .92, P[..., 2])), 8., (1, .8, 1)), (lambda P: .007 * ss(.1, .3, P[..., 1]) * (1 - ss(.84, .92, P[..., 2])), 22., (1, .4, .8))]
    c = {k: lin(v) for k, v in dict(base='523a28', dark='2c2019', tip='7d5f42', face='66492f', muzzle='856a4c', nose='110d0c', pad='1c1512').items()}
    def coat(P, N, A):
        x, y, z = P.T; ax = np.abs(x); n1 = noise(P, 5); n2 = noise(P * [1, 1, .4], 40, 2); hd = ss(.76, .84, z)
        C = np.tile(c['base'], (len(P), 1)); C = mix(C, c['tip'], ss(.05, .8, N[:, 1] + n1 * .35 + n2 * .2) * ss(.72, .98, y) * ss(-.7, .2, z) * .55); C = mix(C, c['dark'], ss(.60, .30, y) * .85); C = mix(C, c['dark'], ss(-.1, -.7, N[:, 1]) * .5)
        C = mix(C, c['face'], hd * .8); C = mix(C, c['muzzle'], ss(.935, .985, z) * .85); C = mix(C, c['dark'], hd * ss(.03, .0, ax) * ss(.90, .93, y) * .25)
        d = np.linalg.norm(np.abs(P) - np.array(EYE), axis=1); C = mix(C, c['dark'], ss(.040, .018, d) * .75); C = mix(C, c['nose'], ss(1.074, 1.084, z) * ss(.803, .811, y)); C = mix(C, c['nose'], ss(.006, .002, np.abs(y - (.776 + (1.085 - z) * .155))) * ss(.94, .97, z) * .85)
        C = mix(C, c['pad'], ss(.020, .010, y)); C = C * (1 + n1 * .12 + n2 * .14)[:, None]; return C * (.48 + .52 * A)[:, None]
    def gloss(P, N): return ss(1.074, 1.084, P[:, 2]) * ss(.803, .811, P[:, 1]) * .8
    def hair(P, N):
        x, y, z = P.T; hd = ss(.80, .88, z); d = np.zeros_like(P); d[:, 2] = -1; d[:, 1] = -.75 * (1 - np.abs(N[:, 1])); d = mix(d, np.array([0, .25, -1.]), hd); d[:, 0] += hd * np.sign(x) * .35; leg = ss(.55, .38, y); d = mix(d, np.array([0, -1., -.25]), leg)
        l = .056 + .020 * ss(.4, 1., N[:, 1]) * ss(.0, .3, z) + .014 * ss(-.2, -.8, N[:, 1]); l = l * (1 - leg * .35); l = l * (1 - hd) + hd * (.010 + .034 * ss(.90, .82, z)); return d, l * ss(.05, .10, y) * (1 - ss(.99, 1.03, z))
    def parts(M_, ix, lv):
        for s in (1, -1):
            P, F, t, i, v = leaf((.094 * s, .955, .802), (.62 * s, 1., -.10), (.30 * s, .12, 1.), .112, .118, cup=.42, nu=(5, 3, 2)[lv], nv=(5, 3, 2)[lv], shape=lambda t: np.sqrt(np.maximum(0, 1 - (np.maximum(t, .25) * 1.33 - .33) ** 2.4)) * (.9 + .1 * t), thick=.018)
            C = mix(np.tile(c['base'], (len(P), 1)), c['dark'], i * .75 * (1 - np.abs(v) * .6)); C = mix(C, c['tip'], (1 - i) * .25)
            M_.part(P, F, C, ix['ear_L' if s > 0 else 'ear_R'], H=np.concatenate([np.tile([.5 * s, .9, -.1], (len(P), 1)), np.where((i < .5) & (t < .7), .024, .0)[:, None]], 1))
            if lv < 2: p, f, col, n = eyeball(np.array(EYE) * [s, 1, 1], .0118, np.array(OUT) * [s, 1, 1], '3a2010', pupil=.5, seg=(12, 6)[lv]); M_.part(p, f, col, ix['head'], 1.0, N=n)
            if lv < 2:
                for bx, bz, bn, w, l, ln in ((.172, -.405, 'toe_', .076, .082, .034), (.175, .455, 'fing_', .086, .076, .052)):
                    for k in np.linspace(-1, 1, 5):
                        q = 1 - .22 * abs(k) ** 1.6; zt = bz + l * 1.16 * q; X_ = (bx + k * w * .74) * s
                        p, f = tube([(X_, .040, zt - .004), (X_, .038, zt + ln * .45), (X_, .010, zt + ln)], (.0085, .0065, .0015), (6, 3)[lv]); M_.part(p, f, mix(np.tile(lin('3a2f27'), (len(p), 1)), lin('8d7d68'), ss(.04, .01, p[:, 1])), ix[bn + ('L' if s > 0 else 'R')], .4)
        if lv == 0:
            for s in (1, -1):
                for z, y, l, up in ((1.055, .792, .028, 0), (1.020, .795, .010, 0), (.990, .798, .011, 0), (1.045, .772, -.024, 1), (1.005, .778, -.009, 1)):
                    x = .023 * s + .006 * s * (z < 1.03); p, f = tube([(x, y, z), (x * 1.05, y - l * .6, z + .003), (x, y - l, z)], (.0062, .0045, .001), 5); M_.part(p, f, lin('ddd0b2'), ix['jaw' if up else 'head'], .5)
    ch, cm = charts(J, dict(mid=.8, trunk=.27, neck=.18, nose=(0, .80, 1.1), head=.10, tail=.05, leg=.08))
    return dict(name='bear', body=B, bones=J, axes=(axis(-.36, .36, .011, [(-.09, .09, .0052)]), axis(-.02, 1.20, .011, [(.74, .97, .0052), (0, .09, .007)]), axis(-.86, 1.14, .011, [(.90, 1.12, .0052)])),
                soft=.020, spread=26, coat=coat, gloss=gloss, hair=hair, parts=parts, charts=ch, chart=cm, tile=.42, fluff=.3, size=1.8,
                imp=lambda P: 1 + 2.4 * ss(.82, .92, P[:, 2]) + .5 * ss(.12, .06, P[:, 1]), tris=(4800, 1600, 420))

# ------------------------------------------------------------------------------------------------------------------
def boar():
    B = Body(); L = B.limb; M = B.mass
    J = sym([('hips', None, (0, .60, -.36)), ('spine', 'hips', (0, .64, -.06)), ('chest', 'spine', (0, .64, .22)), ('belly', 'spine', (0, .48, -.02)),
             ('neck', 'chest', (0, .64, .35)), ('neck2', 'neck', (0, .615, .45)), ('head', 'neck2', (0, .585, .55)), ('jaw', 'head', (0, .50, .615)),
             ('ear_L', 'head', (.066, .690, .560)), ('tail', 'hips', (0, .655, -.535)), ('tail2', 'tail', (0, .55, -.585)), ('tail3', 'tail2', (0, .47, -.60))]
            + legbones((.090, .56, -.36), (.112, .37, -.255), (.098, .215, -.42), (.093, .062, -.385),
                       (.075, .70, .22), (.108, .50, .325), (.112, .375, .205), (.098, .195, .232), (.094, .058, .235)))
    M((0, .565, .19), (.155, .245, .25), 'chest', pitch=.12, k=.07); M((0, .54, -.09), (.160, .205, .30), 'spine', pitch=.05, k=.10); M((0, .565, -.35), (.135, .170, .19), 'hips', k=.09)
    M((0, .755, .15), (.050, .075, .20), 'chest', k=.08); M((0, .69, -.15), (.055, .06, .22), 'spine', k=.08)
    M((.085, .50, -.35), (.074, .172, .142), 'thigh_L', pitch=-.3, k=.06); L((.095, .48, -.31), (.112, .385, -.262), .100, .070, 'thigh_L', k=.045)
    L((.112, .37, -.262), (.099, .245, -.405), .072, .050, 'shin_L', k=.03); M((.098, .215, -.423), (.034, .040, .040), 'foot_L', k=.02); L((.098, .205, -.42), (.094, .085, -.388), .0420, .0385, 'foot_L', k=.018)
    M((.098, .60, .225), (.068, .184, .124), 'blade_L', pitch=-.3, k=.055); L((.106, .50, .30), (.112, .385, .212), .092, .070, 'arm_L', k=.05)
    L((.112, .375, .208), (.099, .215, .230), .066, .046, 'fore_L', k=.03); M((.098, .195, .234), (.040, .040, .040), 'hand_L', k=.02); L((.098, .185, .232), (.095, .080, .233), .0425, .0395, 'hand_L', k=.018)
    for z, t in ((-.385, 'toe_L'), (.235, 'fing_L')):
        M((.094, .066, z), (.035, .030, .037), t, k=.018)
        for s in (-.0185, .0185): L((.094 + s, .032, z + .018), (.094 + s * 1.1, .012, z + .042), .0225, .0180, t, k=.005)
        for s in (-.027, .027): L((.094 + s, .058, z - .022), (.094 + s * 1.15, .026, z - .034), .0105, .008, t, k=.006)
    # neck and head in one long wedge, ending in the snout's disc
    L((0, .61, .30), (0, .590, .50), .185, .140, 'neck', k=.10); L((0, .60, .42), (0, .585, .56), .145, .115, 'neck2', k=.07)
    M((0, .585, .590), (.086, .092, .105), 'head', pitch=.3, k=.05); L((0, .570, .640), (0, .452, .885), .074, .0405, 'head', k=.04); L((0, .640, .60), (0, .505, .84), .030, .022, 'head', k=.045)
    M((0, .441, .908), (.0385, .0365, .017), 'head', pitch=.35, k=.012); M((.052, .525, .625), (.038, .055, .070), 'head', k=.04)
    L((0, .485, .630), (0, .404, .845), .052, .021, 'jaw', k=.02); M((.013, .444, .925), (.0065, .0085, .009), 'head', pitch=.35, k=.005, cut=True)
    L((.014, .418, .885), (.044, .452, .745), .0038, .0030, 'head', k=.005, cut=True); M((.043, .635, .668), (.022, .012, .030), 'head', pitch=.5, k=.02); M((.036, .447, .800), (.012, .012, .022), 'head', k=.012)
    EYE = (.0555, .612, .688); OUT = (.84, .16, .50); eye_set(B, EYE, .0092, OUT, lid=1.5, gape=(.98, .66), tilt=.25)
    L((0, .655, -.515), (0, .55, -.585), .018, .011, 'tail', k=.03); L((0, .55, -.585), (0, .465, -.600), .011, .008, 'tail2', k=.01); M((0, .425, -.603), (.013, .045, .013), 'tail3', k=.012)
    B.lump = [(lambda P: .006 * ss(.25, .4, P[..., 1]) * (1 - ss(.62, .7, P[..., 2])), 11., (1, .8, 1)), (lambda P: .004 * ss(.3, .42, P[..., 1]) * (1 - ss(.62, .7, P[..., 2])), 34., (1, .5, .8))]
    c = {k: lin(v) for k, v in dict(base='3f362e', tip='7c6b57', dark='1d1815', face='50453b', grey='7d7263', snout='6a4f48', hoof='15110f', belly='4a4037').items()}
    def coat(P, N, A):
        x, y, z = P.T; ax = np.abs(x); n1 = noise(P, 9); n2 = noise(P * [1, 1, .3], 70, 2); hd = ss(.56, .64, z)
        C = np.tile(c['base'], (len(P), 1)); C = mix(C, c['tip'], ss(-.1, .9, n1 * .35 + n2 * .7) * ss(.36, .5, y) * .55); C = mix(C, c['dark'], ss(.65, .76, y) * ss(.06, .02, ax) * ss(-.4, -.1, z) * ss(.56, .4, z) * .85); C = mix(C, c['dark'], ss(.38, .24, y) * .9)
        C = mix(C, c['belly'], ss(-.2, -.7, N[:, 1]) * ss(.28, .4, y) * .4); C = mix(C, c['face'], hd * .7); C = mix(C, c['grey'], ss(.70, .80, z) * ss(-.1, .5, n1 + ax * 8) * .55); C = mix(C, c['grey'], hd * ss(.045, .065, ax) * ss(.56, .50, y) * .5)
        d = np.linalg.norm(np.abs(P) - np.array(EYE), axis=1); C = mix(C, c['dark'], ss(.026, .013, d) * .85); sn = ss(.899, .906, z + (y - .441) * .36) * ss(-.2, .3, N[:, 2]); C = mix(C, c['snout'], sn); dn = np.linalg.norm(np.abs(P) - np.array([.013, .444, .922]), axis=1); C = mix(C, c['dark'], ss(.012, .007, dn) * .9)
        C = mix(C, c['dark'], ss(.005, .002, np.abs(y - (.418 + (.885 - z) * .243))) * ss(.73, .76, z) * .7); C = mix(C, c['hoof'], ss(.048, .040, y)); C = C * (1 + n1 * .1 + n2 * .16)[:, None]; return C * (.48 + .52 * A)[:, None]
    def gloss(P, N): return np.maximum(ss(.899, .906, P[:, 2] + (P[:, 1] - .441) * .36) * .5, ss(.048, .040, P[:, 1]) * .4)
    def hair(P, N):
        x, y, z = P.T; hd = ss(.56, .66, z); d = np.zeros_like(P); d[:, 2] = -1; d[:, 1] = -.45 * (1 - np.abs(N[:, 1])); mn = ss(.62, .72, y) * ss(.07, .03, np.abs(x)) * ss(-.45, -.15, z) * (1 - hd); d = mix(d, np.array([0, .55, -1.]), mn * .8); d = mix(d, np.array([0, .45, -1.]), hd); leg = ss(.36, .26, y); d = mix(d, np.array([0, -1., -.12]), leg)
        l = np.full(len(P), .034); l = l * (1 - leg) + .010 * leg; l = l + mn * .055; l = l * (1 - hd) + hd * (.012 + .022 * ss(.72, .62, z)); tl = ss(-.56, -.58, z) * ss(.50, .46, y); d = mix(d, np.array([0, -1., -.05]), tl); l = np.maximum(l, tl * .055); return d, l * ss(.07, .10, y) * (1 - ss(.86, .89, z))
    def parts(M_, ix, lv):
        for s in (1, -1):
            P, F, t, i, v = leaf((.064 * s, .682, .566), (.42 * s, 1., -.22), (.55 * s, .10, 1.), .118, .080, cup=.55, nu=(5, 3, 2)[lv], nv=(4, 2, 2)[lv], shape=lambda t: (1 - t) ** .55 * (.85 + .5 * t), thick=.008)
            C = mix(np.tile(c['base'], (len(P), 1)), c['dark'], .3 + i * .4); M_.part(P, F, C, ix['ear_L' if s > 0 else 'ear_R'], H=np.concatenate([np.tile([.4 * s, .9, -.3], (len(P), 1)), np.where((i < .5) & (t < .6), .026, .0)[:, None]], 1))
            if lv < 2: p, f, col, n = eyeball(np.array(EYE) * [s, 1, 1], .0092, np.array(OUT) * [s, 1, 1], '2a1810', pupil=.55, seg=(12, 6)[lv]); M_.part(p, f, col, ix['head'], 1.0, N=n)
            sd = (7, 5, 3)[lv]; iv = lin('d9cdb0')
            p, f = tube([(.033 * s, .428, .800), (.050 * s, .450, .812), (.0585 * s, .482, .806), (.057 * s, .512, .786)], (.0090, .0082, .0062, .0014), sd); M_.part(p, f, mix(np.tile(iv, (len(p), 1)), lin('7d6a4c'), ss(.46, .43, p[:, 1]) * .6), ix['jaw'], .55)
            if lv < 2: p, f = tube([(.036 * s, .447, .775), (.050 * s, .444, .784), (.058 * s, .458, .786), (.059 * s, .472, .779)], (.0085, .0080, .0060, .0015), sd); M_.part(p, f, iv, ix['head'], .55)
    ch, cm = charts(J, dict(mid=.56, trunk=.17, neck=.14, nose=(0, .43, .93), head=.07, tail=.02, leg=.03))
    return dict(name='boar', body=B, bones=J, axes=(axis(-.24, .24, .007, [(-.06, .06, .0038)]), axis(-.02, .88, .007, [(.40, .66, .0038), (0, .06, .0042)]), axis(-.66, .97, .007, [(.66, .94, .0038)])),
                soft=.012, spread=26, coat=coat, gloss=gloss, hair=hair, parts=parts, charts=ch, chart=cm, tile=.30, fluff=.3, size=1.2,
                imp=lambda P: 1 + 2.0 * ss(.58, .68, P[:, 2]) + .6 * ss(.09, .05, P[:, 1]), tris=(4600, 1500, 420))

# ------------------------------------------------------------------------------------------------------------------
def rabbit():  # (a brown hare: long black-tipped ears, long hind legs folded under it)
    B = Body(); L = B.limb; M = B.mass
    J = sym([('hips', None, (0, .165, -.10)), ('spine', 'hips', (0, .182, -.02)), ('chest', 'spine', (0, .168, .07)), ('belly', 'spine', (0, .12, -.01)),
             ('neck', 'chest', (0, .180, .108)), ('neck2', 'neck', (0, .205, .130)), ('head', 'neck2', (0, .232, .150)), ('jaw', 'head', (0, .220, .172)),
             ('ear_L', 'head', (.0145, .262, .150)), ('tail', 'hips', (0, .168, -.180)), ('tail2', 'tail', (0, .178, -.205))]
            + legbones((.050, .150, -.105), (.078, .088, -.032), (.066, .030, -.135), (.062, .012, -.040),
                       (.033, .190, .065), (.044, .135, .112), (.046, .100, .072), (.038, .030, .092), (.036, .011, .104)))
    M((0, .150, .055), (.076, .078, .088), 'chest', k=.02); M((0, .150, -.03), (.093, .090, .108), 'spine', k=.03); M((0, .147, -.110), (.096, .090, .096), 'hips', k=.03); L((0, .190, .05), (0, .195, -.09), .030, .034, 'spine', k=.03)
    M((.064, .112, -.092), (.038, .066, .070), 'thigh_L', pitch=.35, k=.016); L((.060, .122, -.09), (.078, .090, -.036), .042, .025, 'thigh_L', k=.014)
    L((.078, .086, -.036), (.066, .036, -.128), .024, .0145, 'shin_L', k=.012); L((.066, .022, -.135), (.062, .0155, -.045), .0160, .0145, 'foot_L', k=.008); L((.062, .0145, -.050), (.060, .0115, -.008), .0145, .0115, 'toe_L', k=.006)
    M((.044, .148, .072), (.021, .050, .037), 'blade_L', pitch=-.4, k=.014); L((.044, .130, .100), (.046, .102, .074), .028, .020, 'arm_L', k=.012); L((.046, .098, .074), (.038, .034, .091), .0185, .0125, 'fore_L', k=.01)
    L((.038, .030, .092), (.036, .013, .103), .0125, .0120, 'hand_L', k=.006); L((.036, .0115, .104), (.036, .0095, .118), .0125, .0100, 'fing_L', k=.005)
    L((0, .168, .092), (0, .213, .136), .060, .046, 'neck', k=.022); M((0, .234, .162), (.0345, .0325, .0370), 'head', pitch=.25, k=.014); M((0, .224, .190), (.0245, .0200, .0215), 'head', pitch=.2, k=.012); M((0, .240, .180), (.0165, .0135, .026), 'head', pitch=.45, k=.01)
    M((.0195, .2150, .174), (.0185, .0185, .0215), 'head', k=.01); L((0, .212, .172), (0, .209, .199), .0140, .0075, 'jaw', k=.004); M((.0055, .2155, .2075), (.0072, .0062, .0070), 'head', k=.004)
    M((.0036, .2225, .2120), (.0016, .0022, .0030), 'head', yaw=.5, k=.0015, cut=True)
    EYE = (.0298, .2450, .1755); OUT = (.93, .12, .34); eye_set(B, EYE, .0084, OUT, lid=1.28, gape=(1.0, .78))
    M((0, .172, -.186), (.021, .025, .022), 'tail', k=.01); M((0, .186, -.198), (.018, .024, .017), 'tail2', k=.008)
    B.lump = [(lambda P: .0016 * (1 - ss(.15, .165, P[..., 2])) * ss(.05, .08, P[..., 1]), 40., (1, .8, 1))]
    c = {k: lin(v) for k, v in dict(base='7d6248', dark='41342a', rust='8f6844', belly='ccc0ad', white='d9d2c5', grey='8b7d6c', black='14110f', paw='94755a').items()}
    def coat(P, N, A):
        x, y, z = P.T; ax = np.abs(x); n1 = noise(P, 36); n2 = noise(P * [1, 1, .3], 260, 2); hd = ss(.145, .162, z + (y - .23) * .4) * ss(.19, .205, y)
        C = np.tile(c['base'], (len(P), 1)); C = mix(C, c['dark'], ss(.1, .9, N[:, 1] + n2 * .5 + n1 * .3) * ss(.13, .18, y) * .65); C = mix(C, c['rust'], ss(.05, .11, z) * ss(.5, -.2, N[:, 1]) * (1 - hd) * .6); C = mix(C, c['rust'], ss(.12, .08, y) * .4)
        C = mix(C, c['belly'], ss(-.25, -.75, N[:, 1]) * ss(.05, .085, y) * (1 - ss(.08, .11, z))); C = mix(C, c['paw'], ss(.05, .03, y) * .6); C = mix(C, c['grey'], ss(-.15, -.17, z) * ss(.12, .15, y) * .4)
        C = mix(C, c['white'], ss(-.176, -.186, z) * ss(-.2, -.6, N[:, 2]) * ss(.13, .15, y)); C = mix(C, c['black'], ss(-.178, -.184, z) * ss(.2, .5, N[:, 2] * .6 + N[:, 1]) * .9)
        h = np.tile(c['base'], (len(P), 1)); h = mix(h, c['dark'], ss(.3, .9, N[:, 1]) * .4); h = mix(h, c['belly'], ss(.216, .207, y)); h = mix(h, c['belly'], ss(.198, .206, z) * ss(.221, .217, y) * .7); d = np.linalg.norm(np.abs(P) - np.array(EYE), axis=1); h = mix(h, c['belly'], ss(.0130, .0100, d) * .45); h = mix(h, c['black'], ss(.0098, .0082, d) * .9); h = mix(h, c['dark'], ss(.0035, .001, np.linalg.norm(P - np.array([0, .2225, .2125]), axis=1) - .003) * .7)
        C = C * (1 - hd[:, None]) + h * hd[:, None]; C = C * (1 + n1 * .1 + n2 * .16)[:, None]; return C * (.52 + .48 * A)[:, None]
    def hair(P, N):
        x, y, z = P.T; hd = ss(.145, .162, z + (y - .23) * .4) * ss(.19, .205, y); d = np.zeros_like(P); d[:, 2] = -1; d[:, 1] = -.5 * (1 - np.abs(N[:, 1])); d = mix(d, np.array([0, .3, -1.]), hd); leg = ss(.06, .035, y); d = mix(d, np.array([0, -.4, .3]), leg)
        l = np.full(len(P), .021); l = l * (1 - leg) + .005 * leg; l = l * (1 - hd) + .0060 * hd; tl = ss(-.176, -.186, z); d = mix(d, np.array([0, .8, -.5]), tl); l = l + tl * .008; return d, l * ss(.010, .016, y) * (1 - ss(.196, .204, z))
    def parts(M_, ix, lv):
        for s in (1, -1):
            P, F, t, i, v = leaf((.0155 * s, .259, .150), (.24 * s, 1., -.34), (.75 * s, .10, .80), .088, .038, cup=.72, nu=(8, 5, 2)[lv], nv=(4, 2, 2)[lv], shape=lambda t: np.sin(np.pi * np.clip(t * .86 + .14, 0, 1)) ** .55 * (.72 + .28 * np.sin(np.pi * t)), thick=.0025, bend=.10)
            C = mix(np.tile(c['base'], (len(P), 1)), c['dark'], (1 - i) * .25); C = mix(C, lin('a3806a'), i * (1 - np.abs(v)) * .6); C = mix(C, c['belly'], i * np.abs(v) ** 3 * .6); C = mix(C, c['black'], ss(.78, .86, t) * (.55 + .45 * (1 - i)))
            M_.part(P, F, C, ix['ear_L' if s > 0 else 'ear_R'])
            if lv < 2: p, f, col, n = eyeball(np.array(EYE) * [s, 1, 1], .0084, np.array(OUT) * [s, 1, 1], '8a5a22', pupil=.62, seg=(12, 6)[lv]); M_.part(p, f, col, ix['head'], 1.0, N=n)
            if lv == 0:
                for k in range(5):
                    a = (k - 2) * .16; p, f = tube([(.009 * s, .2165 + k * .0012, .206), (.032 * s, .213 + a * .05, .203 - k * .003), (.050 * s, .207 + a * .09, .196 - k * .006)], (.00035, .00028, .0001), 3); M_.part(p, f, lin('b9ab98'), ix['head'], .2)
    ch, cm = charts(J, dict(mid=.15, trunk=.07, neck=.04, nose=(0, .22, .215), head=.022, tail=.015, leg=.012))
    return dict(name='rabbit', body=B, bones=J, axes=(axis(-.145, .145, .0026, [(-.036, .036, .0015)]), axis(-.01, .275, .0026, [(.200, .262, .0015), (0, .02, .0018)]), axis(-.225, .222, .0026, [(.150, .218, .0015)])),
                soft=.0045, spread=24, coat=coat, hair=hair, parts=parts, charts=ch, chart=cm, tile=.10, fluff=.25, size=.28,
                imp=lambda P: 1 + 2.0 * ss(.150, .168, P[:, 2] + (P[:, 1] - .23) * .4) * ss(.19, .205, P[:, 1]), tris=(3000, 1000, 300))

KINDS = dict(deer=deer, wolf=wolf, bear=bear, boar=boar, rabbit=rabbit)
