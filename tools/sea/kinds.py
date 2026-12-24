# The sea's animals, each one's anatomy and skin (see sculpt.py: one unit nose to tail, nose at -X, back up +Y, the half z > 0).
import numpy as np
from sculpt import Sea, axis, noise, fbm, cells, ss, mix, rgb, ball, curve

X = lambda a, b, s, fine=None: axis(a, b, s, fine)
def mottle(P, f=30, a=.12, seed=0): return (1 + a * fbm(P, f, 4, seed))[:, None]
def tube(path, rad, sides=6, half=False):
    """a thin bent rod laid on (a whip of a tail, a feeler). half: on the middle line, the z > 0 side of it only. P, N, F, along"""
    from scipy.interpolate import CubicSpline
    p = np.array(path, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; d /= d[-1]; m = max(6, 5 * (len(p) - 1)); t = np.linspace(0, 1, m + 1); q = CubicSpline(d, p)(t); r = np.interp(t, np.linspace(0, 1, len(rad)), rad)
    T = np.gradient(q, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); P = []; N = []; F = []; A = []; k = sides // 2 + 1 if half else sides; u = np.array([0, 1., 0]) if half else np.cross(T[0], [.3, .2, 1.])
    for i in range(m + 1):
        u = u - T[i] * (u @ T[i]); u /= np.linalg.norm(u); v = np.cross(T[i], u); v = v if not half or v[2] > 0 else -v
        for j in range(k): a = np.pi * j / (k - 1) if half else 2 * np.pi * j / sides; n = np.cos(a) * u + np.sin(a) * v; P.append(q[i] + r[i] * n); N.append(n); A.append(t[i])
    fl = (np.cross(T[0], u) @ v) * (1 if not half else 1)
    for i in range(m):
        for j in range(k - 1 if half else k):
            a, b = i * k + j, i * k + (j + 1) % k; F += [[a, b, a + k], [b, b + k, a + k]]
    P, N, F = np.array(P), np.array(N), np.array(F); e = np.cross(P[F[0, 1]] - P[F[0, 0]], P[F[0, 2]] - P[F[0, 0]]); F = F if e @ N[F[0, 0]] > 0 else F[:, ::-1]
    if half: P[np.abs(P[:, 2]) < 1e-6, 2] = 0
    return P, N, F, np.array(A)
def eye(c, r, out, iris='1a1a1c', pupil=.32, ring=None, white='0c0c0e', slot=None, glint=True):
    P, N, F, t = ball(c, r, out); o = np.array(out, float); o /= np.linalg.norm(o); u = np.cross([0, 1, 0], o); u /= np.linalg.norm(u); v = np.cross(o, u)
    def paint(p, n):
        a = np.arccos(np.clip(n @ o, -1, 1)); x, y = n @ u, n @ v; C = np.tile(rgb(iris), (len(p), 1)) * (.8 + .4 * noise(p, 1 / r * 3))[:, None]
        if ring: C = mix(C, rgb(ring), ss(.1, 0, np.abs(a - pupil * 1.9) - .06))
        e = np.hypot(x, y * (slot or 1.)) if slot else a; C = mix(C, rgb('040406'), ss(pupil + .06, pupil - .04, e)); C = mix(C, rgb(white), ss(.95, 1.1, a))
        if glint: C = mix(C, rgb('dfe8ee'), ss(.13, .08, np.hypot(x + .2, y - .32)))
        return C
    return dict(P=P, N=N, F=F, paint=paint)
def teeth(line, h, w, n, down=True, jaw=0., out=(0, 0, 0)):
    """a row of teeth along a line (points), each a flat blade"""
    from scipy.interpolate import CubicSpline
    p = np.array(line, float); d = np.linspace(0, 1, len(p)); f = CubicSpline(d, p); P = []; F = []; N = []
    for i in range(n):
        t = (i + .5) / n; c = f(t); g = f(min(1, t + .02)) - f(max(0, t - .02)); g /= np.linalg.norm(g); s = -1 if down else 1; hh = h * (1 - .45 * t); ww = w * (1 - .3 * t); nr = np.cross(g, [0, 1., 0]); nr /= np.linalg.norm(nr); nr = nr if nr @ (c - [-.3, c[1], 0]) > 0 else -nr
        o = len(P); a = c - g * ww; b = c + g * ww; e = c + np.array([0, s * hh, 0]) + np.array(out) * hh; P += [a + nr * .001, b + nr * .001, e, a - nr * .001, b - nr * .001, e]; N += [nr] * 3 + [-nr] * 3
        for q, w_ in (((o, o + 1, o + 2), nr), ((o + 3, o + 4, o + 5), -nr)): k = np.cross(P[q[1]] - P[q[0]], P[q[2]] - P[q[0]]) @ w_; F.append(q if k > 0 else q[::-1])
    return dict(P=np.array(P), N=np.array(N), F=np.array(F), paint=np.array([.93, .92, .87]), rig=(0, 0, 0, jaw))

# ---------------------------------------------------------------------------------------------- the sharks
GW = [[-.5, .002, -.012, .006], [-.488, .017, -.024, .02], [-.46, .034, -.036, .038], [-.41, .056, -.05, .056], [-.33, .083, -.078, .076], [-.21, .106, -.104, .092], [-.07, .109, -.108, .093], [.08, .086, -.086, .073], [.22, .051, -.054, .047], [.33, .025, -.03, .028], [.395, .015, -.019, .0225], [.43, .012, -.014, .012]]
def shark_fins(B, dorsal, second, anal, tail, pect, pelvic):
    B.foil(dorsal[1], [dorsal[0][0], dorsal[0][1], 0], [1, 0, 0], [0, 1, 0], dorsal[2], k=.022, nose=.022, tag='dorsal', rig=dict(kind=.2, a=0, b=.35))
    B.foil(second[1], [second[0][0], second[0][1], 0], [1, 0, 0], [0, 1, 0], .0035, k=.008, nose=.01, tag='dorsal2')
    B.foil(anal[1], [anal[0][0], anal[0][1], 0], [1, 0, 0], [0, -1, 0], .0035, k=.008, nose=.01, tag='anal')
    B.foil(tail[1], [tail[0][0], tail[0][1], 0], [1, 0, 0], [0, 1, 0], tail[2], k=.016, nose=.018, tag='tail')
    B.foil(pect[1], pect[0], pect[3], pect[4], pect[2], k=.03, nose=.024, tag='pect', rig=dict(kind=.4, a=0, b=1))
    B.foil(pelvic[1], pelvic[0], [1, -.1, .15], [.35, -.5, .8], .005, k=.012, nose=.012, tag='pelvic', rig=dict(kind=.4, a=0, b=.4))
def jaw_rig(hx, hy, x1, slope=0.):
    """the lower jaw goes with the jaw: in front of the hinge and under the mouth's line"""
    def f(p, n, R, who):
        line = hy + (p[:, 0] - hx) * slope; R[:, 3] = np.maximum(R[:, 3], ss(.005, -.004, p[:, 1] - line) * ss(hx + .006, hx - .02, p[:, 0]) * ss(.07, .05, np.abs(p[:, 2]))); return R
    return f

def great_white():
    B = Sea(); B.loft(GW, n=2.05, nb=2.15, tag='body')
    B.limb([.36, -.002, .0], [.425, -.001, .0], .012, .009, k=.02, tag='body'); B.mass([.385, -.001, .012], [.055, .0045, .0155], k=.012, tag='body') # (the keel before its tail)
    shark_fins(B, ([-.135, .09], [[0, 0], [.05, .062], [.098, .113], [.125, .124], [.131, .116], [.124, .08], [.127, .04], [.15, .012], [.152, 0], [.152, 0], [0, -.03]], .0115),
               ([.235, .041], [[0, 0], [.018, .016], [.03, .02], [.031, .012], [.043, .004], [.04, -.008], [0, -.01]]), ([.25, .038], [[0, 0], [.016, .016], [.03, .02], [.031, .012], [.044, .004], [.04, -.008], [0, -.01]]),
               ([.405, -.002], [[-.012, .0], [.02, .045], [.06, .115], [.094, .172], [.103, .176], [.103, .164], [.088, .105], [.066, .05], [.052, .012], [.052, -.012], [.06, -.045], [.075, -.092], [.078, -.12], [.07, -.122], [.035, -.075], [.005, -.028]], .009),
               ([-.235, -.066, .062], [[0, 0], [.035, .07], [.1, .16], [.155, .205], [.166, .206], [.165, .192], [.14, .125], [.118, .06], [.12, .02], [.112, -.01], [.05, -.03]], .0125, [1, -.02, .06], [.05, -.42, .9]),
               ([.075, -.062, .03], [[0, 0], [.03, .04], [.058, .05], [.06, .04], [.052, .018], [.056, 0], [.03, -.01]]))
    B.mass([-.408, -.0465, 0], [.055, .0115, .04], k=.004, cut=True, tag='mouth'); B.mass([-.375, -.043, 0], [.03, .008, .034], k=.004, cut=True, tag='mouth'); B.mass([-.402, -.0602, 0], [.05, .0065, .037], k=.008, jaw=1., tag='body')
    B.limb([-.452, -.049, 0], [-.44, -.052, .022], .006, .006, k=.012, jaw=1., tag='body'); B.limb([-.44, -.052, .022], [-.39, -.05, .041], .006, .005, k=.012, jaw=1., tag='body')
    for i in range(5): x = -.302 + i * .0165; B.mass([x, .0, .0815 + i * .0025], [.0028, .037 - .002 * i, .007], roll=0, pitch=-.12, k=.003, cut=True, tag='gill')
    who = lambda q: q.get('tag') in ('pect', 'dorsal', 'tail', 'body', 'dorsal2', 'anal', 'pelvic')
    def paint(P, N, ao, B):
        w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; x, y, z = P.T; T = curve(GW, 1)(x); Bt = curve(GW, 2)(x); t = (y - Bt) / np.maximum(T - Bt, 1e-3)
        W = rgb('dfe1dd'); G = mix(np.tile(rgb('6c757c'), (len(P), 1)), rgb('454d56'), ss(.5, .95, t)); G = G * mottle(P, 26, .16) * mottle(P * [1, 2.5, 2.5], 120, .1, 5)
        e = .43 + .055 * np.sin(x * 12 + 1) + .11 * fbm(P * [1, 0, 0] + [0, 0, .3], 16, 4, 2) + .035 * fbm(P, 90, 3, 9) - .1 * ss(-.4, -.48, x); C = mix(np.tile(W, (len(P), 1)) * mottle(P, 40, .06, 3), G, ss(e - .012, e + .012, t))
        fin = np.isin(tag, ['dorsal', 'dorsal2', 'tail', 'anal']); C = np.where(fin[:, None] & (al > .08)[:, None], G * (1 - .22 * ss(.45, 1, al))[:, None], C)
        pc = tag == 'pect'; sd = B.over(P, ['pect']); sd = sd * np.sign(-B.p[[q.get('tag') for q in B.p].index('pect')]['N'][1]) * -1; up = sd > -.0012; C = np.where(pc[:, None], np.where(up[:, None], G * .96, np.tile(W, (len(P), 1)) * mottle(P, 40, .06, 3)), C); ao = np.where((al > .12) & (tag != 'body'), 1., ao); C = np.where((pc & ~up)[:, None], mix(C, rgb('2b2f33'), ss(.82, .95, al + .05 * noise(P, 60))), C)
        # old scratches and nicks about the head and the flanks
        for k in range(16):
            r = np.random.RandomState(k + 4); c = np.array([r.uniform(-.42, .15), r.uniform(-.0, .08)]); a = r.uniform(-.5, .5); d = np.stack([x, y], -1) - c; u = d @ [np.cos(a), np.sin(a)]; v = d @ [-np.sin(a), np.cos(a)]; C = mix(C, rgb('9aa3a8'), .38 * ss(.0011, .0003, np.abs(v + .1 * u * u)) * ss(.022, .012, np.abs(u)) * (z > .02))
        g = np.zeros(len(P))
        for i in range(5): gx = -.302 + i * .0165; g = np.maximum(g, ss(.0034, .0008, np.abs(x - gx + (y) * .12)) * ss(.04 - .002 * i, .03, np.abs(y)) * (z > .05))
        C = C * (1 - .6 * g)[:, None]
        inside = B.oncut(P, 'mouth'); C = np.where(inside[:, None], mix(np.tile(rgb('7a2a2c'), (len(P), 1)), rgb('2a0c0e'), ss(-.44, -.36, x)), C)
        C = mix(C, rgb('16181a'), ss(.0046, .0026, np.linalg.norm(P - [-.474, -.006, .0265], axis=1))) # (a nostril)
        pore = cells(P, 170, 3)[0]; C = C * (1 - .35 * ss(.22, .1, pore) * ss(-.42, -.46, x) * ss(.012, -.01, y))[:, None]
        return C * (.55 + .45 * ao)[:, None]
    up = [[-.4555, -.0385, .001], [-.448, -.0385, .017], [-.43, -.038, .031], [-.40, -.0375, .0405], [-.372, -.0385, .0435]]; lo = [[-.4475, -.0445, .001], [-.44, -.0455, .017], [-.42, -.0455, .031], [-.39, -.0445, .0395]]
    return dict(name='greatWhite', body=B, axes=[X(-.52, .53, .0042, [(-.5, -.36, .0026)]), X(-.17, .24, .0042, [(-.07, .03, .0028)]), X(0, .33, .0042, [(0, .06, .003)])], tris=[3400, 900, 230], px=768, paint=paint,
                parts=lambda: [eye([-.4325, .013, .0445], .0085, [-.25, .08, 1], iris='101013', pupil=.9), teeth(up, .0115, .0042, 13), teeth(lo, .0085, .003, 13, down=False, jaw=1.)], imp=lambda p: 1 + 1.6 * ss(-.34, -.42, p[:, 0]), rig=jaw_rig(-.362, -.0445, -.36), info=dict(hinge=[-.362, -.043], jaw=.17))

HH = [[-.462, .004, -.004, .01], [-.45, .014, -.014, .03], [-.42, .028, -.03, .046], [-.37, .044, -.045, .05], [-.28, .063, -.06, .056], [-.17, .078, -.071, .062], [-.05, .073, -.068, .058], [.08, .053, -.05, .044], [.19, .033, -.033, .028], [.28, .019, -.021, .017], [.34, .013, -.015, .011], [.365, .01, -.012, .007]]
def hammerhead():
    B = Sea(); B.loft(HH, n=2.0, nb=2.1, tag='body')
    # the hammer: a wing across its front, its edge scalloped, the eyes at the ends
    B.foil([[-.028, -.02], [-.03, .0], [-.0335, .022], [-.0275, .034], [-.031, .05], [-.0265, .082], [-.0235, .094], [-.0165, .122], [-.004, .1365], [.012, .1385], [.0225, .132], [.026, .115], [.031, .085], [.043, .052], [.075, .036], [.09, -.02]], [-.466, .001, 0], [1, 0, 0], [0, 0, 1], .0168, k=.03, nose=.016, tag='head')
    B.limb([-.4535, .002, .115], [-.451, .002, .134], .0092, .0098, k=.02, tag='head')
    shark_fins(B, ([-.225, .064], [[0, 0], [.045, .07], [.092, .135], [.116, .152], [.121, .142], [.112, .095], [.112, .045], [.132, .014], [.13, -.004], [.12, -.02], [.0, -.03]], .0095),
               ([.17, .03], [[0, 0], [.02, .02], [.036, .024], [.038, .014], [.064, .004], [.055, -.006], [0, -.012]]), ([.165, .031], [[0, 0], [.022, .024], [.044, .032], [.045, .018], [.066, .006], [.055, -.006], [0, -.012]]),
               ([.34, .0], [[-.02, .004], [.02, .036], [.07, .078], [.125, .116], [.152, .13], [.16, .125], [.153, .112], [.138, .104], [.137, .094], [.1, .062], [.06, .022], [.045, -.003], [.052, -.03], [.055, -.06], [.048, -.066], [.022, -.043], [-.005, -.016]], .0068),
               ([-.29, -.042, .04], [[0, 0], [.03, .05], [.07, .095], [.098, .115], [.105, .112], [.1, .09], [.092, .045], [.098, .015], [.088, -.008], [.03, -.02]], .0085, [1, -.02, .06], [.05, -.42, .9]),
               ([.045, -.044, .02], [[0, 0], [.022, .03], [.044, .04], [.046, .03], [.042, .014], [.05, 0], [.03, -.008]]))
    B.mass([-.392, -.0325, 0], [.034, .0085, .028], k=.004, cut=True, tag='mouth'); B.limb([-.42, -.0355, 0], [-.408, -.0375, .018], .0048, .0048, k=.01, jaw=1., tag='body'); B.mass([-.39, -.0435, 0], [.034, .0055, .026], k=.007, jaw=1., tag='body'); B.limb([-.408, -.0375, .018], [-.375, -.037, .03], .0048, .004, k=.01, jaw=1., tag='body')
    for i in range(5): x = -.332 + i * .0145; B.mass([x, .0, .054 + i * .0012], [.0025, .025 - .0015 * i, .0055], pitch=-.1, k=.003, cut=True, tag='gill')
    def paint(P, N, ao, B):
        w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; x, y, z = P.T; T = curve(HH, 1)(x); Bt = curve(HH, 2)(x); t = (y - Bt) / np.maximum(T - Bt, 1e-3); n = len(P)
        W = rgb('e4e2d8'); G = mix(np.tile(rgb('8c8672'), (n, 1)), rgb('585747'), ss(.45, .95, t)); G = mix(G, rgb('6d7472'), .35 + .35 * fbm(P, 9, 3, 4)); G = G * mottle(P, 30, .14) * mottle(P * [1, 2.5, 2.5], 130, .08, 5)
        fl = np.isin(tag, ['pect', 'pelvic', 'head']) & ((al > .12) | (tag == 'head')); sd = B.over(P, ['pect', 'pelvic', 'head']); pn = {q['tag']: np.sign(q['N'][1]) for q in B.p if q['t'] == 'fo'}; sd = sd * np.array([pn.get(k, 1.) for k in tag]); s = np.where(fl, ss(-.006, .003, sd + .002 * fbm(P, 40, 3, 6)), ss(-.35, .55, N[:, 1])); ao = np.where((al > .12) & (tag != 'body') & (tag != 'head'), 1., ao); s = np.where(tag == 'body', ss(.32, .56, t + .05 * fbm(P, 28, 3, 2)), s); C = mix(np.tile(W, (n, 1)) * mottle(P, 40, .05, 3), G, s)
        fin = np.isin(tag, ['dorsal', 'dorsal2', 'tail', 'anal']) & (al > .08); C = np.where(fin[:, None], G * (1 - .25 * ss(.6, 1, al))[:, None], C); pc = np.isin(tag, ['pect', 'pelvic']); C = np.where(pc[:, None], mix(C, rgb('3a3930'), .8 * ss(.8, .97, al + .04 * noise(P, 60))), C)
        g = np.zeros(n)
        for i in range(5): gx = -.332 + i * .0145; g = np.maximum(g, ss(.003, .0008, np.abs(x - gx + y * .1)) * ss(.027 - .0015 * i, .02, np.abs(y)) * (z > .03))
        C = C * (1 - .6 * g)[:, None]
        inside = B.oncut(P, 'mouth', .0028); C = np.where(inside[:, None], mix(np.tile(rgb('80343a'), (n, 1)), rgb('2a0c0e'), ss(-.41, -.37, x)), C)
        C = mix(C, rgb('2b2a24'), .9 * ss(.0028, .0012, np.hypot(x - (-.4865 + (z - .1) * .28), (y - .0015) * 1.)) * ss(.02, .013, np.abs(z - .098))) # (the long groove of a nostril)
        pore = cells(P, 150, 3)[0]; C = C * (1 - .4 * ss(.22, .1, pore) * (N[:, 1] < -.2) * (tag == 'head'))[:, None]
        return C * (.55 + .45 * ao)[:, None]
    up = [[-.4225, -.0268, .001], [-.414, -.0265, .013], [-.4, -.026, .022], [-.375, -.0265, .0285]]; lo = [[-.4165, -.0312, .001], [-.408, -.0318, .013], [-.393, -.0315, .021], [-.37, -.031, .026]]
    return dict(name='shark', body=B, axes=[X(-.52, .53, .0042, [(-.5, -.34, .0024)]), X(-.13, .24, .004, [(-.05, .025, .0022)]), X(0, .2, .004, [(0, .14, .0032)])], tris=[3200, 900, 230], px=768, paint=paint, size=.8,
                parts=lambda: [eye([-.4525, .0025, .1395], .0075, [-.15, .1, 1], iris='b9a35c', pupil=.5, slot=.75, white='3a382e'), teeth(up, .006, .0026, 11), teeth(lo, .0046, .002, 11, down=False, jaw=1.)], imp=lambda p: 1 + 1.4 * ss(-.33, -.42, p[:, 0]), rig=jaw_rig(-.356, -.0318, -.35), info=dict(hinge=[-.356, -.031], jaw=.17))


# ---------------------------------------------------------------------------------------------- the dolphin
DO = [[-.5, -.0535, -.0725, .008], [-.485, -.0495, -.0785, .0165], [-.45, -.0455, -.0835, .0215], [-.425, -.034, -.089, .0265], [-.41, -.0135, -.093, .036], [-.385, .0085, -.099, .048], [-.34, .0305, -.1055, .061], [-.27, .0485, -.109, .072], [-.17, .0665, -.1105, .08], [-.04, .0755, -.109, .08], [.08, .066, -.0975, .07], [.2, .0265, -.0845, .05], [.3, -.0165, -.0785, .033], [.38, -.0405, -.0745, .0195], [.43, -.0515, -.0705, .0125], [.455, -.0555, -.068, .008]]
def dolphin():
    B = Sea(); B.loft(DO, n=2.05, nb=2.1, tag='body'); B.mass([-.375, -.022, 0], [.058, .036, .047], k=.03, tag='body') # (the brow over the beak)
    B.foil([[0, 0], [.03, .035], [.07, .077], [.105, .0965], [.119, .096], [.1165, .083], [.112, .05], [.122, .02], [.14, 0], [.14, -.02], [0, -.02]], [-.06, .068, 0], [1, 0, 0], [0, 1, 0], .0095, k=.03, nose=.02, tag='dorsal', rig=dict(kind=.2, a=0, b=.3))
    B.foil([[-.055, -.02], [-.03, .028], [.008, .09], [.045, .138], [.062, .153], [.069, .15], [.066, .125], [.055, .08], [.052, .04], [.045, .012], [.03, -.02]], [.436, -.0605, 0], [1, .0, 0], [0, .02, 1], .0095, k=.02, nose=.018, tag='fluke')
    B.foil([[0, 0], [.014, .05], [.05, .11], [.092, .148], [.106, .15], [.107, .135], [.095, .085], [.083, .04], [.075, 0], [.03, -.02]], [-.262, -.082, .052], [1, -.05, .1], [.12, -.55, .8], .0105, k=.022, nose=.018, tag='flip', rig=dict(kind=.4, a=0, b=1))
    B.mass([-.46, -.0645, .0135], [.052, .0009, .02], yaw=0, k=.003, cut=True, tag='mouth')
    B.mass([-.327, .0385, 0], [.0055, .005, .0035], k=.004, cut=True) # (the blowhole)
    def paint(P, N, ao, B):
        w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; x, y, z = P.T; n = len(P); T = curve(DO, 1)(x); Bt = curve(DO, 2)(x); t = (y - Bt) / np.maximum(T - Bt, 1e-3)
        dark, side, pale = rgb('4d5a66'), rgb('8894a0'), rgb('dfdcd8')
        cape = .70 - .13 * np.exp(-((x + .05) / .16) ** 2) + .1 * ss(.05, .3, x) * 0 + .03 * fbm(P, 9, 2, 1) # the cape dips under the fin
        cape = np.where(x > .16, .70 - 1.1 * (x - .16), cape); belly = .2 + .09 * np.sin(x * 7 + .6) - .55 * ss(.12, .34, x) + .02 * fbm(P, 12, 2, 5)
        C = mix(np.tile(pale, (n, 1)), side, ss(belly - .07, belly + .08, t)); C = mix(C, dark, ss(cape - .1, cape + .08, t))
        # the pale blaze back along the flank, the dark line from eye to flipper and round the lips
        C = mix(C, rgb('a9b2ba'), .5 * ss(.07, .0, np.abs(t - (.52 + .25 * (x + .2)))) * ss(-.3, -.12, x) * ss(.22, .05, x)); C = mix(C, rgb('56616c'), .55 * ss(.012, .003, np.abs(y - (-.047 - .20 * (x + .38)))) * ss(-.392, -.37, x) * ss(-.235, -.27, x) * (z > .02))
        bk = ss(-.405, -.43, x); C = mix(C, mix(np.tile(pale, (n, 1)), rgb('66737f'), ss(-.066, -.058, y)), bk); C = np.where(np.isin(tag, ['dorsal'])[:, None], np.tile(dark, (n, 1)) * .95, C)
        sd = B.over(P, ['fluke']); C = np.where((tag == 'fluke')[:, None], np.tile(dark, (n, 1)) * .98, C); C = np.where(((tag == 'flip') & (al > .1))[:, None], mix(np.tile(side, (n, 1)), dark * .92, ss(.1, .5, al)), C)
        C = C * mottle(P, 14, .05, 2) * mottle(P * [1, 3, 3], 60, .04, 7)
        for k in range(12): # (the marks other dolphins' teeth leave)
            r = np.random.RandomState(k + 40); c = np.array([r.uniform(-.3, .2), r.uniform(-.03, .05)]); a = r.uniform(-.6, .6); d = np.stack([x, y], -1) - c; u = d @ [np.cos(a), np.sin(a)]; v = d @ [-np.sin(a), np.cos(a)]
            for o in (0, .004, .008): C = mix(C, rgb('b9c1c8'), .32 * ss(.0009, .0002, np.abs(v - o + .8 * u * u)) * ss(.02, .01, np.abs(u)) * (z > .02))
        m = ss(.0026, .0006, np.abs(y + .0645 - .004 * ss(-.42, -.405, x))) * ss(-.402, -.41, x) * ss(-.499, -.49, x); C = mix(C, rgb('2f363d'), .85 * m); C = mix(C, rgb('1f262c'), ss(.0065, .004, np.hypot((x + .327) * .9, z)) * (y > 0))
        C = mix(C, rgb('48535d'), .6 * ss(.0135, .007, np.hypot(x + .3875, (y + .0445) * 1.2)) * (z > .02))
        return C * (.62 + .38 * np.where((al > .15) & (tag != 'body'), 1., ao))[:, None]
    return dict(name='dolphin', body=B, axes=[X(-.52, .52, .0045, [(-.5, -.36, .003)]), X(-.24, .18, .0042), X(0, .22, .0042, [(0, .04, .0032)])], tris=[2900, 850, 260], px=768, paint=paint,
                parts=lambda: [eye([-.3875, -.0445, .0468], .0066, [-.2, .02, 1], iris='2a211c', pupil=.6, slot=.8, white='2c3338')], imp=lambda p: 1 + 1.3 * ss(-.32, -.42, p[:, 0]), rig=jaw_rig(-.4, -.0645, -.35), info=dict(hinge=[-.402, -.064], jaw=-.0))

# ---------------------------------------------------------------------------------------------- ray, turtle
RA = [[-.492, .006, -.012, .02], [-.475, .022, -.021, .042], [-.44, .04, -.03, .052], [-.4, .052, -.036, .058], [-.32, .05, -.038, .066], [-.22, .034, -.03, .055], [-.13, .017, -.017, .03], [-.08, .008, -.008, .013], [-.04, .005, -.005, .006]]
def ray():
    B = Sea(); B.loft(RA, n=2.1, tag='body'); B.mass([-.487, -.006, 0], [.019, .008, .03], k=.016, tag='body')
    B.foil([[0, -.03], [.0, .03], [.035, .11], [.1, .235], [.165, .345], [.198, .385], [.21, .385], [.21, .365], [.198, .28], [.204, .19], [.232, .1], [.265, .045], [.285, -.03]], [-.415, .004, .0], [1, 0, 0], [0, .1, 1], .031, k=.045, nose=.085, tag='wing', rig=dict(kind=.4, a=0, b=1))
    B.foil([[0, 0], [.02, .035], [.05, .05], [.062, .045], [.06, .02], [.06, -.01], [0, -.01]], [-.165, -.004, .02], [1, 0, 0], [.3, -.05, 1], .005, k=.012, nose=.012, tag='pelvic'); B.foil([[0, 0], [.012, .018], [.03, .026], [.034, .02], [.032, -.004], [0, -.005]], [-.115, .009, 0], [1, 0, 0], [0, 1, 0], .003, k=.006, nose=.008, tag='dorsal')
    P_, N_, F_, A_ = tube([[-.07, .003, 0], [.05, .008, 0], [.2, .004, 0], [.35, .012, 0], [.5, .03, 0]], [.0075, .005, .0036, .0024, .0012], 8, half=True)
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); C = np.tile(rgb('2f3a4a'), (n, 1)) * mottle(P, 14, .25) * mottle(P, 60, .12, 4); q = np.stack([x, np.zeros(n), z], -1)
        d1, d2, h = cells(q + .012 * np.stack([noise(q, 25, 1), 0 * x, noise(q, 25, 2)], -1), 27, 2); r = .2 + .17 * h; k = np.clip(1.15 - np.hypot(x + .3, z) * .4, 0, 1)
        sp = ss(r * k + .05, r * k - .02, d1); ring = ss(.07, .02, np.abs(d1 - r * k * 1.05)) * (h > .55); C = mix(C, rgb('dfe6e2'), np.where(h > .55, ring, sp) * ss(-.5, -.44, x) * .95)
        C = mix(C, rgb('6d7a88'), .4 * ss(-.44, -.49, x)); up = ss(-.004, .002, np.where(np.abs(z) > .055, (y - .004 - .1 * z), y + .012)); W = np.tile(rgb('e6e6df'), (n, 1)) * mottle(P, 20, .05, 3); W = mix(W, rgb('77818a'), .75 * ss(.3, .385, z) + .5 * ss(.012, 0., np.abs(x - np.interp(z, [0, .1, .19, .28, .365], [-.13, -.183, -.211, -.217, -.205]))) * (z > .08))
        for i in range(5): W = W * (1 - .55 * ss(.003, .001, np.abs(x + .385 - i * .017 + .12 * (z - .04))) * ss(.017, .012, np.abs(z - .04 + i * .002)))[:, None] # (gill slits, beneath)
        W = mix(W, rgb('5c4f4c'), .8 * ss(.004, .001, np.abs(x + .452 - 1.2 * z * z)) * ss(.03, .024, z)); C = mix(W, C, up); return C * (.65 + .35 * ao)[:, None]
    return dict(name='ray', body=B, axes=[X(-.52, .0, .0042, [(-.5, -.42, .0034)]), X(-.06, .09, .0036), X(0, .42, .0045)], tris=[2600, 700, 210], px=768, paint=paint,
                parts=lambda: [dict(P=P_, N=N_, F=F_, paint=lambda p, n: np.tile(rgb('262d38'), (len(p), 1)) * mottle(p, 40, .1), rig=(0, 0, .6, 0)), eye([-.452, .012, .0505], .0078, [-.25, .15, 1], iris='15130f', pupil=.8, white='39424e')], info=dict())

TU = [[-.34, .052, -.035, .05], [-.325, .078, -.05, .105], [-.28, .104, -.062, .168], [-.2, .134, -.07, .22], [-.08, .153, -.075, .252], [.04, .152, -.075, .25], [.16, .124, -.068, .215], [.26, .08, -.055, .15], [.325, .038, -.036, .078], [.355, .012, -.018, .022]]
def turtle():
    B = Sea(); B.loft(TU, n=2.35, nb=2.6, tag='shell')
    B.foil([[-.34, -.05], [-.342, .05], [-.32, .125], [-.26, .195], [-.16, .245], [-.03, .268], [.09, .262], [.19, .222], [.27, .158], [.33, .085], [.366, .02], [.362, -.05]], [0, -.004, 0], [1, 0, 0], [0, -.06, 1], .013, k=.03, nose=.02, tag='shell')
    B.limb([-.31, .012, 0], [-.4, .024, 0], .062, .046, k=.035, tag='skin'); B.mass([-.427, .03, 0], [.063, .048, .046], k=.03, tag='head'); B.mass([-.476, .02, 0], [.025, .03, .024], k=.024, tag='head'); B.mass([-.452, .052, .025], [.03, .012, .012], k=.012, tag='head')
    B.foil([[-.05, -.03], [-.05, .05], [-.055, .12], [-.03, .21], [.02, .3], [.068, .362], [.09, .376], [.098, .368], [.09, .31], [.072, .22], [.066, .13], [.075, .05], [.08, -.03]], [-.245, -.026, .15], [1, .04, -.15], [.42, -.16, .85], .0185, k=.03, nose=.03, tag='flip', rig=dict(kind=.4, a=0, b=1))
    B.foil([[-.035, -.03], [-.045, .05], [-.04, .12], [-.01, .175], [.03, .19], [.055, .165], [.056, .1], [.045, .04], [.045, -.03]], [.255, -.034, .095], [.6, 0, -.75], [.82, -.12, .58], .0125, k=.022, nose=.022, tag='rear', rig=dict(kind=.6, a=0, b=1)); B.limb([.33, -.012, 0], [.4, -.02, 0], .016, .005, k=.02, tag='skin')
    B.mass([-.472, .0085, 0], [.035, .0012, .03], k=.002, cut=True)
    seeds = np.array([[-.305, 0.], [-.2, 0], [-.055, 0], [.09, 0], [.215, 0], [.3, 0], [-.235, .125], [-.095, .15], [.06, .145], [.19, .11]])
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]
        q = np.stack([x, z], -1); D = np.linalg.norm(q[:, None] - seeds[None], axis=2) * np.array([1., 1, 1, 1, 1, 1.1, 1.0, 1, 1, 1]); o = np.argsort(D, 1); d1, d2 = np.take_along_axis(D, o[:, :1], 1)[:, 0], np.take_along_axis(D, o[:, 1:2], 1)[:, 0]; c = seeds[o[:, 0]]; ang = np.arctan2(q[:, 1] - c[:, 1], q[:, 0] - c[:, 0] - .035)
        streak = fbm(np.stack([np.cos(ang) * 1.6, np.sin(ang) * 1.6, o[:, 0] * 3. + d1 * 2.], -1), 5, 4, 1); S = mix(np.tile(rgb('5b4a2c'), (n, 1)), rgb('a5823f'), ss(-.15, .35, streak)); S = mix(S, rgb('2e2a1d'), ss(.05, .4, fbm(P, 16, 4, 9)) * .7); S = mix(S, rgb('6d7446'), .3 + .3 * fbm(P, 7, 2, 12))
        rim = np.interp(x, [-.342, -.32, -.26, -.16, -.03, .09, .19, .27, .33, .366], [.05, .125, .195, .245, .268, .262, .222, .158, .085, .02]); inn = rim - z; m = ss(.052, .046, inn); th = np.arctan2(z / .27, (x - .01) / .36); k = np.abs((th * 13 / np.pi) % 1 - .5); seam = ss(.0075, .0015, (d2 - d1) * .7) * (1 - m); seam = np.maximum(seam, ss(.0035, .001, np.abs(inn - .049))); seam = np.maximum(seam, m * ss(.465, .492, k)); S = mix(S, rgb('241f16'), .8 * seam)
        S = mix(S, rgb('c6b27c'), .35 * m * ss(.015, .002, inn)); alga = ss(.12, .4, fbm(P, 11, 4, 30)); S = mix(S, rgb('5c6a3c'), .45 * alga)
        under = ss(.006, -.012, y + .004 + .06 * z) * (tag == 'shell'); Y = np.tile(rgb('e3d6a6'), (n, 1)) * mottle(P, 18, .1, 3); Y = mix(Y, rgb('8f7e4e'), .5 * ss(.004, .001, np.abs(((x + .3) * 6.2) % 1 - .5) * .16) + .5 * ss(.004, .001, z)); C = mix(S, Y, under)
        # skin: dark plates with pale seams between
        f = np.where(tag == 'head', 46, 34); a1 = cells(P * [1, 1, 1], 44, 5); a2 = cells(P, 62, 6); g = np.where(tag == 'head', a1[1] - a1[0], a2[1] - a2[0]); K = mix(np.tile(rgb('4a4229'), (n, 1)), rgb('6b5b33'), a2[2]); K = K * mottle(P, 40, .15, 2); K = mix(np.tile(rgb('cdbd86'), (n, 1)), K, ss(.05, .2, g)); low = ss(.0, -.03, y - np.where(tag == 'head', .012, -.028) + .02 * fbm(P, 20, 2, 7)); fl = np.isin(tag, ['flip', 'rear']); sd = B.over(P, ['flip', 'rear']); s1 = {q['tag']: np.sign(q['N'][1]) for q in B.p if q['t'] == 'fo'}; sd = sd * np.array([s1.get(k_, 1.) for k_ in tag]); low = np.where(fl, ss(.001, -.004, sd), low); K = mix(K, mix(np.tile(rgb('e0d3a4'), (n, 1)), rgb('6b5b33'), .6 * ss(.55, .95, al) * fl), .85 * low)
        C = np.where((tag == 'shell')[:, None], C, K); C = mix(C, rgb('2a2416'), .8 * ss(.0022, .0008, np.abs(y - .0085)) * (x < -.437) * (tag == 'head')); C = mix(C, rgb('cbbb88'), .6 * ss(-.478, -.492, x) * (tag == 'head')); return C * (.5 + .5 * ao)[:, None]
    return dict(name='turtle', body=B, axes=[X(-.52, .5, .0052, [(-.5, -.38, .0034)]), X(-.13, .18, .0045), X(0, .52, .0055, [(0, .05, .0036)])], tris=[3000, 850, 260], px=768, paint=paint, size=1.4,
                parts=lambda: [eye([-.4575, .036, .0365], .0092, [-.45, .15, 1], iris='17120c', pupil=.75, white='1c170f')], imp=lambda p: 1 + 1.6 * ss(-.37, -.42, p[:, 0]), info=dict(front=[-.245, -.026, .16], rear=[.255, -.034, .1]))


# ---------------------------------------------------------------------------------------------- soft ones: octopus, squid, cuttlefish
def suckers(P, B, tags, f=95):
    d = cells(P, f, 8)[0]; return ss(.34, .26, d) - ss(.2, .12, d) * .8
def octopus():
    B = Sea(); B.mass([.09, .175, 0], [.15, .098, .098], pitch=-.35, k=.05, tag='mantle'); B.mass([-.045, .118, 0], [.075, .062, .07], k=.06, tag='head'); B.mass([-.02, .065, 0], [.075, .045, .085], k=.05, tag='head'); B.mass([-.055, .172, .042], [.028, .026, .022], k=.03, tag='head')
    ang = [22, 66, 112, 158]
    for i, d in enumerate(ang):
        a = np.radians(d); c = np.array([-np.cos(a), 0, np.sin(a)]); s_ = np.array([np.sin(a), 0, np.cos(a)]) * (1 if i % 2 else -1); L = [.44, .42, .43, .46][i]; o = np.array([-.02, .05, 0])
        pts = [o + c * .05, o + c * .13 + [0, -.012, 0], o + c * .24 + s_ * .02 + [0, -.032, 0], o + c * .34 + s_ * .0 + [0, -.034, 0], o + c * L * .97 + s_ * -.045 + [0, -.028, 0], o + c * L + s_ * -.095 + [0, -.018, 0], o + c * L * .92 + s_ * -.105 + [0, -.012, 0]]
        B.arm(pts, [.04, .031, .0225, .016, .0105, .0065, .0038], k=.03, n=6, tag='arm', rig=dict(kind=.4, a=0, b=1, ph=[.0, .37, .62, .85][i]))
    B.lump = [lambda P: .0035 * np.maximum(0, noise(P, 34, 3)) * ss(.06, .1, P[:, 1]) + .0012 * noise(P, 70, 5) * ss(.04, .08, P[:, 1])]
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; d1, d2, h = cells(P, 42, 3); e1, e2, _ = cells(P, 105, 4)
        C = mix(np.tile(rgb('9a4a34'), (n, 1)), rgb('6b2c26'), ss(-.1, .4, fbm(P, 9, 4, 2))); C = mix(C, rgb('c98a62'), .55 * ss(.12, .42, d2 - d1) * ss(-.15, .3, fbm(P, 12, 3, 5))); C = C * (.8 + .3 * ss(.0, .3, e2 - e1))[:, None]; C = mix(C, rgb('e6cda8'), .75 * ss(.3, .55, noise(P, 34, 3)) * ss(.08, .12, y))
        under = ss(.1, -.55, N[:, 1]) * (tag == 'arm'); C = mix(C, mix(np.tile(rgb('d9b9a4'), (n, 1)), rgb('f3e6da'), suckers(P, B, 'arm')), under); C = mix(C, rgb('d9b9a4'), .8 * ss(.05, .03, y) * (N[:, 1] < -.6)); return C * (.5 + .5 * ao)[:, None]
    return dict(name='octopus', body=B, axes=[X(-.54, .54, .0058), X(-.02, .31, .0055), X(0, .52, .0058)], tris=[3000, 900, 300], px=640, paint=paint, size=1.2, mirror=.5,
                parts=lambda: [eye([-.066, .181, .0525], .0155, [-.35, .2, 1], iris='c99a45', pupil=.42, slot=2.6, white='7a3a2a')], imp=lambda p: 1 + .8 * ss(.1, .14, p[:, 1]), info=dict(root=[-.02, .05]))

SQ = [[-.13, .03, -.03, .03], [-.12, .05, -.05, .05], [-.08, .0575, -.0575, .0575], [.05, .06, -.06, .06], [.2, .052, -.052, .052], [.35, .031, -.031, .031], [.45, .014, -.014, .014], [.5, .003, -.003, .003]]
def squid():
    B = Sea(); B.loft(SQ, tag='mantle'); B.mass([-.155, 0, 0], [.045, .036, .042], k=.018, tag='head')
    B.foil([[0, -.02], [.03, .05], [.12, .125], [.17, .128], [.22, .09], [.29, .02], [.3, -.01]], [.2, .012, .02], [1, 0, 0], [0, 0, 1], .006, k=.014, nose=.02, tag='fin', rig=dict(kind=.2, a=0, b=1))
    for i, (d, L) in enumerate([(70, .19), (25, .2), (-20, .205), (-62, .19)]):
        a = np.radians(d); c = np.array([0, np.sin(a), np.cos(a)]); o = np.array([-.185, 0, 0]) + c * .022; B.arm([o, o + [-L * .35, 0, 0] + c * .016, o + [-L * .7, 0, 0] + c * .024, o + [-L, 0, 0] + c * .014], [.0135, .0115, .008, .0035], k=.012, n=5, tag='arm', rig=dict(kind=.4, a=0, b=.7, ph=[.0, .2, .45, .7][i]))
    B.arm([[-.19, -.006, .012], [-.27, -.022, .03], [-.36, -.014, .038], [-.43, -.004, .028], [-.47, -.002, .024], [-.5, -.003, .02]], [.007, .0058, .0052, .0062, .0105, .003], k=.01, n=6, tag='arm', rig=dict(kind=.4, a=0, b=1, ph=.85))
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; C = np.tile(rgb('d3bdb2'), (n, 1)); d1, d2, h = cells(P, 62, 2); s = ss(.36, .24, d1) * ss(-.03, .02, y + .02 * noise(P, 20)); C = mix(C, mix(np.tile(rgb('a8433a'), (n, 1)), rgb('6e2a33'), h), .8 * s); e = cells(P, 140, 5)[0]; C = mix(C, rgb('b5584c'), .5 * ss(.3, .2, e) * ss(-.05, .03, y))
        C = mix(C, rgb('c9705c'), .4 * ss(.02, .06, y)); C = mix(C, rgb('e2d4ca'), .5 * ss(.05, .15, np.abs(z))); return C * (.62 + .38 * ao)[:, None]
    return dict(name='squid', body=B, axes=[X(-.51, .51, .0045), X(-.08, .08, .0036), X(0, .17, .0036)], tris=[2000, 650, 220], px=512, paint=paint, mirror=.5, parts=lambda: [eye([-.153, .004, .0385], .0165, [-.1, .05, 1], iris='bfd0cf', pupil=.62, white='d8c0b4')], info=dict(root=[-.18, 0]))

CU = [[-.2, .022, -.03, .04], [-.17, .05, -.05, .085], [-.1, .066, -.056, .115], [.05, .078, -.052, .135], [.22, .066, -.044, .122], [.38, .036, -.03, .078], [.47, .012, -.012, .03], [.49, .004, -.004, .01]]
def cuttlefish():
    B = Sea(); B.loft(CU, n=2.2, tag='mantle'); B.mass([-.245, .004, 0], [.075, .055, .072], k=.03, tag='head'); B.mass([-.265, .03, .05], [.028, .022, .02], k=.02, tag='head')
    B.foil([[-.35, -.05], [-.355, .06], [-.32, .1], [-.2, .15], [0, .172], [.17, .158], [.28, .11], [.335, .045], [.345, -.03]], [.155, -.004, 0], [1, 0, 0], [0, 0, 1], .006, k=.012, nose=.02, tag='fin', rig=dict(kind=.2, a=.0, b=1))
    for i, (d, L) in enumerate([(62, .17), (20, .185), (-20, .19), (-58, .19)]):
        a = np.radians(d); c = np.array([0, np.sin(a) * .9, np.cos(a)]); o = np.array([-.3, -.004, 0]) + c * .026; B.arm([o, o + [-L * .4, .004, 0] + c * .006, o + [-L * .75, -.018, 0] - c * .002, o + [-L, -.045, 0] - c * .01], [.0195, .0165, .011, .004], k=.016, n=5, tag='arm', rig=dict(kind=.4, a=0, b=1, ph=[.0, .2, .45, .7][i]))
    B.lump = [lambda P: .0014 * noise(P, 48, 3) * ss(0, .03, P[:, 1])]
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; warp = .5 * fbm(P, 9, 3, 2); s = np.sin((x + .16 * z * z / .02 * .15 + .035 * warp) * 95 + 2.2 * warp); C = mix(np.tile(rgb('cdb088'), (n, 1)), rgb('5e4130'), ss(-.15, .5, s) * ss(.0, .03, y) * (tag == 'mantle')); C = mix(C, rgb('8f6a4a'), .55 * (tag != 'mantle')); d1 = cells(P, 60, 4)[0]; C = mix(C, rgb('f0e2c6'), .6 * ss(.24, .14, d1) * ss(-.01, .02, y)); C = C * mottle(P, 45, .2)
        C = mix(C, rgb('efe4d2'), ss(.01, -.02, y) * .85); C = mix(C, rgb('b9d6cf'), .5 * ss(.02, .004, np.abs(np.abs(z) - np.interp(x, [-.2, -.05, .155, .33, .49], [.1, .15, .168, .14, .03]) + .012))); return C * (.55 + .45 * ao)[:, None]
    return dict(name='cuttlefish', body=B, axes=[X(-.51, .52, .005), X(-.1, .1, .0042), X(0, .19, .0045)], tris=[1900, 600, 200], px=512, paint=paint, mirror=.5, parts=lambda: [eye([-.268, .026, .0605], .0165, [-.15, .1, 1], iris='d8c98a', pupil=.5, slot=2.4, white='8a6a4c')], info=dict(root=[-.29, 0]))

# ---------------------------------------------------------------------------------------------- moray, sea cucumber
MO = [[-.5, .004, -.004, .006], [-.485, .018, -.012, .014], [-.455, .029, -.02, .0205], [-.41, .042, -.031, .0275], [-.35, .051, -.041, .032], [-.2, .046, -.042, .031], [0, .04, -.038, .0285], [.2, .032, -.03, .022], [.38, .02, -.018, .012], [.47, .009, -.008, .005], [.5, .003, -.003, .002]]
def moray():
    B = Sea(); B.loft(MO, n=2.2, tag='body'); B.foil([[-.33, -.01], [-.31, .062], [-.1, .066], [.15, .056], [.35, .04], [.47, .02], [.51, .0], [.47, -.018], [.35, -.03], [.15, -.04], [.03, -.045], [.0, -.03]], [0, 0, 0], [1, 0, 0], [0, 1, 0], .0065, k=.014, nose=.02, tag='fin')
    B.mass([-.462, .002, 0], [.052, .0105, .024], pitch=.0, k=.004, cut=True, tag='mouth'); B.limb([-.484, -.0145, 0], [-.42, -.018, 0], .008, .014, k=.012, jaw=1., tag='body'); B.limb([-.498, .013, .006], [-.51, .016, .0085], .0025, .0022, k=.005, tag='body')
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; q = P + .01 * np.stack([noise(P, 40, 1), noise(P, 40, 2), 0 * x], -1); d1, d2, h = cells(q * [1, 1, .6], 30, 3); C = mix(np.tile(rgb('d8b64e'), (n, 1)), rgb('b98a2e'), ss(-.2, .3, fbm(P, 12, 3, 2))); C = mix(C, rgb('2f2214'), ss(.075, .16, d2 - d1) * .93); C = C * mottle(P, 70, .12, 5); C = mix(C, rgb('e9dfb8'), .35 * ss(-.02, -.045, y)); m = B.oncut(P, 'mouth', .003); C = np.where(m[:, None], mix(np.tile(rgb('d8b9a8'), (n, 1)), rgb('5c2a2a'), ss(-.47, -.42, x)), C); C = mix(C, rgb('1d150e'), .8 * ss(.008, .004, np.hypot(x + .372, y - .004)) * (z > .01)); return C * (.55 + .45 * ao)[:, None]
    up = [[-.488, .0095, .002], [-.482, .0095, .0095], [-.465, .0098, .0155], [-.44, .0095, .018]]; lo = [[-.482, -.0065, .002], [-.476, -.0068, .007], [-.46, -.0075, .0115], [-.44, -.0075, .013]]
    return dict(name='moray', body=B, axes=[X(-.52, .53, .0042, [(-.52, -.42, .0024)]), X(-.055, .08, .003), X(0, .045, .0028)], tris=[1700, 550, 180], px=512, paint=paint, size=.6, parts=lambda: [eye([-.463, .0185, .0175], .0052, [-.2, .15, 1], iris='e0cf9a', pupil=.55, white='3a2a18'), teeth(up, .006, .0011, 9), teeth(lo, .005, .001, 8, down=False, jaw=1.)], imp=lambda p: 1 + 1.4 * ss(-.4, -.45, p[:, 0]), rig=jaw_rig(-.41, .0, -.35), info=dict(hinge=[-.412, 0], jaw=.13))

SC = [[-.5, .02, -.02, .03], [-.485, .07, -.055, .08], [-.43, .105, -.075, .115], [-.25, .125, -.085, .135], [0, .13, -.088, .14], [.25, .12, -.085, .13], [.42, .09, -.07, .1], [.485, .05, -.045, .06], [.5, .01, -.01, .015]]
def cucumber():
    B = Sea(); B.loft(SC, n=2.2, nb=2.8, tag='body'); r = np.random.RandomState(3)
    for i in range(46):
        x = r.uniform(-.44, .45); a = r.uniform(.05, 1.75); T, W = curve(SC, 1)(x), curve(SC, 3)(x); c = np.array([x, np.cos(a) * T, np.sin(a) * W]); o = np.array([r.uniform(-.3, .3), np.cos(a), np.sin(a)]); h = r.uniform(.016, .036); B.limb(c - o * .02, c + o * h, .02, .006, k=.022, tag='wart')
    for i in range(9): a = np.pi * i / 8; B.limb([-.48, -.03 + .03 * np.cos(a), .03 * np.sin(a)], [-.515, -.045 + .055 * np.cos(a), .055 * np.sin(a)], .012, .009, k=.01, tag='mouth')
    B.lump = [lambda P: .004 * noise(P, 26, 3)]
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; C = mix(np.tile(rgb('6a4630'), (n, 1)), rgb('3a2a22'), ss(-.1, .35, fbm(P, 8, 4, 2))); C = mix(C, rgb('a9764a'), .5 * ss(.35, .2, cells(P, 24, 5)[0])); C = mix(C, rgb('d9a25c'), .85 * ss(.5, .95, al) * (tag == 'wart')); C = mix(C, rgb('a4806a'), .7 * ss(-.02, -.07, y)); C = np.where((tag == 'mouth')[:, None], np.tile(rgb('c79a70'), (n, 1)), C); return C * mottle(P, 60, .2) * (.45 + .55 * ao)[:, None]
    return dict(name='seacucumber', body=B, axes=[X(-.54, .52, .0085), X(-.12, .19, .008), X(0, .2, .008)], tris=[900, 300, 110], px=384, paint=paint, size=1.6)

# ---------------------------------------------------------------------------------------------- those in armour: lobster, hermit crab
def legs(B, at, n, reach, r, step, bend=.06, tag='leg'):
    for i in range(n):
        o = np.array(at) + [i * step, 0, 0]; f = 1 - .1 * i; k = np.array([(i - (n - 1) / 2) * .45, 0, 1.]); k /= np.linalg.norm(k); g = np.array([o[0], 0, o[2]]) + k * reach * f; foot = np.array([g[0], reach_y, g[2]]); m = (o + foot) / 2 + [0, bend + .02, 0]; B.arm([o, o * .45 + m * .55 + [0, .015, 0], m, foot * .55 + m * .45, foot], [r, r * .95, r * .8, r * .62, r * .25], k=.006, n=4, tag=tag, rig=dict(kind=.4, a=0, b=1, ph=(i * .5 + (i // 2) * .25) % 1))
reach_y = -.12
LO = [[-.19, .012, -.02, .012], [-.165, .03, -.035, .035], [-.1, .052, -.045, .05], [.0, .06, -.048, .056], [.055, .052, -.045, .052], [.07, .046, -.04, .046]]
def lobster():
    global reach_y; reach_y = -.12; B = Sea(); B.loft(LO, n=2.1, tag='shell'); B.limb([-.18, .02, 0], [-.235, .034, 0], .009, .0025, k=.01, tag='shell')
    for i in range(6): x = .085 + i * .043; h = .046 - .0035 * i; B.loft([[x - .028, h * .75, -.024, h * .8], [x - .012, h, -.03, h * 1.02], [x + .012, h * .97, -.03, h], [x + .026, h * .8, -.024, h * .85]], n=2.2, k=.004, tag='tail'); B.mass([x + .004, -.02, h * .95], [.013, .02, .006], k=.008, tag='tail')
    B.foil([[-.02, -.01], [-.01, .02], [.06, .03], [.112, .022], [.118, -.005]], [.335, -.004, 0], [1, 0, 0], [0, 0, 1], .006, k=.006, nose=.015, tag='fan'); B.foil([[-.01, -.01], [.0, .03], [.06, .04], [.115, .026], [.12, .0], [.06, -.018]], [.33, -.008, .03], [1, 0, .42], [-.42, 0, 1], .005, k=.005, nose=.015, tag='fan'); B.foil([[-.01, -.01], [.0, .028], [.06, .036], [.105, .02], [.105, -.002], [.05, -.015]], [.325, -.013, .042], [1, 0, 1.0], [-1., 0, 1], .005, k=.005, nose=.015, tag='fan')
    legs(B, [-.09, -.035, .042], 4, .15, .0095, .04)
    # the claws
    B.arm([[-.14, -.03, .04], [-.19, -.02, .085], [-.235, -.03, .115], [-.275, -.035, .125]], [.013, .015, .017, .02], k=.01, n=5, tag='claw', rig=dict(kind=.6, a=0, b=.4, ph=.3)); B.mass([-.34, -.035, .135], [.075, .025, .043], yaw=.06, k=.018, tag='claw', rig=dict(kind=.6, a=.5, b=.5, ph=.3)); B.arm([[-.375, -.035, .152], [-.42, -.035, .163], [-.465, -.036, .155], [-.492, -.036, .138]], [.023, .0185, .0125, .004], k=.014, n=5, tag='claw', rig=dict(kind=.6, a=.6, b=.7, ph=.3)); B.arm([[-.365, -.035, .108], [-.41, -.035, .1], [-.45, -.036, .106], [-.478, -.036, .12]], [.0175, .0135, .0095, .003], k=.012, n=5, tag='claw', rig=dict(kind=.6, a=.6, b=.7, ph=.3))
    B.limb([-.185, .018, .018], [-.2, .03, .03], .005, .0055, k=.005, tag='shell'); B.lump = [lambda P: .0011 * noise(P, 90, 3) * (P[:, 0] > -.5)]
    an, nn, fn, aa = tube([[-.19, .008, .016], [-.26, .06, .045], [-.3, .13, .1], [-.26, .19, .17], [-.16, .22, .24]], [.0055, .004, .0028, .0018, .0009], 5)
    a2, n2, f2, _ = tube([[-.2, .012, .008], [-.26, .035, .012], [-.31, .07, .02]], [.003, .002, .0008], 4)
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; C = mix(np.tile(rgb('a8401f'), (n, 1)), rgb('43221c'), ss(-.05, .4, fbm(P, 13, 4, 3))); C = mix(C, rgb('d9803e'), .6 * ss(.0, -.045, y) * (tag != 'leg') + .55 * (tag == 'leg') * ss(.3, .9, al)); C = mix(C, rgb('e9b56a'), .5 * ss(.2, .1, cells(P, 60, 4)[0])); C = mix(C, rgb('2b1512'), .55 * (tag == 'claw') * ss(-.46, -.49, x)); C = mix(C, rgb('e0a15a'), .6 * (tag == 'fan') * ss(.42, .445, x)); s = np.abs(((x - .085 + .0215) / .043) % 1 - .5); C = C * (1 - .45 * (tag == 'tail') * ss(.44, .5, s))[:, None]; return C * mottle(P, 80, .14) * (.42 + .58 * ao)[:, None]
    ant = lambda p, m: np.tile(rgb('b5532c'), (len(p), 1)) * (1 + .25 * np.sign(np.sin(p[:, 1] * 420)))[:, None]
    return dict(name='lobster', body=B, axes=[X(-.51, .47, .0042), X(-.14, .075, .004), X(0, .22, .0042)], tris=[3000, 900, 260], px=640, paint=paint, size=.8, mirror=.5, parts=lambda: [dict(P=an, N=nn, F=fn, paint=ant, rig=(.5, .1, 1, 0)), dict(P=a2, N=n2, F=f2, paint=ant, rig=(.3, .4, 1, 0)), eye([-.2035, .034, .0335], .0078, [-.5, .3, 1], iris='0a0a0c', pupil=.9, white='141214')])

SHELL = [[-.21, .06, -.15, .1], [-.19, .11, -.19, .15], [-.12, .175, -.215, .195], [-.02, .205, -.21, .215], [.06, .195, -.185, .2], [.105, .165, -.15, .17], [.13, .15, -.125, .15], [.2, .145, -.1, .135], [.245, .118, -.07, .11], [.265, .1, -.052, .092], [.33, .092, -.03, .072], [.375, .07, -.012, .05], [.39, .058, -.004, .042], [.45, .045, .008, .022], [.5, .026, .022, .003]]
def hermitcrab():
    global reach_y; reach_y = -.235; B = Sea(); B.loft(SHELL, n=2., k=.01, tag='shell'); B.mass([-.215, -.06, 0], [.07, .105, .115], pitch=.25, k=.006, cut=True, tag='hole')
    B.loft([[-.36, -.055, -.1, .03], [-.335, -.035, -.12, .06], [-.27, -.02, -.135, .075], [-.18, -.02, -.13, .07], [-.12, -.03, -.12, .05]], n=2.3, k=.012, tag='crab')
    B.arm([[-.3, -.11, .06], [-.34, -.12, .12], [-.39, -.13, .13]], [.024, .026, .03], k=.012, n=5, tag='claw', rig=dict(kind=.6, a=0, b=.4, ph=.3)); B.mass([-.425, -.14, .115], [.055, .045, .038], yaw=-.25, k=.015, tag='claw', rig=dict(kind=.6, a=.5, b=.5, ph=.3)); B.arm([[-.45, -.125, .115], [-.485, -.13, .1], [-.505, -.15, .085]], [.022, .015, .005], k=.012, n=4, tag='claw', rig=dict(kind=.6, a=.6, b=.7, ph=.3)); B.arm([[-.44, -.165, .11], [-.475, -.172, .1], [-.5, -.165, .088]], [.019, .013, .005], k=.012, n=4, tag='claw', rig=dict(kind=.6, a=.6, b=.7, ph=.3))
    legs(B, [-.27, -.1, .07], 2, .2, .019, .055, bend=.075)
    B.limb([-.335, -.04, .022], [-.375, .035, .035], .0075, .0085, k=.006, tag='stalk'); B.lump = [lambda P: .0022 * noise(P, 60, 3)]
    A1 = tube([[-.345, -.055, .035], [-.42, .02, .06], [-.47, .11, .1], [-.46, .18, .15]], [.0055, .004, .0025, .001], 5); A2 = tube([[-.345, -.05, .012], [-.4, .0, .015], [-.44, .05, .02]], [.0045, .003, .001], 4)
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; a = np.arctan2(y - .02, z); sp = np.sin(np.log(np.maximum(.53 - x, .02)) * 26); flame = ss(.0, .5, np.sin(a * 5 + 7 * np.log(np.maximum(.53 - x, .02))) + .9 * fbm(P, 14, 3, 2)); S = mix(np.tile(rgb('e7d6b4'), (n, 1)), rgb('9a5a34'), flame * .85); S = mix(S, rgb('6f7a5a'), .4 * ss(.1, .4, fbm(P, 10, 4, 8))); S = S * (.86 + .14 * sp)[:, None]; C = np.tile(rgb('c4542c'), (n, 1)); C = mix(C, rgb('f0c89a'), .75 * ss(.26, .14, cells(P, 48, 4)[0])); C = mix(C, rgb('5a2618'), .5 * ss(.0, .35, fbm(P, 16, 3, 5))); C = mix(C, rgb('f2dfc0'), .6 * (tag == 'leg') * ss(.85, .97, al) + .5 * (tag == 'claw') * ss(-.48, -.5, x)); C = np.where((tag == 'stalk')[:, None], np.tile(rgb('e2b98c'), (n, 1)), C)
        C = np.where((tag == 'shell')[:, None], S, C); hole = B.oncut(P, 'hole', .006); C = np.where(hole[:, None], mix(np.tile(rgb('d9b9a0'), (n, 1)), rgb('5a4034'), ss(-.2, -.15, x)), C); return C * mottle(P, 70, .12) * (.42 + .58 * ao)[:, None]
    ant = np.array(rgb('d0683a'))
    return dict(name='hermitcrab', body=B, axes=[X(-.52, .51, .0062, [(-.52, -.3, .005)]), X(-.25, .22, .006), X(0, .32, .006)], tris=[2300, 700, 230], px=512, paint=paint, size=1.2, mirror=.5, parts=lambda: [dict(P=A1[0], N=A1[1], F=A1[2], paint=ant, rig=(.5, .1, 1, 0)), dict(P=A2[0], N=A2[1], F=A2[2], paint=ant, rig=(.3, .4, 1, 0)), eye([-.3775, .0425, .036], .0125, [-.5, .3, 1], iris='101214', pupil=.8, white='2a2e30')])

# ---------------------------------------------------------------------------------------------- anglerfish, pufferfish
AN = [[-.44, .05, -.1, .05], [-.42, .1, -.15, .11], [-.34, .165, -.2, .175], [-.2, .215, -.225, .205], [-.02, .205, -.21, .185], [.14, .145, -.15, .125], [.26, .08, -.085, .066], [.33, .05, -.052, .035], [.37, .046, -.048, .022]]
def angler():
    B = Sea(); B.loft(AN, n=2.1, k=.03, tag='body'); B.mass([-.345, -.02, 0], [.14, .062, .135], pitch=-.38, k=.012, cut=True, tag='mouth'); B.mass([-.29, -.04, 0], [.12, .07, .12], k=.01, cut=True, tag='mouth')
    B.arm([[-.24, -.155, .165], [-.34, -.14, .145], [-.43, -.105, .09], [-.47, -.09, .0]], [.035, .032, .028, .026], k=.03, n=6, tag='body', jaw=1.)
    B.foil([[0, -.04], [-.03, .0], [.03, .09], [.1, .125], [.125, .115], [.14, .05], [.125, 0], [.14, -.05], [.125, -.115], [.1, -.125], [.03, -.09]], [.35, 0, 0], [1, 0, 0], [0, 1, 0], .012, k=.02, nose=.03, tag='fin'); B.foil([[0, -.02], [.02, .06], [.07, .1], [.1, .085], [.11, .02], [.11, -.02]], [.16, .12, 0], [1, 0, 0], [.25, 1, 0], .009, k=.015, nose=.02, tag='fin'); B.foil([[0, -.02], [.02, .05], [.06, .085], [.09, .07], [.1, .0]], [.17, -.125, 0], [1, 0, 0], [.25, -1, 0], .009, k=.015, nose=.02, tag='fin')
    B.foil([[0, -.02], [.0, .05], [.04, .1], [.075, .1], [.085, .05], [.07, -.02]], [-.02, -.06, .17], [1, 0, .1], [.35, -.1, .9], .009, k=.015, nose=.02, tag='fin', rig=dict(kind=.4, a=0, b=1)); B.mass([-.3, .15, .1], [.05, .035, .035], k=.03, tag='body')
    B.arm([[-.24, .19, 0], [-.29, .3, 0], [-.37, .385, 0], [-.44, .425, 0], [-.47, .44, 0]], [.016, .011, .0085, .0075, .008], k=.02, n=6, tag='rod', rig=dict(kind=.2, a=0, b=.6)); B.lump = [lambda P: .007 * noise(P, 13, 3) + .0032 * np.maximum(0, noise(P, 42, 5))]
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; C = mix(np.tile(rgb('5b4338'), (n, 1)), rgb('2c211f'), ss(-.1, .35, fbm(P, 7, 4, 2))); C = mix(C, rgb('96735a'), .55 * ss(.25, .55, noise(P, 42, 5))); C = mix(C, rgb('7d5d4c'), .5 * (tag == 'fin') * (.5 + .5 * np.sin(np.arctan2(y, x - .3) * 34))); m = B.oncut(P, 'mouth', .006); C = np.where(m[:, None], mix(np.tile(rgb('7a3c3a'), (n, 1)), rgb('1c0c0e'), ss(-.4, -.27, x)), C); C = mix(C, rgb('b9c9a0'), .8 * (tag == 'rod') * ss(.8, 1, al)); return C * mottle(P, 50, .18) * (.45 + .55 * ao)[:, None]
    up = [[-.455, .03, .004], [-.44, .032, .06], [-.39, .035, .11], [-.31, .02, .135]]; lo = [[-.465, -.082, .004], [-.44, -.092, .075], [-.36, -.122, .13], [-.28, -.135, .15]]
    return dict(name='anglerfish', body=B, axes=[X(-.52, .52, .0075), X(-.27, .47, .0075), X(0, .29, .007)], tris=[1900, 600, 200], px=512, paint=paint, size=1.8, parts=lambda: [eye([-.318, .172, .118], .026, [-.55, .35, 1], iris='7d8f8c', pupil=.55, white='1f1816'), teeth(up, .075, .0055, 9), teeth(lo, .085, .006, 9, down=False, jaw=1.)], rig=jaw_rig(-.2, -.1, -.3), info=dict(hinge=[-.2, -.1], jaw=.1))

PU = [[-.5, .022, -.036, .032], [-.485, .05, -.062, .062], [-.44, .098, -.105, .112], [-.35, .135, -.15, .15], [-.2, .17, -.205, .18], [-.02, .165, -.21, .17], [.14, .12, -.15, .115], [.26, .066, -.07, .055], [.34, .044, -.044, .03], [.375, .044, -.044, .02]]
def puffer():
    B = Sea(); B.loft(PU, n=2.1, tag='body'); B.mass([-.325, .09, .115], [.055, .045, .035], k=.03, tag='body'); B.mass([-.49, -.006, 0], [.03, .024, .032], k=.015, tag='lip')
    B.foil([[0, -.03], [.02, .045], [.08, .07], [.12, .062], [.13, 0], [.12, -.062], [.08, -.07], [.02, -.045]], [.36, 0, 0], [1, 0, 0], [0, 1, 0], .008, k=.012, nose=.02, tag='fin'); B.foil([[0, -.02], [.02, .05], [.055, .085], [.085, .07], [.085, 0]], [.2, .085, 0], [1, 0, 0], [.35, 1, 0], .007, k=.012, nose=.02, tag='fin'); B.foil([[0, -.02], [.02, .045], [.055, .07], [.08, .055], [.08, 0]], [.2, -.1, 0], [1, 0, 0], [.35, -1, 0], .007, k=.012, nose=.02, tag='fin'); B.foil([[0, -.02], [.0, .05], [.035, .1], [.075, .105], [.09, .06], [.08, -.02]], [-.13, -.02, .165], [1, 0, .1], [.45, .1, .9], .007, k=.012, nose=.02, tag='fin', rig=dict(kind=.4, a=0, b=1))
    r = np.random.RandomState(5); sp = []
    for i in range(140): # (short spines, laid back)
        x = r.uniform(-.4, .2); a = r.uniform(0, np.pi); T, Bt, W = curve(PU, 1)(x), curve(PU, 2)(x), curve(PU, 3)(x); cy = (T + Bt) / 2; o = np.array([.25, np.cos(a), np.sin(a)]); o /= np.linalg.norm(o); c = np.array([x, cy + np.cos(a) * (T - Bt) / 2, np.sin(a) * W * .98]); 
        if c[2] > .006 and not (abs(x + .325) < .07 and .04 < c[1] < .15): sp.append((c - o * .006, c + o * .03 + [.018, 0, 0]))
    P_ = []; F_ = []; N_ = []
    for a, b in sp:
        d = b - a; u = np.cross(d, [0, 1, .1]); u /= np.linalg.norm(u); v = np.cross(d, u); v /= np.linalg.norm(v); k = len(P_); P_ += [a + u * .0045, a - u * .0022 + v * .0039, a - u * .0022 - v * .0039, b]; N_ += [u, -u * .5 + v * .87, -u * .5 - v * .87, d / np.linalg.norm(d)]
        for q in ((0, 1, 3), (1, 2, 3), (2, 0, 3)): e = np.cross(P_[k + q[1]] - P_[k + q[0]], P_[k + q[2]] - P_[k + q[0]]) @ (P_[k + q[0]] + P_[k + q[1]] - 2 * a); F_.append([k + i for i in (q if e > 0 else q[::-1])])
    def paint(P, N, ao, B):
        n = len(P); x, y, z = P.T; w, al, _ = B.near(P); tag = np.array([q.get('tag', '') for q in B.p])[w]; t = (y + .19 + 0 * x) / .34; C = mix(np.tile(rgb('f3ecda'), (n, 1)), rgb('b58f4d'), ss(.32, .58, t + .06 * fbm(P, 14, 3, 1))); C = mix(C, rgb('6f5228'), .6 * ss(.7, 1, t)); d1, d2, h = cells(P, 17, 7); C = mix(C, rgb('3a2814'), .85 * ss(.3, .22, d1) * ss(.42, .6, t) * (tag != 'fin')); C = mix(C, rgb('3f2c18'), .6 * ss(.05, .03, np.abs(x + .33 + .3 * (y - .05))) * ss(.0, .05, y) * ss(.16, .12, y)); C = np.where((tag == 'fin')[:, None], mix(np.tile(rgb('dcb45e'), (n, 1)), rgb('a8843f'), .5 + .5 * np.sin(np.arctan2(y, x - .25) * 60)), C); C = mix(C, rgb('6a4a3a'), .8 * ss(.004, .001, np.abs(y + .006)) * (x < -.495)); return C * mottle(P, 40, .1) * (.55 + .45 * ao)[:, None]
    return dict(name='pufferfish', body=B, axes=[X(-.53, .52, .0072), X(-.24, .21, .0072), X(0, .3, .0068)], tris=[1300, 450, 160], px=448, paint=paint, size=1.6, parts=lambda: [dict(P=np.array(P_), N=np.array(N_), F=np.array(F_), paint=rgb('efe2bf')), eye([-.335, .093, .128], .036, [-.3, .12, 1], iris='4aa3a0', pupil=.5, ring='e8d99a', white='6f5a30')])

KINDS = dict(greatWhite=great_white, shark=hammerhead, dolphin=dolphin, ray=ray, turtle=turtle, octopus=octopus, squid=squid, cuttlefish=cuttlefish, moray=moray, seacucumber=cucumber, lobster=lobster, hermitcrab=hermitcrab, anglerfish=angler, pufferfish=puffer)
