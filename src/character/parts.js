// Customisable hiker (feature-animation style, ~3.7 heads), as pure distance fields.
// Every slot (eyes, iris, hair, hat, top, bottom, shoes, accessories) is chosen and
// coloured on its own. No three.js here: the worker meshes these shapes off the main thread.
//
// ───────────── Adding a hairstyle or a garment (read this first) ─────────────
// There are two bodies (BODIES below): 'm' (the hiker as it always was) and 'f'. A catalog entry (HAIR, HATS,
// TOPS, BOTTOMS, SHOES, ACCESSORIES) is for both bodies unless it says otherwise:
//     HAIR.wolfcut = { name: 'Wolf cut' }                 // shared (공용): offered to both bodies
//     HAIR.pixie   = { name: 'Pixie', body: 'f' }         // only in the 'f' list (여)
//     TOPS.blazer  = { name: 'Blazer', body: 'm', ... }   // only in the 'm' list (남)
//  (Clothes are all shared for now, by choice: every top, bottom and pair of shoes is in both lists.)
// The creator lists a body's own entries first, then the shared ones (forBody / byBody below); the random looks
// draw from the same lists. A saved look may still wear an entry of the other body (sanitize keeps any key that
// exists): the body tag only decides what is offered.
//  1. Shape: hair goes in HAIR_SDF[key], a hat in HAT_SDF[key]; a top is makeTop(g, K) options, a bottom
//     makeBottom(g, K) options (add a new option there rather than a new function when you can).
//  2. Garment and accessory shapes take the body kit K (kit(body): ARM/LEG landmarks, torsoBody, armBody,
//     bothLegs, seat, …) instead of fixed numbers, so the same garment fits both bodies: build a top from
//     K.torsoBody / K.armBody, trousers round K.L0 / K.L1 and K.seat. Write heights on the m body (model metres:
//     ankle 0.088, hip 0.42, neck 0.74, head pivot 0.88); partShape squeezes them to the f body's height itself.
//     Hair and hats sit on the head, which is the same on both bodies (it only rides lower on 'f').
//  3. Name: the English name in the catalog, its Korean in src/i18n/ko.js.
//  4. Older apps (1.1.1 and before) also draw your look: a key they don't know falls back to their default
//     (sanitize), so a new entry never breaks them; never rename or remove an existing key.
//  5. Look at it on both bodies, standing and in motion (walk, run, swim, the grapple, fishing, sitting).
//     tools/body-test.mjs checks that every entry bakes on both bodies.
//  Hair: build it from the pieces above HAIR_SDF's newer styles (shell / open / nape, fringe, strand + along, curls)
//     and keep lists of points as constants outside the function (a bake asks the function ~a million times).
//     Under a hat it is fitted for you (HAT_FIT: cut at the hat's rim, drawn in under it, cleared where the hat is);
//     a style wider than the usual box gets its own in HAIR_BOX. tools/hair-test.mjs checks all of it, every hat
//     included, and the bake time.
import { cone, ellipsoid, roundBox, smin, smax } from './sculpt.js';
import { folkShape, fedora, straw } from './folkShapes.js';

const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const has = (T, k) => typeof k === 'string' && Object.hasOwn(T, k);

/* ================= bodies =================
   'm' is the hiker as it always was: a look saved without a body, and anyone on an older app, is drawn on it.
   'f' (from the lookbook: the same cute build) is narrower across the shoulders and ribs, in at the waist and out
   at the hips, with slimmer arms, calves and hands, smaller feet, and a little shorter (legs and trunk; the head
   is the same one, riding lower). Numbers are model metres on the m body's heights; tall squeezes them after. */
export const BODIES = {
  m: {
    name: 'Male',
    chest: { c: [0, 0.61, 0], r: [0.105, 0.13, 0.074] },
    waist: { c: [0, 0.47, 0], r: [0.1, 0.08, 0.074] },
    shoulder: { x: 0.112, y: 0.668, r: [0.034, 0.026] }, // sloped line from the neck to the arm
    arm: { sh: [0.13, 0.672, 0], el: [0.162, 0.53, -0.012], wr: [0.176, 0.385, 0.008], r: [0.027, 0.024, 0.023, 0.019], seg: 0.138 },
    leg: { hip: [0.058, 0.42, 0], kn: [0.064, 0.23, 0.008], an: [0.068, 0.088, 0], r: [0.046, 0.03, 0.03, 0.021] },
    hand: 1, foot: 1,
    seat: [0.112, 0.07, 0.086], seatY: 0.43, // the trousers' seat round the hips (makeBottom; radii, height); its width sizes the skirt
    tall: [1, 1], // legs (ankle → hip), trunk (hip → neck)
    wide: null, // accessories on the trunk (straps, belts, the sling) as drawn
  },
  f: {
    name: 'Female',
    chest: { c: [0, 0.615, 0], r: [0.093, 0.122, 0.07] },
    bust: { c: [0.04, 0.588, 0.03], r: [0.041, 0.038, 0.042], k: 0.035 },
    waist: { c: [0, 0.485, 0], r: [0.08, 0.072, 0.066] },
    hips: { c: [0, 0.44, 0], r: [0.092, 0.05, 0.064], k: 0.04 }, // (ends where m's trunk does, inside the trousers' seat: the seat draws the hip line)
    shoulder: { x: 0.092, y: 0.674, r: [0.03, 0.022] },
    arm: { sh: [0.11, 0.676, 0], el: [0.139, 0.536, -0.014], wr: [0.162, 0.394, 0.01], r: [0.0235, 0.021, 0.0205, 0.0165], seg: 0.118 },
    leg: { hip: [0.062, 0.42, 0], kn: [0.06, 0.232, 0.008], an: [0.063, 0.088, 0], r: [0.049, 0.0295, 0.0295, 0.0195] },
    hand: 0.93, foot: 0.93,
    seat: [0.12, 0.062, 0.09], seatY: 0.423, // (lower and flatter on top: it narrows with her waist instead of standing out round it)
    tall: [0.955, 0.94],
    // straps and belts on the trunk: across, as a share of the m body's (by height on the m body)
    wide: [[0.38, 1.05], [0.43, 1.03], [0.47, 0.9], [0.55, 0.88], [0.62, 0.9], [0.68, 0.88], [0.8, 0.88]],
  },
};
export const BODY_KEYS = Object.keys(BODIES);
export const DEFAULT_BODY = 'm';

/** the keys of a catalog this body is offered: its own (body: key) and the shared ones (no body) */
export const forBody = (cat, body) => Object.keys(cat).filter((k) => !cat[k].body || cat[k].body === body);
/** a catalog for this body in the creator's groups: { own: its own keys, shared: keys for both bodies } */
export const byBody = (cat, body) => ({ own: Object.keys(cat).filter((k) => cat[k].body === body), shared: Object.keys(cat).filter((k) => !cat[k].body) });

/* ================= body kits: landmarks and the body's own shapes, one per body ================= */
const KITS = {};
const lerpTable = (t, y) => { // piecewise-linear through [y, v] pairs, flat past the ends
  if (y <= t[0][0]) return t[0][1];
  for (let i = 1; i < t.length; i++) if (y <= t[i][0]) { const [y0, v0] = t[i - 1], [y1, v1] = t[i]; return v0 + (v1 - v0) * (y - y0) / (y1 - y0); }
  return t[t.length - 1][1];
};
const ANKLE = 0.088, HIP = 0.42, NECK = 0.74;
export function kit(key) {
  key = has(BODIES, key) ? key : DEFAULT_BODY;
  if (KITS[key]) return KITS[key];
  const B = BODIES[key], A = B.arm, G = B.leg;
  /* skeleton landmarks (rest pose, model metres, on the m body's heights) */
  const ARM = (s) => ({ sh: [s * A.sh[0], A.sh[1], A.sh[2]], el: [s * A.el[0], A.el[1], A.el[2]], wr: [s * A.wr[0], A.wr[1], A.wr[2]] });
  const LEG = (s) => ({ hip: [s * G.hip[0], G.hip[1], G.hip[2]], kn: [s * G.kn[0], G.kn[1], G.kn[2]], an: [s * G.an[0], G.an[1], G.an[2]] });
  const SH0 = [0, 0.72, -0.005];
  function torsoBody(x, y, z) {
    let d = ellipsoid(x, y, z, B.chest.c, B.chest.r);
    d = smin(d, ellipsoid(x, y, z, B.waist.c, B.waist.r), 0.05);
    if (B.hips) d = smin(d, ellipsoid(x, y, z, B.hips.c, B.hips.r), B.hips.k);
    if (B.bust) for (const s of [-1, 1]) d = smin(d, ellipsoid(x, y, z, [s * B.bust.c[0], B.bust.c[1], B.bust.c[2]], B.bust.r), B.bust.k);
    // sloped shoulder line rather than a bar across the top
    for (const s of [-1, 1]) d = smin(d, cone(x, y, z, SH0, [s * B.shoulder.x, B.shoulder.y, -0.005], B.shoulder.r[0], B.shoulder.r[1]), 0.05);
    return d;
  }
  const armBody = (x, y, z, a) => smin(cone(x, y, z, a.sh, a.el, A.r[0], A.r[1]), cone(x, y, z, a.el, a.wr, A.r[2], A.r[3]), 0.02);
  const legBody = (x, y, z, l) => smin(cone(x, y, z, l.hip, l.kn, G.r[0], G.r[1]), cone(x, y, z, l.kn, l.an, G.r[2], G.r[3]), 0.025);
  const L0 = LEG(-1), L1 = LEG(1);
  const bothLegs = (x, y, z) => Math.min(legBody(x, y, z, L0), legBody(x, y, z, L1));
  const W0 = ARM(-1).wr, W1 = ARM(1).wr, hs = B.hand;
  /** relaxed hand hanging at the side: palm toward the body, fingers loosely curled */
  function hand(x, y, z, s) {
    const w = s < 0 ? W0 : W1;
    const lx = (x - w[0]) * s / hs, ly = (y - w[1]) / hs, lz = (z - w[2]) / hs; // lx > 0 = away from the body
    let d = roundBox(lx, ly, lz, [0.002, -0.036, 0.004], [0.011, 0.03, 0.025], 0.01); // palm
    for (const [fz, len] of FINGERS) {
      const base = [0.0, -0.062, fz + 0.004], mid = [-0.003, -0.062 - len * 0.6, fz + 0.006], tip = [-0.011, -0.062 - len, fz + 0.005];
      d = smin(d, smin(cone(lx, ly, lz, base, mid, 0.0072, 0.0064), cone(lx, ly, lz, mid, tip, 0.0064, 0.0055), 0.004), 0.005);
    }
    d = smin(d, smin(cone(lx, ly, lz, [-0.006, -0.018, 0.024], [-0.012, -0.04, 0.034], 0.0085, 0.0075),
      cone(lx, ly, lz, [-0.012, -0.04, 0.034], [-0.016, -0.058, 0.036], 0.0075, 0.0062), 0.004), 0.006); // thumb
    return smin(d, cone(lx, ly, lz, [0, 0.015, 0], [0, -0.012, 0.003], 0.02, 0.019), 0.012) * hs; // wrist
  }
  /* height: the m body's heights squeezed — legs between the ankle and the hip, the trunk up to the neck; above
     the neck all is only lifted (the head keeps its shape). Y: m height → this body's; Yinv: back. */
  const [tl, tt] = B.tall, yHip = ANKLE + (HIP - ANKLE) * tl, yNeck = yHip + (NECK - HIP) * tt, lift = yNeck - NECK;
  const flat = tl === 1 && tt === 1;
  const Y = flat ? (y) => y : (y) => (y <= ANKLE ? y : y <= HIP ? ANKLE + (y - ANKLE) * tl : y <= NECK ? yHip + (y - HIP) * tt : y + lift);
  const Yinv = flat ? (y) => y : (y) => (y <= ANKLE ? y : y <= yHip ? ANKLE + (y - ANKLE) / tl : y <= yNeck ? HIP + (y - yHip) / tt : y - lift);
  const wide = B.wide ? (y) => lerpTable(B.wide, y) : null;
  return (KITS[key] = {
    key, B, ARM, LEG, L0, L1, torsoBody, armBody, legBody, bothLegs, hand,
    hands: (x, y, z) => Math.min(hand(x, y, z, -1), hand(x, y, z, 1)),
    seat: B.seat, foot: B.foot, Y, Yinv, flat, wide,
    /** the head's pivot on this body (the head bone) */
    HEAD_PIVOT: [0, Y(0.88), 0],
  });
}
const FINGERS = [[-0.017, 0.038], [-0.006, 0.044], [0.006, 0.042], [0.017, 0.036]];

/* the m body's landmarks, as they always were (rig.js and the tools read these) */
export const ARM = (s) => kit('m').ARM(s);
export const LEG = (s) => kit('m').LEG(s);
export const HEAD_PIVOT = [0, 0.88, 0];

const HC = [0, 1.02, 0.01];
function head(x, y, z) {
  let d = ellipsoid(x, y, z, HC, [0.166, 0.172, 0.162]);
  d = smin(d, ellipsoid(x, y, z, [0, 0.95, 0.055], [0.13, 0.1, 0.118]), 0.06); // cheeks
  d = smin(d, ellipsoid(x, y, z, [0, 0.885, 0.082], [0.055, 0.046, 0.055]), 0.04); // chin
  d = smin(d, ellipsoid(x, y, z, [0, 0.985, 0.168], [0.025, 0.026, 0.026]), 0.022); // nose
  for (const s of [-1, 1]) {
    d = smax(d, -ellipsoid(x, y, z, [s * 0.062, 1.03, 0.148], [0.046, 0.04, 0.036]), 0.02); // sockets
    let e = ellipsoid(x, y, z, [s * 0.172, 1.0, -0.015], [0.026, 0.06, 0.048]);
    e = smax(e, -ellipsoid(x, y, z, [s * 0.184, 1.0, 0], [0.013, 0.04, 0.03]), 0.008);
    d = smin(d, e, 0.02);
  }
  return smin(d, cone(x, y, z, [0, 0.7, -0.01], [0, 0.88, -0.005], 0.041, 0.044), 0.03); // neck
}

/* ================= garments (each takes the body kit K, so it fits both bodies) ================= */
const tmp = {};
function makeTop(o, K) {
  const loose = o.loose ?? 0.022, hem = o.hem ?? 0.39;
  const arms = [K.ARM(-1), K.ARM(1)], { torsoBody, armBody } = K, hoodX = 0.1 * (K.B.shoulder.x / 0.112);
  return (x, y, z) => {
    let d = torsoBody(x, y, z) - loose;
    if (o.crinkle) d -= 0.0028 * Math.sin(x * 150 + y * 95) * Math.sin(z * 130 - y * 70);
    d -= 0.003 * Math.sin(y * 85 + Math.abs(x) * 25) * cl((0.55 - y) * 8, 0, 1); // folds at the waist
    if (o.cinch) d += 0.013 * Math.exp(-((y - hem - 0.014) ** 2) / 0.00025); // elastic hem
    if (o.hood !== 'none') d = smin(d, ellipsoid(x, y, z, [0, 0.745, -0.062], [hoodX, 0.045, 0.06]), 0.03); // hood roll
    if (o.collar !== false) d = smin(d, smax(Math.abs(cone(x, y, z, [0, 0.69, 0], [0, 0.785, -0.005], 0.066, 0.056)) - 0.012, Math.max(0.69 - y, y - 0.785), 0.006), 0.02);
    for (const a of arms) {
      let sl = armBody(x, y, z, a) - (o.sleeve ?? 0.014);
      const lo = cone(x, y, z, a.el, a.wr, 0, 0, tmp), h2 = tmp.h, up = cone(x, y, z, a.sh, a.el, 0, 0);
      if (o.short) { cone(x, y, z, a.sh, a.el, 0, 0, tmp); sl = smax(sl, up < lo ? (tmp.h - 0.55) * 0.155 : 1, 0.008); }
      else {
        if (o.cuffCinch && up >= lo) sl -= 0.008 * Math.exp(-((h2 - 0.78) ** 2) / 0.006); // gathered above the cuff
        if (up >= lo) sl = smax(sl, (h2 - 0.93) * 0.15, 0.008);
      }
      d = smin(d, sl, 0.012 + 0.022 * cl((y - 0.6) / 0.1, 0, 1));
    }
    if (o.open) d = smax(d, -openFront(x, y, z, o.open), 0.006); // worn open: the layer under it shows down the front
    return smax(d, hem - y, 0.014);
  };
}
/** the gap down the front of an open jacket: o (its width at the collar) widening a little toward the hem */
const openFront = (x, y, z, w) => Math.max(Math.abs(x) - (w + 0.05 * cl((0.7 - y) / 0.3, 0, 1)), 0.01 - z);
/** thin raised strip lying on a garment surface, limited by mask (negative inside) */
const strip = (g, mask, t = 0.0032) => (x, y, z) => smax(Math.abs(g(x, y, z) + 0.0016) - t, mask(x, y, z), 0.002);
/** colour zones cut out of a top (negative inside) */
const ZONES = {
  block: [(x, y) => 0.625 - y, (x, y) => smax(Math.abs(y - 0.47) - 0.04, 0.13 - Math.abs(x), 0.005)],
};
/** zones that depend on the body (the sleeves start where its shoulder does); a zone list: (K) => [mask, …] */
const BODY_ZONES = {
  // bands round the body (and across the sleeves) every P metres, half of each one the other colour
  stripes: () => [(x, y) => (Math.abs((((y - 0.37) / 0.064) % 1 + 1) % 1 - 0.5) - 0.25) * 0.064],
  rugby: () => [(x, y) => (Math.abs((((y - 0.37) / 0.09) % 1 + 1) % 1 - 0.5) - 0.25) * 0.09],
  // the sleeves (and the caps of the shoulders) in another cloth
  sleeves: (K) => { const x0 = K.ARM(1).sh[0] - 0.014; return [(x) => x0 - Math.abs(x)]; },
};
const zonesFor = (g, K) => (g.zones ? (ZONES[g.zones] || (BODY_ZONES[g.zones] ? BODY_ZONES[g.zones](K) : [])) : []);

/** trousers with their legs apart (split): how far from the middle a leg's inner side stays at height y — nothing at
 *  the crotch, opening quickly below it and a little more down to the hem, so two legs show at any size */
const legGap = (y) => { const u = cl((SPLIT_TOP - y) / 0.07, 0, 1); return 0.016 * u * u * (3 - 2 * u) + 0.03 * cl(SPLIT_TOP - 0.07 - y, 0, 1); };
const SPLIT_TOP = 0.352;
function makeBottom(o, K) {
  const { L0, L1, seat } = K, po = seat[0] - 0.112, SC = [0, K.B.seatY, 0]; // pockets move out with the seat
  return (x, y, z) => {
    let d = ellipsoid(x, y, z, SC, seat);
    const gap = o.split ? legGap(y) : 0;
    for (const s of [-1, 1]) {
      const l = s < 0 ? L0 : L1;
      let g;
      if (o.type === 'shorts') {
        g = cone(x, y, z, l.hip, [l.hip[0] * 1.12, 0.27, 0.004], 0.064, 0.07);
      } else if (o.type === 'balloon') {
        g = smin(cone(x, y, z, l.hip, l.kn, 0.068, 0.072), cone(x, y, z, l.kn, [l.an[0], 0.14, 0.004], 0.072, 0.082), 0.03);
        g = smin(g, cone(x, y, z, [l.an[0], 0.14, 0.004], [l.an[0], 0.09, 0], 0.05, 0.036), 0.03); // gathered cuff
      } else { // wide
        const b = o.baggy ?? 1;
        g = smin(cone(x, y, z, l.hip, l.kn, 0.066 * b, 0.062 * b), cone(x, y, z, l.kn, l.an, 0.062 * b, 0.066 * b), 0.03);
        g -= 0.005 * Math.sin(y * 120) * cl((0.16 - y) * 14, 0, 1); // stacking at the hem
        if (o.crease) g -= 0.0035 * Math.exp(-((x - l.kn[0]) ** 2) / 0.0002) * (z > 0 ? 1 : 0) * cl((0.42 - y) * 8, 0, 1); // pressed down the front
        if (o.pleats) g -= 0.003 * Math.exp(-((Math.abs(x) - 0.045) ** 2) / 0.00008) * (z > 0 ? 1 : 0) * cl((y - 0.3) * 8, 0, 1); // pleats from the waist
        if (o.cuff) g -= 0.01 * cl((0.118 - y) / 0.004, 0, 1) * cl((y - 0.072) / 0.004, 0, 1) - 0.003; // turned up at the hem
      }
      if (o.split) g = smax(g, gap - s * x, 0.03); // its inner side drawn back from the other leg (the outside, the pockets and the depth as they were)
      if (o.cargo) {
        const py = o.type === 'shorts' ? 0.33 : 0.27;
        g = smin(g, roundBox(x, y, z, [s * ((o.type === 'shorts' ? 0.124 : 0.118) + po), py, 0.0], [0.013, 0.042, 0.04], 0.012), 0.012);
        g = smin(g, roundBox(x, y, z, [s * ((o.type === 'shorts' ? 0.13 : 0.125) + po), py + 0.046, 0.0], [0.009, 0.008, 0.043], 0.005), 0.005);
      }
      d = smin(d, g, o.split ? 0.03 - 0.024 * cl((SPLIT_TOP - y) / 0.05, 0, 1) : 0.03); // (below the crotch the two must not melt together again)
    }
    const end = o.type === 'shorts' ? 0.27 : o.type === 'balloon' ? 0.09 : 0.072;
    return smax(d, end - y, 0.01);
  };
}
const skirt = (K, o) => {
  const k = K.seat[0] / 0.112;
  if (!o || !o.hem) return (x, y, z) => smax(smax(cone(x, y, z / 0.82, [0, 0.45, 0], [0, 0.29, 0], 0.11 * k, 0.15 * k) * 0.82 - 0.004, 0.29 - y, 0.01), y - 0.47, 0.01);
  // a skirt of its own length (hem: the height it ends at) and flare (r: its radius there), soft folds below the hips
  const hem = o.hem, r1 = o.r * k, top = o.top ?? 0.47, folds = o.folds ?? 0.004, nf = o.nf ?? 9;
  return (x, y, z) => {
    let d = cone(x, y, z / 0.82, [0, top - 0.02, 0], [0, hem, 0], 0.12 * k, r1) * 0.82 - 0.004;
    const below = cl((top - 0.06 - y) / 0.12, 0, 1);
    if (folds) d -= folds * below * Math.sin(Math.atan2(x, z) * nf);
    if (o.seam) d += 0.0025 * Math.exp(-(x * x) / 0.00004) * (z > 0 ? 1 : 0); // a seam down the front
    if (o.fray) d -= 0.003 * Math.abs(Math.sin(Math.atan2(x, z) * 40)) * cl((hem + 0.012 - y) / 0.012, 0, 1); // a frayed hem
    return smax(smax(d, hem - y, 0.01), y - top, 0.01);
  };
};
const leggings = (K) => (x, y, z) => smax(K.bothLegs(x, y, z) - 0.005, y - 0.44, 0.01);
const socks = (lo, hi, K) => (x, y, z) => smax(K.bothLegs(x, y, z) - 0.006, Math.max(lo - y, y - hi), 0.006);
const gaiters = (K) => (x, y, z) => { // bunched gaiters from the shoe to below the knee, ruffled top
  const d = K.bothLegs(x, y, z) - 0.026 - 0.006 * Math.sin(y * 70);
  return smax(d, Math.max(0.085 - y, y - 0.205 - 0.006 * Math.sin(Math.atan2(x, z) * 9)), 0.008);
};
/** a foot's shape drawn at full size, shrunk about its ankle (and the ground) on a smaller-footed body */
const footScaled = (K, f) => {
  const fs = K.foot;
  if (fs === 1) return f;
  const a0 = K.L0.an[0], a1 = K.L1.an[0];
  return (x, y, z) => { const a = x < 0 ? a0 : a1; return f(a + (x - a) / fs, y / fs, z / fs) * fs; };
};
function shoes(type, K) {
  const { L0, L1 } = K;
  return footScaled(K, (x, y, z) => {
    let d = Infinity;
    for (const a of [L0.an, L1.an]) {
      let b;
      if (type === 'dad') b = smin(cone(x, y, z, [a[0], 0.09, -0.012], [a[0], 0.045, 0], 0.04, 0.054), ellipsoid(x, y, z, [a[0] * 1.04, 0.05, 0.058], [0.061, 0.044, 0.1]), 0.03); // chunky, a padded collar
      else if (type === 'hightop') b = smin(cone(x, y, z, [a[0], 0.16, -0.008], [a[0], 0.04, 0], 0.036, 0.046), ellipsoid(x, y, z, [a[0] * 1.04, 0.04, 0.045], [0.05, 0.034, 0.084]), 0.025); // canvas, up over the ankle
      else if (type === 'rain') b = smin(cone(x, y, z, [a[0], 0.215, -0.004], [a[0], 0.04, 0], 0.038, 0.044), ellipsoid(x, y, z, [a[0] * 1.04, 0.04, 0.05], [0.055, 0.04, 0.09]), 0.03);
      else if (type === 'boot') b = smin(cone(x, y, z, [a[0], 0.13, -0.006], [a[0], 0.04, 0], 0.035, 0.05), ellipsoid(x, y, z, [a[0] * 1.04, 0.042, 0.055], [0.056, 0.042, 0.092]), 0.03);
      else b = smin(cone(x, y, z, [a[0], 0.085, -0.01], [a[0], 0.04, 0], 0.036, 0.048), ellipsoid(x, y, z, [a[0] * 1.04, 0.04, 0.055], [0.055, 0.038, 0.092]), 0.03);
      d = Math.min(d, b);
    }
    return d;
  });
}
const soles = (K, type) => {
  if (type === 'dad') return footScaled(K, (x, y, z) => Math.min(...[K.L0.an[0], K.L1.an[0]].map((ax) => roundBox(x, y, z, [ax * 1.04, 0.014, 0.056], [0.059, 0.017, 0.104], 0.014)))); // a thick, wide sole
  if (type === 'hightop') return footScaled(K, (x, y, z) => Math.min(...[K.L0.an[0], K.L1.an[0]].map((ax) => smin(roundBox(x, y, z, [ax * 1.04, 0.014, 0.054], [0.052, 0.016, 0.096], 0.01), ellipsoid(x, y, z, [ax * 1.04, 0.03, 0.118], [0.045, 0.026, 0.036]), 0.012)))); // a flat sole and a rubber toe
  return footScaled(K, (x, y, z) => Math.min(roundBox(x, y, z, [K.L0.an[0] * 1.04, 0.009, 0.052], [0.051, 0.011, 0.096], 0.011), roundBox(x, y, z, [K.L1.an[0] * 1.04, 0.009, 0.052], [0.051, 0.011, 0.096], 0.011)));
};

/* bags and straps (drawn on the m body; on another, partShape sizes them across with K.wide) */
const packBody = (big) => (x, y, z) => {
  let d = big ? roundBox(x, y, z, [0, 0.63, -0.19], [0.135, 0.22, 0.09], 0.07) : roundBox(x, y, z, [0, 0.56, -0.16], [0.11, 0.13, 0.055], 0.05);
  if (big) d = smin(d, ellipsoid(x, y, z, [0, 0.86, -0.18], [0.13, 0.045, 0.09]), 0.03);
  return smin(d, big ? roundBox(x, y, z, [0, 0.55, -0.285], [0.09, 0.08, 0.02], 0.02) : roundBox(x, y, z, [0, 0.52, -0.215], [0.075, 0.06, 0.012], 0.012), 0.02);
};
/* A shoulder strap's path, laid on the jacket rather than through it: up the back from the pack, over the
   shoulder outside the collar, and down the chest close to the cloth (measured off the jacket's surface:
   top of the shoulder ≈ y 0.752 at x 0.085, chest ≈ z 0.07). r: strap half-thickness. */
const SHOULDER = [[0.088, 0.64, -0.1], [0.088, 0.705, -0.088], [0.09, 0.766, -0.01], [0.088, 0.72, 0.062], [0.09, 0.64, 0.084], [0.1, 0.55, 0.08]];
function shoulderStrap(ax, y, z, r) {
  let d = Infinity;
  for (let i = 0; i < SHOULDER.length - 1; i++) d = smin(d, cone(ax, y, z, SHOULDER[i], SHOULDER[i + 1], r, r), 0.012);
  return d;
}
function straps(o) {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = shoulderStrap(ax, y, z, 0.011);
    d = smin(d, cone(ax, y, z, [0.1, 0.55, 0.08], [0.12, 0.47, 0.05], 0.007, 0.007), 0.012);
    if (o.sternum) d = Math.min(d, cone(x, y, z, [-0.09, 0.645, 0.086], [0.09, 0.645, 0.086], 0.006, 0.006));
    if (o.hipBelt) {
      d = Math.min(d, smax(Math.abs(ellipsoid(x, y, z, [0, 0.455, -0.01], [0.13, 0.03, 0.1])) - 0.008, Math.abs(y - 0.455) - 0.016, 0.005));
      d = smin(d, roundBox(x, y, z, [0, 0.455, 0.1], [0.02, 0.013, 0.007], 0.003), 0.004);
    }
    return d;
  };
}
function vest(x, y, z) {
  let d = Infinity;
  for (const s of [-1, 1]) d = Math.min(d, roundBox(x, y, z, [s * 0.066, 0.6, 0.09], [0.038, 0.075, 0.014], 0.012));
  d = Math.min(d, roundBox(x, y, z, [0, 0.6, -0.096], [0.09, 0.1, 0.018], 0.018));
  return Math.min(d, shoulderStrap(Math.abs(x), y, z, 0.013)); // over the shoulders, not through them
}
const slingBag = (x, y, z) => smin(cone(x, y, z, [-0.07, 0.69, 0.1], [0.1, 0.5, 0.12], 0.032, 0.058), cone(x, y, z, [-0.07, 0.69, 0.1], [-0.09, 0.766, -0.01], 0.012, 0.012), 0.02);
// across the back on the cloth (the back is at z ≈ −0.075), not through it
const slingStrap = (x, y, z) => smin(cone(x, y, z, [-0.09, 0.766, -0.01], [-0.03, 0.69, -0.088], 0.011, 0.011), cone(x, y, z, [-0.03, 0.69, -0.088], [0.12, 0.5, -0.088], 0.011, 0.011), 0.02);
function torusRot(x, y, z, c, R, r, ang, zs = 0.75) { // ring around the body, tilted by ang about z
  const px = x - c[0], py = y - c[1], pz = (z - c[2]) / zs;
  const ca = Math.cos(ang), sa = Math.sin(ang);
  const rx = px * ca + py * sa, ry = -px * sa + py * ca;
  return Math.hypot(Math.hypot(rx, pz) - R, ry) - r;
}
const ropeSling = (x, y, z) => Math.min(torusRot(x, y, z, [0, 0.58, 0], 0.165, 0.008, -0.62), torusRot(x, y, z, [0.004, 0.565, 0], 0.17, 0.008, -0.6), torusRot(x, y, z, [-0.004, 0.595, 0], 0.16, 0.008, -0.64));
const ropeBelt = (x, y, z) => Math.min(torusRot(x, y, z, [0, 0.46, 0], 0.13, 0.0075, 0, 0.8), cone(x, y, z, [0.03, 0.46, 0.105], [0.05, 0.33, 0.11], 0.007, 0.007), cone(x, y, z, [0.02, 0.46, 0.105], [-0.01, 0.36, 0.115], 0.007, 0.007));
/** over a hat the band rides higher and wider, so it sits on the hat instead of inside it */
const phones = (overHat) => (x, y, z) => {
  const ax = Math.abs(x), R = overHat ? [0.222, 0.285, 0.05] : [0.2, 0.225, 0.05], cx = overHat ? 0.178 : 0.165;
  return smin(smax(Math.abs(ellipsoid(x, y, z, [0, 1.03, -0.02], R)) - 0.012, 1.03 - y, 0.01), cone(ax, y, z, [cx, 0.995, -0.02], [cx + 0.045, 0.995, -0.02], 0.06, 0.055), 0.015);
};
const glove = (fingerless, K) => (x, y, z) => Math.min(...[-1, 1].map((s) => smax(K.hand(x, y, z, s) - 0.0035, fingerless ? (K.ARM(s).wr[1] - 0.07) - y : -1, 0.003)));

/* ================= hats ================= */
const capCrown = (x, y, z, h = 0.15) => smax(ellipsoid(x, y, z, [0, 1.13, -0.02], [0.188, h, 0.194]), 1.12 - y + 0.05 * Math.max(0, -z), 0.02);
const brim = (len = 0.15, w = 0.15, drop = 0.25) => (x, y, z) => smax(ellipsoid(x, y, z, [0, 1.132 - Math.max(0, z - 0.12) * drop, 0.2], [w, 0.016, len]), 0.06 - z, 0.03);
const button = (x, y, z, top = 1.278) => ellipsoid(x, y, z, [0, top, -0.02], [0.02, 0.013, 0.02]);
const bucket = (x, y, z) => {
  const c = smax(cone(x, y, z, [0, 1.13, -0.015], [0, 1.25, -0.015], 0.195, 0.165), Math.max(1.13 - y, y - 1.25), 0.03);
  const b = smax(cone(x, y, z, [0, 1.14, -0.015], [0, 1.1, -0.015], 0.2, 0.27), Math.max(1.1 - y, y - 1.145), 0.006);
  return smin(c, b, 0.02);
};
const HAT_SDF = {
  ballcap: (x, y, z) => smin(smin(capCrown(x, y, z) - 0.003 * Math.abs(Math.sin(Math.atan2(x, z) * 3)), brim()(x, y, z), 0.03), button(x, y, z), 0.01),
  camp: (x, y, z) => smin(smax(roundBox(x, y, z, [0, 1.16, -0.02], [0.185, 0.07, 0.19], 0.08), 1.12 - y + 0.05 * Math.max(0, -z), 0.02), smax(roundBox(x, y, z, [0, 1.13, 0.25], [0.14, 0.006, 0.08], 0.006), 0.13 - z, 0.02), 0.02),
  plaidcap: (x, y, z) => smin(capCrown(x, y, z) - 0.003 * Math.abs(Math.sin(Math.atan2(x, z) * 3)), brim()(x, y, z), 0.03),
  mesh: (x, y, z) => smin(capCrown(x, y, z, 0.135), brim(0.12, 0.14, 0.4)(x, y, z), 0.03),
  bucket,
  rollbeanie: (x, y, z) => smin(smax(ellipsoid(x, y, z, [0, 1.12, -0.015], [0.188, 0.155, 0.19]), 1.13 - y, 0.02), smax(Math.abs(cone(x, y, z, [0, 1.12, -0.015], [0, 1.18, -0.015], 0.19, 0.18)) - 0.016, Math.abs(y - 1.15) - 0.03, 0.01), 0.01),
  pombeanie: (x, y, z) => smin(smin(smax(ellipsoid(x, y, z, [0, 1.1, -0.02], [0.19, 0.2, 0.195]), 1.04 - y + 0.05 * Math.max(0, -z), 0.02), smax(Math.abs(cone(x, y, z, [0, 1.04, -0.02], [0, 1.11, -0.02], 0.195, 0.19)) - 0.016, Math.max(1.04 - y, y - 1.11), 0.01), 0.01), ellipsoid(x, y, z, [0, 1.32, -0.03], [0.05, 0.05, 0.05]), 0.02),
  bandana: (x, y, z) => smin(smax(ellipsoid(x, y, z, [0, 1.09, -0.02], [0.186, 0.165, 0.19]), 1.07 - y + 0.12 * Math.max(0, -z), 0.015), Math.min(cone(x, y, z, [0, 1.02, -0.18], [-0.04, 0.93, -0.21], 0.02, 0.01), cone(x, y, z, [0, 1.02, -0.18], [0.04, 0.92, -0.2], 0.02, 0.01)), 0.02),
  visor: (x, y, z) => smin(smax(Math.abs(ellipsoid(x, y, z, [0, 1.12, -0.02], [0.19, 0.1, 0.195])) - 0.006, Math.abs(y - 1.13) - 0.022, 0.006), brim(0.14, 0.15, 0.3)(x, y, z), 0.02),
  pomhigh: (x, y, z) => HAT_SDF.pombeanie(x, y - 0.045, z), // (the same, pushed up off the brow)
  fedora, straw, // (worn by some of the people of the land: not in the wardrobe)
};
/* How hair sits under each hat, so none of it comes through the hat:
   rim(x, z)  how low the hat comes down there: the hair above it is inside the hat, so it goes (a visor has none: the
              hair goes on over the top of its band)
   pinch      just under the rim (or at the band) big hair is drawn in to about the hat's own size (a brim's, for a
              bucket hat), so it doesn't stand out round the hat's edge in a flat ledge
   and everywhere, hair is taken away where the hat itself is (a bill, a band, a brim, a bandana's tails), with a
   few millimetres to spare. A new hat: add its line here (the default is a cap's). */
const capRim = (x, z) => 1.13 + 0.05 * Math.max(0, -z);
const HAT_FIT = {
  _: { rim: capRim, pinch: 0.188 },
  bucket: { rim: capRim, pinch: 0.235 }, // (out to just inside its brim)
  fedora: { rim: capRim, pinch: 0.235 }, straw: { rim: capRim, pinch: 0.235 },
  pombeanie: { rim: (x, z) => 1.05 + 0.05 * Math.max(0, -z), pinch: 0.192 },
  pomhigh: { rim: (x, z) => 1.095 + 0.05 * Math.max(0, -z), pinch: 0.192 },
  bandana: { rim: (x, z) => 1.07 + 0.12 * Math.max(0, -z), pinch: 0.184 },
  visor: { rim: null, band: [1.1, 1.16], pinch: 0.182 },
};
const HEADC = [0, 1.07, -0.015];
function underHat(f, hat) {
  const F = HAT_FIT[hat] || HAT_FIT._, H = HAT_SDF[hat], P = F.pinch, R = [P, P * 0.93, P];
  return (x, y, z) => {
    let d = f(x, y, z);
    if (d > 0.03 || y < 0.9) return d; // well outside the hair, or far below any hat: nothing to take away
    let top;
    if (F.rim) { top = F.rim(x, z); d = smax(d, y - top, 0.01); }
    if (P) { // drawn in toward the rim (or round the band): free 13 cm below it, rounding in to the hat's size at it
      const t = F.rim ? cl((y - (top - 0.13)) / 0.13, 0, 1) : cl(1 - Math.abs(y - (F.band[0] + F.band[1]) / 2) / 0.06, 0, 1);
      if (t > 0) { const u = 1 - t; d = smax(d, ellipsoid(x, y, z, HEADC, R) - u * Math.sqrt(u) * 0.2, 0.015); }
    }
    return smax(d, 0.005 - H(x, y, z), 0.006); // nothing where the hat is
  };
}
const goggles = (x, y, z) => {
  const band = smax(Math.abs(cone(x, y, z, [0, 1.17, -0.015], [0, 1.2, -0.015], 0.182, 0.172)) - 0.006, Math.abs(y - 1.185) - 0.012, 0.004);
  const lens = Math.min(...[-1, 1].map((s) => ellipsoid(x, y, z, [s * 0.055, 1.2, 0.165], [0.06, 0.03, 0.03])));
  return smin(band, lens, 0.01);
};

/* ================= hair ================= */
const faceCut = (x, y, z) => ellipsoid(x, y, z, [0, 0.965, 0.17], [0.162, 0.13, 0.15]);
const shell = (x, y, z, k = 0) => ellipsoid(x, y, z, [0, 1.07, -0.015], [0.178 + k, 0.16 + k, 0.176 + k]);
const open = (d, x, y, z) => smax(d, -faceCut(x, y, z), 0.025);
function braid(x, y, z, pts, r) {
  let d = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    for (let k = 0; k < 3; k++) {
      const t = (k + 0.5) / 3, c = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
      const rr = r * (1 - (i * 3 + k) / (pts.length * 3) * 0.45);
      d = smin(d, ellipsoid(x, y, z, c, [rr, rr * 1.3, rr]), 0.006);
    }
  }
  return d;
}
const HAIR_SDF = {
  crop: (x, y, z) => smax(smin(open(shell(x, y, z), x, y, z), ellipsoid(x, y, z, [0.02, 1.13, 0.13], [0.1, 0.035, 0.05]), 0.03), 0.97 - y + 0.3 * Math.max(0, z), 0.02) - 0.002 * Math.sin(x * 200 + z * 120),
  sidepart: (x, y, z) => {
    let d = smin(open(shell(x, y, z), x, y, z), ellipsoid(x, y, z, [-0.04, 1.16, 0.06], [0.16, 0.075, 0.13]), 0.04);
    d = smax(d, -cone(x, y, z, [0.055, 1.25, 0.1], [0.06, 1.25, -0.12], 0.006, 0.006), 0.006); // part line
    return smax(d, 0.96 - y + 0.3 * Math.max(0, z), 0.02);
  },
  bob: (x, y, z) => {
    let d = smin(shell(x, y, z), ellipsoid(x, y, z, [0, 0.98, -0.025], [0.2, 0.15, 0.185]), 0.05);
    d = smin(d, ellipsoid(x, y, z, [0.02, 1.12, 0.13], [0.12, 0.04, 0.05]), 0.03);
    d -= 0.006 * Math.sin(Math.atan2(x, z) * 10 + y * 45);
    return smax(open(d, x, y, z), 0.86 - y, 0.02);
  },
  curly: (x, y, z) => {
    // a mass of hair down the back under the curls (as the long straight style has): the curls alone left the scalp and
    // the nape showing between them at the back, like bald patches
    let d = smin(shell(x, y, z, 0.01), roundBox(x, y, z, [0, 0.86, -0.09], [0.16, 0.19, 0.072], 0.07), 0.04);
    for (const c of CURLS) d = smin(d, ellipsoid(x, y, z, c, [0.055, 0.06, 0.055]), 0.025);
    d -= 0.008 * Math.sin(x * 90) * Math.sin(y * 80) * Math.sin(z * 85);
    return smax(open(d, x, y, z), 0.68 - y, 0.02);
  },
  long: (x, y, z) => {
    let d = smin(shell(x, y, z), roundBox(x, y, z, [0, 0.86, -0.1], [0.175, 0.2, 0.08], 0.07), 0.05);
    d = smax(d, -cone(x, y, z, [0, 1.25, 0.12], [0, 1.22, -0.12], 0.005, 0.005), 0.005); // centre part
    d -= 0.002 * Math.sin(x * 260);
    return smax(open(d, x, y, z), 0.68 - y, 0.02);
  },
  ponytail: (x, y, z) => {
    let d = smax(open(shell(x, y, z), x, y, z), 0.97 - y + 0.3 * Math.max(0, z), 0.02);
    d = smin(d, ellipsoid(x, y, z, [0.03, 1.13, 0.13], [0.11, 0.035, 0.05]), 0.03);
    return smin(d, smin(cone(x, y, z, [0, 1.15, -0.17], [0, 1.0, -0.25], 0.045, 0.042), cone(x, y, z, [0, 1.0, -0.25], [0, 0.78, -0.22], 0.042, 0.016), 0.03), 0.02);
  },
  sidebraid: (x, y, z) => {
    let d = smax(open(shell(x, y, z), x, y, z), 0.95 - y + 0.25 * Math.max(0, z), 0.02);
    d = smin(d, ellipsoid(x, y, z, [-0.03, 1.13, 0.13], [0.11, 0.035, 0.05]), 0.03);
    return smin(d, braid(x, y, z, [[0.12, 0.98, -0.06], [0.16, 0.86, 0.0], [0.15, 0.74, 0.06], [0.13, 0.62, 0.08]], 0.035), 0.02);
  },
  spiky: (x, y, z) => {
    let d = smax(open(shell(x, y, z, -0.004), x, y, z), 0.98 - y + 0.3 * Math.max(0, z), 0.02);
    for (const [bx, bz, i] of SPIKES) d = smin(d, cone(x, y, z, [bx, 1.2, bz], [bx * 1.3, 1.27 + (i % 3) * 0.012, bz * 1.3 + 0.02], 0.028, 0.004), 0.015);
    return d;
  },
  bun: (x, y, z) => {
    let d = smax(open(shell(x, y, z), x, y, z), 0.97 - y + 0.3 * Math.max(0, z), 0.02);
    d = smin(d, ellipsoid(x, y, z, [0.02, 1.13, 0.13], [0.11, 0.035, 0.05]), 0.03);
    return smin(d, ellipsoid(x, y, z, [0, 1.25, -0.06], [0.07, 0.06, 0.07]) - 0.004 * Math.sin(Math.atan2(x, z - 0.06) * 8), 0.02);
  },
  twinbraid: (x, y, z) => {
    let d = smax(open(shell(x, y, z), x, y, z), 0.95 - y + 0.25 * Math.max(0, z), 0.02);
    d = smax(d, -cone(x, y, z, [0, 1.25, 0.12], [0, 1.22, -0.12], 0.005, 0.005), 0.005);
    for (const s of [-1, 1]) d = smin(d, braid(x, y, z, [[s * 0.13, 0.96, -0.07], [s * 0.15, 0.86, -0.02], [s * 0.14, 0.74, 0.04], [s * 0.125, 0.64, 0.06]], 0.03), 0.02);
    return d;
  },
};
const CURLS = [[-0.17, 0.98, 0.02], [0.17, 0.98, 0.02], [-0.18, 0.9, -0.04], [0.18, 0.9, -0.04], [-0.15, 0.82, -0.08], [0.15, 0.82, -0.08], [-0.08, 0.86, -0.17], [0.08, 0.86, -0.17], [0, 0.8, -0.18], [-0.12, 0.74, -0.12], [0.12, 0.74, -0.12], [0, 0.95, -0.2], [-0.1, 1.1, 0.14], [0.06, 1.13, 0.14]];
const SPIKES = Array.from({ length: 16 }, (_, i) => { const a = i * 2.4, r = 0.04 + (i % 4) * 0.025; return [Math.cos(a) * r, Math.sin(a) * r - 0.01, i]; });

/* ---- pieces the newer styles are built from (same shell, opening and hairline as the ones above) ---- */
const TAU = Math.PI * 2;
/** soft lumps over a mass (curls, waves): a few millimetres in and out */
const wig = (x, y, z, a, f = 90) => a * Math.sin(x * f) * Math.sin(y * f * 0.9 + 1.3) * Math.sin(z * f * 1.1 + 0.7);
/** the hairline: the hair ends at low at the back and sides, rising toward the face */
const nape = (d, y, z, low, front = 0.3, k = 0.02) => smax(d, low - y + front * Math.max(0, z), k);
/** a fringe over the forehead: the shell thickened, at the front only, down to y0 (tilt: longer to +x; jag: a ragged edge) */
const fringe = (x, y, z, y0, k = 0.014, jag = 0, f = 55, tilt = 0) =>
  smax(smax(shell(x, y, z, k), 0.05 - z, 0.03), y0 - tilt * x + jag * Math.abs(Math.sin(x * f)) - y, 0.01);
/** a tapered lock of hair through points, radius r0 → r1: worked out once (each piece and its box, fattened by its
 *  radius), then along(…) gives its distance, skipping whatever lies further off than the blend can reach */
function strand(pts, r0, r1) {
  const n = pts.length - 1, segs = [], box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1], ra = r0 + (r1 - r0) * i / n, rb = r0 + (r1 - r0) * (i + 1) / n, r = Math.max(ra, rb);
    const lo = [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r], hi = [Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r];
    for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], lo[k]); box[k + 3] = Math.max(box[k + 3], hi[k]); }
    segs.push({ a, b, ra, rb, lo, hi });
  }
  return { segs, box };
}
const outside = (x, y, z, lo, hi) => Math.max(lo[0] - x, x - hi[0], lo[1] - y, y - hi[1], lo[2] - z, z - hi[2]);
function along(x, y, z, S, k, d = Infinity) {
  const B = S.box;
  if (Math.max(B[0] - x, x - B[3], B[1] - y, y - B[4], B[2] - z, z - B[5]) > d + k) return d; // the whole lock is out of reach
  for (const g of S.segs) {
    if (outside(x, y, z, g.lo, g.hi) > d + k) continue;
    d = smin(d, cone(x, y, z, g.a, g.b, g.ra, g.rb), k);
  }
  return d;
}
/** round curls (or tufts) at the given centres */
function blobs(x, y, z, list, r, k = 0.025, d = Infinity) {
  const far = r * 1.1 + k;
  for (const c of list) {
    const dx = x - c[0], dy = (y - c[1]) / 1.08, dz = z - c[2]; // a curl: a ball a touch taller than wide
    if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) - far > d) continue; // out of the blend's reach
    d = smin(d, Math.sqrt(dx * dx + dy * dy + dz * dz) - r, k);
  }
  return d;
}
/** curls in groups (rings), each with its box: a whole ring out of the blend's reach is passed over at once */
const curlSet = (groups, r) => groups.map((pts) => {
  const f = r * 1.1, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const c of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], c[k] - f); hi[k] = Math.max(hi[k], c[k] + f); }
  return { pts, lo, hi, r };
});
function curls(x, y, z, set, k, d) {
  for (const g of set) if (outside(x, y, z, g.lo, g.hi) <= d + k) d = blobs(x, y, z, g.pts, g.r, k, d);
  return d;
}
/** n points round the head at height y (radius R, squashed front-to-back by zs), leaving out the face */
const ring = (y, R, n, zs = 0.95, face = 0.06, off = 0) => Array.from({ length: n }, (_, i) => {
  const a = (i + off) / n * TAU;
  return [Math.sin(a) * R, y, Math.cos(a) * R * zs - 0.03];
}).filter(([x, , z]) => !(z > face && Math.abs(x) < 0.15));
/** forehead left bare where the hair parts (centred at cx) */
const brow = (x, y, z, cx = 0, w = 0.085) => ellipsoid(x, y, z, [cx, 1.105, 0.17], [w, 0.075, 0.07]);
/** a parting line drawn front to back at cx */
const parting = (d, x, y, z, cx) => smax(d, -cone(x, y, z, [cx, 1.25, 0.12], [cx, 1.23, -0.12], 0.006, 0.006), 0.006);
/** big shapes are only worked out near their bound; further off, the distance to the bound will do (it is never more) */
const BIG = (x, y, z) => ellipsoid(x, y, z, [0, 0.98, -0.04], [0.3, 0.36, 0.3]);
const bounded = (f) => (x, y, z) => { const b = BIG(x, y, z); return b > 0.04 ? b : f(x, y, z); };
/** cut away hair in front of the ears below ytop (a clean edge framing the face, seen from the side) */
const cheekEdge = (d, y, z, z0 = 0.07, ytop = 1.06) => smax(d, Math.min(z - z0, ytop - y), 0.025);
/** a spiral ringlet hanging from top, length len */
const ringlet = (top, len, r = 0.014, turns = 2.2) => Array.from({ length: 9 }, (_, i) => {
  const t = i / 8, a = t * turns * TAU;
  return [top[0] + Math.cos(a) * 0.012, top[1] - len * t, top[2] + Math.sin(a) * 0.012];
});

const EARS = [[-0.205, 1.0, -0.015], [0.205, 1.0, -0.015]];
const RINGLETS = [-1, 1].map((s) => ringlet([s * 0.158, 1.06, 0.075], 0.15));
const C_VOL = [ring(1.2, 0.14, 7, 1, 0.08, 0.5), ring(1.1, 0.2, 10, 0.95, 0.02), ring(0.98, 0.215, 10, 0.92, -0.02, 0.5), ring(0.86, 0.2, 9, 0.85, -0.04)];
const C_TOP = [ring(1.215, 0.1, 6, 1, 0.2, 0.3), ring(1.17, 0.155, 9, 1, 0.2), [[-0.055, 1.135, 0.155], [0.01, 1.125, 0.168], [0.075, 1.135, 0.152]]];
const C_BOB = [ring(1.17, 0.17, 9, 1, 0.08, 0.5), ring(1.05, 0.205, 10, 0.95, 0.0), ring(0.93, 0.2, 9, 0.9, -0.02, 0.5)];
const C_MOP = [ring(1.17, 0.165, 9, 1, 0.08, 0.5), ring(1.06, 0.2, 10, 0.95, 0.03), ring(0.95, 0.19, 8, 0.9, -0.01, 0.5)];
const C_MID = [ring(1.18, 0.16, 9, 1, 0.08), ring(1.07, 0.205, 10, 0.95, 0.02, 0.5), ring(0.96, 0.21, 10, 0.9, -0.02), ring(0.86, 0.19, 8, 0.85, -0.04, 0.5)];
const C_UP = [ring(1.27, 0.06, 5, 1, 1), [[0, 1.31, -0.05]], ring(1.23, 0.075, 7, 1, 1, 0.5)].map((g) => g.map(([x, y, z]) => [x, y, z - 0.03]));
/** locks of a long perm: each a string of curls winding as it falls [round the head, top, bottom, how far out at the top and the end] */
const PERM_R = [0.035, 0.03, 0.035], PERM = [[0.92, 1.0, 0.68, 0.19, 0.175], [1.45, 0.92, 0.63, 0.2, 0.2], [1.95, 0.96, 0.6, 0.2, 0.21], [2.4, 1.0, 0.57, 0.2, 0.2], [2.85, 1.02, 0.55, 0.205, 0.19]].flatMap(([a, top, low, r0, r1], k) => [-1, 1].flatMap((s) => Array.from({ length: 9 }, (_, i) => {
  const t = i / 8, w = i * 2.3 + k * 1.7, r = r0 + (r1 - r0) * t + Math.cos(w) * 0.017, b = a + Math.sin(w) * 0.085; return [s * Math.sin(b) * r, top + (low - top) * t, Math.cos(b) * r * 0.95 - 0.02];
})));
const CS1 = curlSet(C_VOL, 0.058);
const CS2 = curlSet(C_TOP, 0.04);
const CS3 = curlSet(C_BOB, 0.05);
const CS4 = curlSet(C_MOP, 0.048);
const CS5 = curlSet(C_UP, 0.045);
const CS6 = curlSet(C_MID, 0.05);
/** tufts on the crown: [base, tip]; reach: how far they lean out, up: how far they rise */
const tufts = (n, reach, up, fwd) => Array.from({ length: n }, (_, i) => {
  const a = i * 2.39996, r = 0.025 + (i % 5) * 0.025, bx = Math.cos(a) * r, bz = Math.sin(a) * r;
  const by = 1.215 - r * r * 1.6;
  return [[bx, by, bz], [bx * (1 + reach) + 0.008 * Math.sin(i * 1.7), by + up * (1 - r * 3) + 0.01 * (i % 3), bz * (1 + reach) + fwd]];
});
const T_SHORT = tufts(15, 0.35, 0.05, 0.015), T_MESSY = tufts(14, 0.45, 0.075, 0.03);

/* the locks and curls of the styles below, worked out once (not on every one of the ~million points a bake asks about) */
const LK_FLICK = Array.from({ length: 9 }, (_, i) => {
  const a = (i / 8 - 0.5) * 4.2 + Math.PI, c = Math.sin(a), e = Math.cos(a);
  return [[c * 0.18, 0.95, e * 0.17 - 0.03], [c * 0.21, 0.88, e * 0.2 - 0.03], [c * 0.245, 0.855, e * 0.23 - 0.03]];
});
const LK_CURT = [-1, 1].map((s) => [[s * 0.02, 1.205, 0.14], [s * 0.08, 1.125, 0.176], [s * 0.15, 1.04, 0.13], [s * 0.18, 0.93, 0.07]]);
const LK_FRAME = [-1, 1].map((s) => [[s * 0.17, 1.0, 0.04], [s * 0.19, 0.88, 0.03], [s * 0.2, 0.8, 0.02]]);
const LK1 = [-1, 1].map((s) => [[s * 0.15, 1.05, 0.07], [s * 0.17, 0.93, 0.065], [s * 0.185, 0.84, 0.045], [s * 0.215, 0.8, 0.03]]);
const LK2 = [[-0.13, 0.66], [-0.045, 0.62], [0.045, 0.63], [0.13, 0.665]].map(([bx, by]) => [[bx, 0.8, -0.13], [bx * 1.1, 0.7, -0.125], [bx * 1.45, by, -0.1]]);
const LK3 = [-1, 1].map((s) => [[s * 0.02, 1.2, 0.145], [s * 0.075, 1.125, 0.175], [s * 0.135, 1.05, 0.148]]);
const LK4 = [-0.085, -0.03, 0.025, 0.08].map((bx) => [[bx, 1.19, 0.13], [bx * 1.1, 1.12, 0.176], [bx * 1.15, 1.083, 0.172]]);
const LK5 = [-1, 1].map((s) => [[s * 0.15, 1.05, 0.06], [s * 0.172, 0.95, 0.055], [s * 0.18, 0.84, 0.04]]);
const LK6 = [-0.12, -0.06, 0, 0.06, 0.12].map((bx) => [[bx, 0.8, -0.13], [bx * 1.12, 0.7, -0.125], [bx * 1.25, 0.63 + Math.abs(bx) * 0.3, -0.11]]);
const LK7 = [-0.14, -0.07, 0, 0.07, 0.14].map((bx) => [[bx, 0.82, -0.13], [bx * 1.12, 0.74, -0.125], [bx * 1.25, 0.68 + Math.abs(bx) * 0.25, -0.11]]);
const LK8 = [-0.1, -0.035, 0.035, 0.1].map((bx) => [[bx, 1.02, -0.17], [bx * 1.1, 0.9, -0.175], [bx * 1.5, 0.81, -0.14]]);
const LK9 = [-1, 1].map((s) => [[s * 0.015, 1.21, 0.14], [s * 0.07, 1.15, 0.172], [s * 0.13, 1.07, 0.15], [s * 0.165, 0.99, 0.095]]);
const LK10 = [-0.07, -0.025, 0.02, 0.065].map((bx) => [[bx, 1.175, 0.135], [bx * 1.1, 1.118, 0.172]]);
const LK11 = [-0.08, -0.02, 0.05].map((bx) => [[bx, 1.17, 0.14], [bx * 1.3 + 0.02, 1.1, 0.178]]);
const LK12 = [-0.11, -0.04, 0.04, 0.11].map((bx) => [[bx, 1.0, -0.17], [bx * 1.1, 0.9, -0.165]]);
const LK13 = [-0.11, -0.035, 0.04, 0.11].map((bx) => [[bx, 0.97, -0.165], [bx * 1.15, 0.89, -0.17], [bx * 1.35, 0.855, -0.14]]);
const LK14 = [[-0.15, 1.08, 0.06], [-0.158, 1.0, 0.055]];
const LK15 = [[0.05, 1.215, 0.15], [0.085, 1.16, 0.175], [0.1, 1.1, 0.165]];
const LK16 = [[-0.07, 1.21, 0.13], [0.0, 1.165, 0.172], [0.08, 1.125, 0.165], [0.14, 1.085, 0.11]];
const BL1 = [[-0.1, 1.12, 0.145], [-0.035, 1.105, 0.168], [0.035, 1.11, 0.168], [0.1, 1.12, 0.148]];
const BL2 = [[-0.075, 1.145, 0.15], [0.015, 1.155, 0.155], [0.1, 1.135, 0.14]];
const BL3 = [[-0.085, 1.13, 0.152], [-0.022, 1.112, 0.17], [0.045, 1.118, 0.165], [0.1, 1.135, 0.145]];
const BL4 = [[0.0, 1.14, 0.16], [-0.07, 1.12, 0.152], [-0.12, 1.08, 0.13]];

const ST1 = LK1.map((q) => strand(q, 0.045, 0.018));
const ST2 = LK2.map((q) => strand(q, 0.055, 0.016));
const ST3 = LK3.map((q) => strand(q, 0.032, 0.018));
const ST4 = LK_FLICK.map((q) => strand(q, 0.04, 0.014));
const ST5 = RINGLETS.map((q) => strand(q, 0.014, 0.009));
const ST6 = LK4.map((q) => strand(q, 0.021, 0.009));
const ST7 = LK5.map((q) => strand(q, 0.036, 0.013));
const ST8 = LK6.map((q) => strand(q, 0.058, 0.02));
const ST9 = LK_CURT.map((q) => strand(q, 0.034, 0.02));
const ST10 = LK_FRAME.map((q) => strand(q, 0.04, 0.014));
const ST11 = LK7.map((q) => strand(q, 0.058, 0.02));
const ST12 = LK8.map((q) => strand(q, 0.05, 0.016));
const ST13 = LK9.map((q) => strand(q, 0.032, 0.02));
const ST14 = LK10.map((q) => strand(q, 0.022, 0.005));
const ST15 = LK11.map((q) => strand(q, 0.03, 0.006));
const ST16 = LK12.map((q) => strand(q, 0.042, 0.012));
const ST17 = LK13.map((q) => strand(q, 0.038, 0.016));
const ST18 = strand(LK14, 0.02, 0.011);
const ST19 = T_SHORT.map((q) => strand(q, 0.024, 0.005));
const ST20 = strand(LK15, 0.016, 0.008);
const ST21 = T_MESSY.map((q) => strand(q, 0.036, 0.006));
const ST22 = strand(LK16, 0.036, 0.022);

Object.assign(HAIR_SDF, {
  /* ---- added for the 여 list (from the lookbook) ---- */
  pixie: (x, y, z) => { // short and close, ears out, soft on top, the fringe swept long from a left parting to the right
    let d = nape(open(shell(x, y, z, -0.002), x, y, z), y, z, 0.975, 0.32);
    d = smin(d, ellipsoid(x, y, z, [0.03, 1.17, 0.04], [0.16, 0.07, 0.15]), 0.05); // the longer top, falling right
    d = smin(d, fringe(x, y, z, 1.13, 0.018, 0.006, 70, 0.42), 0.03); // short at the parting, down to the right brow
    d = along(x, y, z, ST18, 0.02, d); // a wisp before the left ear
    return parting(d, x, y, z, -0.07) - 0.004 * Math.sin(x * 50 - y * 90) * cl((y - 1.08) * 20, 0, 1);
  },
  volcurls: bounded((x, y, z) => { // a cloud of curls to the shoulders, parted on the left
    let d = smin(shell(x, y, z, 0.022), ellipsoid(x, y, z, [0, 0.93, -0.06], [0.225, 0.16, 0.2]), 0.06);
    d = curls(x, y, z, CS1, 0.03, d);
    d = blobs(x, y, z, EARS, 0.062, 0.04, d) - wig(x, y, z, 0.011, 80); // no ear peeking out between the curls
    d = parting(cheekEdge(open(d, x, y, z), y, z), x, y, z, -0.06);
    return smax(d, 0.77 - y, 0.03);
  }),
  longperm: bounded((x, y, z) => { // a long loose perm, parted in the middle, its locks winding down over the chest and back (Nova's own, racer/door.js: not in the lists)
    let d = smin(shell(x, y, z, 0.006), roundBox(x, y, z, [0, 0.87, -0.095], [0.16, 0.19, 0.07], 0.07), 0.05);
    for (const q of PERM) { const X = x - q[0], Y = y - q[1], Z = z - q[2], far = Math.max(d, 0) + 0.06; if (X * X + Y * Y + Z * Z < far * far) d = smin(d, ellipsoid(x, y, z, q, PERM_R), 0.03); } // (one that cannot matter here is passed over)
    d = smin(d, Math.min(ellipsoid(x, y, z, [-0.115, 1.115, 0.105], [0.062, 0.05, 0.05]), ellipsoid(x, y, z, [0.115, 1.115, 0.105], [0.062, 0.05, 0.05])), 0.03);
    return parting(smax(open(d, x, y, z), -brow(x, y, z, 0, 0.07), 0.02), x, y, z, 0) - wig(x, y, z, 0.004, 120);
  }),
  straightbob: (x, y, z) => { // a sleek chin-length bob parted in the middle, the ends turned under
    let d = smin(shell(x, y, z, 0.004), ellipsoid(x, y, z, [0, 0.99, -0.02], [0.198, 0.16, 0.19]), 0.05);
    d = smax(open(d, x, y, z), -brow(x, y, z), 0.02);
    d = parting(d, x, y, z, 0) - 0.0015 * Math.sin(x * 300);
    return smax(d, 0.872 - y + 0.06 * Math.max(0, -z), 0.035);
  },
  shortperm: (x, y, z) => { // a short curly crop: curls on the crown and tumbling on the forehead, close at the sides
    let d = nape(open(shell(x, y, z, 0.002), x, y, z), y, z, 0.975, 0.3);
    d = curls(x, y, z, CS2, 0.02, d);
    return d - wig(x, y, z, 0.008, 110);
  },
  curlybob: bounded((x, y, z) => { // a round curly bob with curly bangs
    let d = smin(shell(x, y, z, 0.018), ellipsoid(x, y, z, [0, 0.99, -0.03], [0.215, 0.15, 0.2]), 0.05);
    d = curls(x, y, z, CS3, 0.025, d) - wig(x, y, z, 0.012, 85);
    d = open(d, x, y, z);
    d = blobs(x, y, z, BL1, 0.034, 0.02, d);
    return smax(d, 0.86 - y, 0.03);
  }),
  layered: (x, y, z) => { // long, parted in the middle, layers flicking out at the ends
    let d = smin(shell(x, y, z, 0.006), roundBox(x, y, z, [0, 0.86, -0.09], [0.168, 0.21, 0.075], 0.07), 0.05);
    for (const q of ST1) d = along(x, y, z, q, 0.03, d);
    for (const q of ST2) d = along(x, y, z, q, 0.03, d);
    d = smax(open(d, x, y, z), -brow(x, y, z), 0.02);
    return smax(parting(d, x, y, z, 0), 0.6 - y, 0.02) - 0.002 * Math.sin(x * 260);
  },
  curlymop: bounded((x, y, z) => { // a mop of curls over the ears, short at the nape
    let d = smin(shell(x, y, z, 0.016), ellipsoid(x, y, z, [0, 1.0, -0.04], [0.2, 0.14, 0.19]), 0.05);
    d = curls(x, y, z, CS4, 0.025, d) - wig(x, y, z, 0.011, 90);
    d = open(d, x, y, z);
    d = blobs(x, y, z, BL2, 0.036, 0.02, d);
    return nape(d, y, z, 0.885, 0.4, 0.03);
  }),
  shagbob: (x, y, z) => { // a choppy wavy bob with curtain bangs, the ends flicked out round the jaw
    let d = smin(shell(x, y, z, 0.01), ellipsoid(x, y, z, [0, 1.0, -0.03], [0.198, 0.15, 0.188]), 0.05);
    d -= 0.008 * Math.sin(Math.atan2(x, z) * 9 + y * 40);
    d = smax(open(d, x, y, z), -brow(x, y, z, 0, 0.06), 0.02);
    for (const q of ST3) d = along(x, y, z, q, 0.025, d);
    for (const q of ST4) d = along(x, y, z, q, 0.02, d);
    return smax(d, 0.845 - y, 0.02);
  },
  curlyupdo: (x, y, z) => { // pulled up into a high bun of curls, curly bangs, a ringlet by each cheek
    let d = nape(open(shell(x, y, z, 0), x, y, z), y, z, 0.975, 0.3);
    d = curls(x, y, z, CS5, 0.03, d);
    d = blobs(x, y, z, BL3, 0.03, 0.02, d);
    for (const q of ST5) d = along(x, y, z, q, 0.012, d);
    return d - wig(x, y, z, 0.007, 120);
  },
  wolflong: (x, y, z) => { // a long wolf cut: wispy bangs to the brows, short layers on the crown, long thin ends
    let d = smin(shell(x, y, z, 0.008), ellipsoid(x, y, z, [0, 1.0, -0.04], [0.19, 0.14, 0.18]), 0.05);
    d = smin(d, roundBox(x, y, z, [0, 0.83, -0.1], [0.15, 0.13, 0.07], 0.065), 0.05); // the long back, its ends in pieces below
    d = open(d, x, y, z);
    for (const q of ST6) d = along(x, y, z, q, 0.012, d);
    for (const q of ST7) d = along(x, y, z, q, 0.025, d);
    for (const q of ST8) d = along(x, y, z, q, 0.03, d);
    return smax(d, 0.6 - y, 0.02) - 0.002 * Math.sin(x * 230);
  },
  /* ---- added for the 남 list ---- */
  longshag: (x, y, z) => { // long layered shag past the shoulders, curtain bangs, pieces framing the face
    let d = smin(shell(x, y, z, 0.012), ellipsoid(x, y, z, [0, 1.02, -0.04], [0.2, 0.14, 0.19]), 0.05);
    d = smax(open(d, x, y, z), -brow(x, y, z, 0, 0.055), 0.02);
    for (const q of ST9) d = along(x, y, z, q, 0.025, d);
    for (const q of ST10) d = along(x, y, z, q, 0.025, d);
    d = smin(d, roundBox(x, y, z, [0, 0.86, -0.1], [0.16, 0.12, 0.07], 0.065), 0.05);
    for (const q of ST11) d = along(x, y, z, q, 0.03, d);
    return smax(parting(d, x, y, z, 0), 0.66 - y, 0.02) - 0.002 * Math.sin(x * 240);
  },
  mullet: (x, y, z) => { // a wolf mullet: choppy bangs, the sides above the ears, the back long and flicking out
    let d = smin(shell(x, y, z, 0.008), ellipsoid(x, y, z, [0, 1.19, 0], [0.16, 0.06, 0.16]), 0.04);
    d = nape(open(d, x, y, z), y, z, 0.965, 0.32);
    d = smin(d, fringe(x, y, z, 1.09, 0.014, 0.014, 48), 0.02);
    for (const q of ST12) d = along(x, y, z, q, 0.025, d);
    return d - 0.006 * Math.sin(Math.atan2(x, z) * 11 + y * 50);
  },
  wavy: (x, y, z) => { // ear-length waves parted in the middle, curtains falling to each side
    let d = smin(shell(x, y, z, 0.012), ellipsoid(x, y, z, [0, 1.02, -0.03], [0.2, 0.12, 0.19]), 0.05);
    d -= 0.009 * Math.sin(y * 55 + Math.atan2(x, z) * 3);
    d = smax(open(d, x, y, z), -brow(x, y, z), 0.02);
    for (const q of ST13) d = along(x, y, z, q, 0.025, d);
    return nape(parting(d, x, y, z, 0), y, z, 0.9, 0.35);
  },
  textured: (x, y, z) => { // a short textured crop: tight sides, a top of short points, a little fringe of them
    let d = nape(open(shell(x, y, z, -0.008), x, y, z), y, z, 0.99, 0.3);
    d = smin(d, ellipsoid(x, y, z, [0, 1.185, 0.02], [0.14, 0.055, 0.15]), 0.04);
    for (const q of ST19) d = along(x, y, z, q, 0.012, d);
    for (const q of ST14) d = along(x, y, z, q, 0.012, d);
    return d;
  },
  slick: (x, y, z) => { // slicked back off a high forehead, combed lines, a stray strand or two falling forward
    let d = smin(shell(x, y, z, 0.004), ellipsoid(x, y, z, [0, 1.205, 0.05], [0.145, 0.06, 0.13]), 0.05); // lifted at the front, combed back
    d -= 0.0035 * Math.abs(Math.sin(x * 110)) * cl((y - 1.1) * 12, 0, 1);
    d = smax(open(d, x, y, z), -ellipsoid(x, y, z, [0, 1.12, 0.19], [0.13, 0.06, 0.08]), 0.03);
    d = along(x, y, z, ST20, 0.012, d); // one stray piece
    return nape(d, y, z, 0.95, 0.3);
  },
  tousled: (x, y, z) => { // a messy top of tufts every which way, short at the sides
    let d = nape(open(shell(x, y, z, 0.004), x, y, z), y, z, 0.97, 0.3);
    d = smin(d, ellipsoid(x, y, z, [0, 1.18, 0.02], [0.17, 0.07, 0.17]), 0.05);
    for (const q of ST21) d = along(x, y, z, q, 0.018, d);
    for (const q of ST15) d = along(x, y, z, q, 0.014, d);
    return d;
  },
  curlymid: bounded((x, y, z) => { // curls to the neck, parted on the right, a curl or two across the forehead
    let d = smin(shell(x, y, z, 0.018), ellipsoid(x, y, z, [0, 0.95, -0.04], [0.21, 0.15, 0.19]), 0.05);
    d = curls(x, y, z, CS6, 0.025, d) - wig(x, y, z, 0.011, 85);
    d = parting(cheekEdge(open(d, x, y, z), y, z), x, y, z, 0.06);
    d = blobs(x, y, z, BL4, 0.033, 0.02, d);
    return smax(d, 0.82 - y, 0.03);
  }),
  shaggy: (x, y, z) => { // a heavy choppy fringe to the brows, layered all round, short layers at the nape
    let d = smin(shell(x, y, z, 0.012), ellipsoid(x, y, z, [0, 1.05, -0.02], [0.195, 0.12, 0.19]), 0.05);
    d -= 0.008 * Math.sin(Math.atan2(x, z) * 12 + y * 30);
    d = nape(open(d, x, y, z), y, z, 0.95, 0.4);
    d = smin(d, fringe(x, y, z, 1.085, 0.016, 0.014, 40), 0.02);
    for (const q of ST16) d = along(x, y, z, q, 0.02, d);
    return d;
  },
  tucked: (x, y, z) => { // waves swept over from a left parting, tucked behind the right ear, flicking out at the nape
    let d = smin(shell(x, y, z, 0.012), ellipsoid(x, y, z, [-0.01, 1.01, -0.05], [0.2, 0.12, 0.18]), 0.05);
    d -= 0.008 * Math.sin(y * 50 + Math.atan2(x, z) * 2);
    d = cheekEdge(open(d, x, y, z), y, z, 0.03, 1.07);
    d = smax(d, -ellipsoid(x, y, z, [0.2, 1.0, 0.0], [0.06, 0.085, 0.07]), 0.025); // tucked behind the right ear
    d = along(x, y, z, ST22, 0.03, d); // the wave swept over
    for (const q of ST17) d = along(x, y, z, q, 0.02, d); // flicked out at the nape
    return parting(smax(d, 0.845 - y, 0.02), x, y, z, -0.07);
  },
});

/* ================= catalogs (names are what the player sees) ================= */
export const SKIN_TONES = [0xf4cfb2, 0xf0c2a2, 0xe0a882, 0xd8a07a, 0xc68a62, 0xb07a56, 0x9a6444, 0x86583c, 0x6e4430, 0x553324];
export const HAIR_COLORS = [0x1a1614, 0x2a1e16, 0x3a2818, 0x4a3020, 0x6a4026, 0x8a5a32, 0xb24a2a, 0xd8b06a, 0xe0c878, 0x9a9a9a, 0xe8e4dc, 0x3a4a6a];
export const IRIS_COLORS = [0x2c2420, 0x3a2a1c, 0x5a3a22, 0x6a4a2c, 0x7a5a30, 0x4a6a3a, 0x3a6a6a, 0x2c4e78, 0x5a6a7a, 0x6a3a5a];
export const GEAR_COLORS = [0x1c1e20, 0x2e2f31, 0x4a4a52, 0x8a8e96, 0xb4b4ba, 0xe8e4da, 0xccb996, 0xa69c86, 0x9a7440, 0x6b6a4f, 0x5f5a36, 0x6e7260, 0x8b9182,
  0x4a8a7a, 0x2aa8c8, 0x2c4e78, 0x1e2c48, 0x6c5a82, 0x5a4688, 0x963c78, 0xd03c78, 0xc84a4a, 0xc4622c, 0xd06a2a, 0xc9a032, 0xb4ac2c, 0xc8f040, 0xffffff];

/** eye shapes; iris colour is chosen separately */
export const EYES = {
  almond: { name: 'Almond' },
  round: { name: 'Big round', scale: [1.12, 1.18], cover: 0.5, irisSize: 0.7 },
  droopy: { name: 'Gentle droop', tilt: -0.28, brow: -0.25 },
  upturned: { name: 'Upturned', tilt: 0.3, scale: [1.08, 0.9], brow: 0.2 },
  sleepy: { name: 'Sleepy', cover: 0.98 },
  smile: { name: 'Smiling', smile: true },
  narrow: { name: 'Long narrow', scale: [1.2, 0.8], cover: 0.74, lash: 1.2 },
  lash: { name: 'Long lashes', lash: 2.4, flick: true, scale: [1.05, 1.05] },
  sparkle: { name: 'Sparkly', scale: [1.1, 1.12], cover: 0.5, shine: 2, irisSize: 0.72 },
  soft: { name: 'Soft', scale: [1.04, 1.04], cover: 0.58, tilt: -0.1, lower: 0.35 },
};
/** hair somebody of the story has and nobody can choose: in none of the lists */
export const HAIR_OWN = { longperm: { name: 'Long perm', body: 'f' } };
export const HAIR = {
  // shared (공용)
  crop: { name: 'Crop' }, sidepart: { name: 'Side part' }, long: { name: 'Long straight' }, ponytail: { name: 'Ponytail', tie: [0, 1.15, -0.17] }, bun: { name: 'Top bun' },
  // 여
  bob: { name: 'Wavy bob', body: 'f' }, curly: { name: 'Long curls', body: 'f' }, sidebraid: { name: 'Side braid', body: 'f' }, twinbraid: { name: 'Twin braids', body: 'f' },
  pixie: { name: 'Pixie cut', body: 'f' }, straightbob: { name: 'Straight bob', body: 'f' }, shagbob: { name: 'Shag bob', body: 'f' }, curlybob: { name: 'Curly bob', body: 'f' },
  volcurls: { name: 'Big curls', body: 'f' }, layered: { name: 'Long layers', body: 'f' }, wolflong: { name: 'Long wolf cut', body: 'f' }, curlymop: { name: 'Curly mop', body: 'f' },
  shortperm: { name: 'Short perm', body: 'f' }, curlyupdo: { name: 'Curly updo', body: 'f' },
  // 남
  spiky: { name: 'Spiky', body: 'm' }, textured: { name: 'Textured crop', body: 'm' }, tousled: { name: 'Messy tufts', body: 'm' }, slick: { name: 'Slicked back', body: 'm' },
  shaggy: { name: 'Shaggy fringe', body: 'm' }, mullet: { name: 'Wolf mullet', body: 'm' }, wavy: { name: 'Middle-part waves', body: 'm' }, tucked: { name: 'Tucked waves', body: 'm' },
  curlymid: { name: 'Neck-length curls', body: 'm' }, longshag: { name: 'Long shag', body: 'm' },
};
export const HATS = {
  none: { name: 'None' },
  ballcap: { name: 'Ball cap' }, camp: { name: 'Camp cap' }, plaidcap: { name: 'Plaid cap', tex: 'plaid', texScale: 9 }, mesh: { name: 'Mesh running cap', tex: 'mesh' },
  bucket: { name: 'Bucket hat' }, rollbeanie: { name: 'Roll-up beanie', tex: 'knit' }, pombeanie: { name: 'Pom-pom beanie', tex: 'knit' },
  bandana: { name: 'Bandana' }, visor: { name: 'Visor' }, // a visor is only a band: the hair shows on top (how hair sits under each hat: HAT_FIT)
};
/** tops: geometry params in g; accent is the zip/trim colour unless noted */
export const TOPS = {
  black: { name: 'Black ripstop jacket', g: { tex: 'ripstop' }, c: 0x2e2f31, accent: 0x6a6a6a, accentName: 'Zip' },
  shell: { name: 'Hardshell', g: { tex: 'ripstop', pitZips: true }, c: 0x8b9182, accent: 0xe8e4da, accentName: 'Zip' },
  block: { name: 'Colour-block shell', g: { tex: 'ripstop', zones: 'block' }, c: 0x5f5a36, accent: 0x22262a, accentName: 'Shoulder panel' },
  wind: { name: 'Crinkle wind jacket', g: { tex: 'crinkle', crinkle: true, loose: 0.026 }, c: 0xccb996, accent: 0x2a2a2a, accentName: 'Zip' },
  windbreaker: { name: 'Windbreaker', g: { tex: 'crinkle', crinkle: true, cinch: true, hem: 0.42, cuffCinch: true }, c: 0xc4622c, accent: 0x2aa8a0, accentName: 'Zip' },
  cinched: { name: 'Drawstring shell', g: { tex: 'crinkle', crinkle: true, cinch: true, hem: 0.41 }, c: 0x6c5a82, accent: 0x24364a, accentName: 'Zip' },
  armband: { name: 'Armband shell', g: { tex: 'ripstop', cinch: true, hem: 0.4, armband: true }, c: 0xb4b4ba, accent: 0xc8f040, accentName: 'Armband' },
  softshell: { name: 'Softshell', g: { tex: 'cotton', hem: 0.36 }, c: 0x963c78, accent: 0x6a6ac8, accentName: 'Zip' },
  knit: { name: 'Knit + tee', g: { tex: 'knit', loose: 0.008, collar: false, hood: 'none', tee: true }, c: 0x8a8e96, accent: 0x9fc4e0, accentName: 'Tee' },
  /* from the lookbook. g: makeTop's options and, for what goes on it, zones + zoneColors (the zone's colour: 'accent', 'top'
     or a fixed one) · zip: false (none) · placket / shirtcollar (their colour) · inner (worn under an open front, in the
     accent) · arms (bare arms under short sleeves) · neckrib (a ribbed neck, in the accent) */
  sherpa: { name: 'Sherpa fleece', g: { tex: 'boa', loose: 0.03, over: 0.012, hem: 0.395, sleeve: 0.018, zones: 'sleeves', zoneColors: ['accent'], zoneTex: 'nylon', zipColor: 0x5a3c8a }, c: 0xe6d8bc, accent: 0x5f6a46, accentName: 'Sleeves' },
  stripeknit: { name: 'Striped sweater', g: { tex: 'knit', loose: 0.03, sleeve: 0.02, collar: false, hood: 'none', cinch: true, hem: 0.37, cuffCinch: true, zones: 'stripes', zoneColors: ['accent'], zip: false }, c: 0x8a9a9e, accent: 0x3c4a50, accentName: 'Stripes' },
  snapfleece: { name: 'Snap fleece', g: { tex: 'fleece', loose: 0.024, hood: 'none', hem: 0.4, zip: false, placket: 'accent' }, c: 0x2a3140, accent: 0x7aa0b8, accentName: 'Placket' },
  tee: { name: 'T-shirt', g: { tex: 'jersey', loose: 0.014, short: true, hood: 'none', collar: false, hem: 0.38, zip: false, arms: true, neckrib: true }, c: 0xa8c4e8, accent: 0x8aaad0, accentName: 'Neck rib' },
  rugby: { name: 'Rugby shirt', g: { tex: 'jersey', loose: 0.031, over: 0.01, sleeve: 0.018, collar: false, hood: 'none', hem: 0.37, zones: 'rugby', zoneColors: ['accent'], zip: false, shirtcollar: 0xf0ece2, placket: 0xf0ece2 }, c: 0xb8bcc0, accent: 0x1e2a4a, accentName: 'Stripes' },
  zipsweat: { name: 'Zip sweatshirt', g: { tex: 'jersey', loose: 0.024, cinch: true, hem: 0.39, cuffCinch: true, hood: 'none' }, c: 0x9a9ea2, accent: 0xd8d8d8, accentName: 'Zip' },
  workjacket: { name: 'Work jacket', g: { tex: 'canvas', loose: 0.03, over: 0.012, sleeve: 0.02, cinch: true, hem: 0.41, cuffCinch: true, hood: 'none', collar: false, open: 0.022, inner: true, zip: false, shirtcollar: 'top' }, c: 0x8a74b8, accent: 0xe0703a, accentName: 'Inner layer' },
};
export const BOTTOMS = {
  wide: { name: 'Wide trousers', g: { type: 'wide', split: true }, c: 0xa69c86 },
  cargo: { name: 'Wide cargos', g: { type: 'wide', cargo: true, split: true }, c: 0x6b6a4f },
  camo: { name: 'Camo cargos', g: { type: 'wide', cargo: true, split: true }, tex: 'camo', c: 0xffffff },
  balloon: { name: 'Balloon cargos', g: { type: 'balloon', cargo: true, split: true }, c: 0x6e7260 },
  shorts: { name: 'Shorts', g: { type: 'shorts', split: true }, c: 0x4a4a52 },
  cargoshorts: { name: 'Cargo shorts', g: { type: 'shorts', cargo: true, split: true }, c: 0x9a7440 },
  skirt: { name: 'Skirt + inner shorts', g: { type: 'skirt' }, tex: 'floral', c: 0xffffff },
  // from the lookbook (a skirt's s: hem height, r: its radius there, folds, seam, fray)
  jeans: { name: 'Baggy jeans', g: { type: 'wide', baggy: 1.1, cuff: true, split: true }, tex: 'denim', c: 0x3a5480 },
  chinos: { name: 'Pleated chinos', g: { type: 'wide', baggy: 1.15, crease: true, pleats: true, split: true }, c: 0x5f7a46 },
  cordpants: { name: 'Corduroy trousers', g: { type: 'wide', baggy: 1.1, split: true }, tex: 'cord', c: 0x9a6a3a },
  miniskirt: { name: 'Denim mini skirt', g: { type: 'skirt', s: { hem: 0.335, r: 0.152, folds: 0.002, fray: true } }, tex: 'denim', texScale: 20, c: 0x8ab0cc },
  quiltskirt: { name: 'Quilted midi skirt', g: { type: 'skirt', s: { hem: 0.17, r: 0.205, folds: 0.006, nf: 7 } }, tex: 'quilt', texScale: 12, c: 0x8a8a3c },
  cordskirt: { name: 'Corduroy midi skirt', g: { type: 'skirt', s: { hem: 0.15, r: 0.165, folds: 0.002, seam: true } }, tex: 'cord', texScale: 20, c: 0x4a7a90 },
  longskirt: { name: 'Long skirt', g: { type: 'skirt', s: { hem: 0.1, r: 0.175, folds: 0.003, nf: 11 } }, tex: 'jersey', texScale: 22, c: 0x2a2a2c },
};
export const SHOES = {
  trail: { name: 'Trail runners', g: { type: 'trail' }, tex: 'mesh', c: 0x5a5a56, sole: 0x2a2a28 },
  camo: { name: 'Camo trail', g: { type: 'trail' }, tex: 'camo', c: 0x6a6e62, sole: 0x2a2a28 },
  boot: { name: 'Hiking boots', g: { type: 'boot' }, tex: 'cotton', c: 0x3a3a38, sole: 0x1e1e1e },
  rain: { name: 'Rain boots', g: { type: 'rain' }, tex: 'cotton', c: 0xe6da8a, sole: 0xc8bc6a },
  dad: { name: 'Chunky sneakers', g: { type: 'dad' }, tex: 'mesh', c: 0x9a9ea6, sole: 0xe8e4da },
  hightop: { name: 'Canvas high-tops', g: { type: 'hightop' }, tex: 'canvas', c: 0x1e2230, sole: 0xf0ece2 },
};
/** accessories: toggled on/off; one per group at most. c2 is the strap/trim colour where present */
export const ACCESSORIES = {
  phones: { name: 'Headphones', c: 0x1c1c1e },
  goggles: { name: 'Goggles', c: 0xe0583a, cName: 'Lens' },
  gloves: { name: 'Gloves', group: 'glove', c: 0xd8a040 },
  fingerless: { name: 'Fingerless gloves', group: 'glove', c: 0x30b0c8 },
  socks: { name: 'Ankle socks', group: 'socks', c: 0x6a6a3a },
  longsocks: { name: 'Long socks', group: 'socks', c: 0xd03c78 },
  gaiters: { name: 'Gaiters', c: 0x55555c },
  leggings: { name: 'Leggings', c: 0x8a8e98 },
  daypack: { name: 'Daypack', group: 'bag', c: 0x26282a, c2: 0x1c1e20 },
  bigpack: { name: 'Big pack', group: 'bag', c: 0x2c3034, c2: 0x1c1e20 },
  campack: { name: 'Camo pack', group: 'bag', tex: 'olivecamo', c: 0xffffff, c2: 0x3a3d38 },
  vest: { name: 'Harness vest', group: 'bag', c: 0x1e2022 },
  sling: { name: 'Sling bag', group: 'bag', c: 0xb8bcc0, c2: 0xb8bcc0 },
  rope: { name: 'Rope sling', c: 0xc8f040 },
  ropeBelt: { name: 'Rope belt', c: 0x9a8ad8 },
};

export const DEFAULT_SPEC = {
  body: DEFAULT_BODY,
  skin: 0xf0c2a2, eyes: 'almond', iris: 0x5a3a22, freckles: false,
  hair: 'bob', hairColor: 0x4a3020,
  hat: 'plaidcap', hatColor: 0xffffff,
  top: 'black', topColor: 0x2e2f31, topAccent: 0x6a6a6a,
  bottom: 'camo', bottomColor: 0xffffff,
  shoes: 'camo', shoesColor: 0x6a6e62, soleColor: 0x2a2a28,
  acc: { phones: { c: 0x1c1c1e }, campack: { c: 0xffffff, c2: 0x3a3d38 } },
};

/* ================= part shapes ================= */
const BOX = {
  top: [[-0.24, 0.33, -0.13], [0.24, 0.8, 0.13]], bottom: [[-0.17, 0.06, -0.12], [0.17, 0.52, 0.12]], legs: [[-0.12, 0.05, -0.06], [0.12, 0.46, 0.06]],
  shoes: [[-0.15, -0.01, -0.07], [0.15, 0.23, 0.17]], head: [[-0.22, 0.68, -0.2], [0.22, 1.21, 0.21]], hair: [[-0.26, 0.6, -0.3], [0.26, 1.33, 0.25]], hat: [[-0.3, 1.0, -0.28], [0.3, 1.4, 0.38]], pomhigh: [[-0.3, 1.0, -0.28], [0.3, 1.46, 0.38]], straw: [[-0.36, 1.06, -0.4], [0.36, 1.27, 0.36]],
  bag: [[-0.2, 0.38, -0.33], [0.2, 0.93, 0.15]], hands: [[-0.21, 0.26, -0.04], [0.21, 0.41, 0.06]],
};
/** hair that reaches past the usual box (a box that cuts a mesh leaves a hole where it cut) */
const HAIR_BOX = {
  volcurls: [[-0.31, 0.6, -0.3], [0.31, 1.33, 0.25]], curlymid: [[-0.31, 0.6, -0.3], [0.31, 1.33, 0.25]], shagbob: [[-0.31, 0.6, -0.3], [0.31, 1.33, 0.25]],
  curlyupdo: [[-0.26, 0.6, -0.3], [0.26, 1.4, 0.25]], longperm: [[-0.31, 0.46, -0.32], [0.31, 1.33, 0.25]],
};
const unite = (a, b) => (x, y, z) => Math.min(a(x, y, z), b(x, y, z));

/** accessories that lie on the trunk: sized across to the body (K.wide) */
const ON_TRUNK = new Set(['straps', 'vest', 'sling', 'slingStrap', 'rope', 'ropeBelt']);

/**
 * The distance field, bounds, cell size and bone group for one part, on body p.body ('m' when not given).
 * Params are plain data so the same request can be sent to a worker.
 */
export function partShape(kind, p = {}) {
  const K = kit(p.body);
  let s = shapeOn(kind, p, K);
  if (p.over && ON_TRUNK.has(kind)) { // over a bulky top (TOPS g.over: its extra thickness) things on the trunk sit further out
    const f0 = s.sdf, sx = 1 + p.over / 0.1, sz = 1 + p.over / 0.085;
    s = { ...s, sdf: (x, y, z) => f0(x / sx, y, (z + 0.005) / sz - 0.005) };
  }
  if (K.flat && !(K.wide && ON_TRUNK.has(kind))) return s;
  // on another body: drawn on the m body's heights (and, for things on the trunk, its width), then squeezed to fit
  const f = s.sdf, { Yinv, Y } = K, w = ON_TRUNK.has(kind) ? K.wide : null;
  const sdf = w ? (x, y, z) => { const v = Yinv(y); return f(x / w(v), v, z); } : (x, y, z) => f(x, Yinv(y), z);
  return { ...s, sdf, box: [[s.box[0][0], Y(s.box[0][1]), s.box[0][2]], [s.box[1][0], Y(s.box[1][1]), s.box[1][2]]] };
}
/** the boxes round the hands and legs, moved to where this body's wrists and thighs are (as drawn on m) */
function limbBoxes(K) {
  if (K.boxes) return K.boxes;
  const dh = K.B.arm.wr[1] - BODIES.m.arm.wr[1], dz = Math.max(0, K.B.leg.r[0] - BODIES.m.leg.r[0]), dl = Math.max(0, K.B.leg.hip[0] - BODIES.m.leg.hip[0]) + dz;
  return (K.boxes = {
    hands: dh === 0 ? BOX.hands : [[BOX.hands[0][0], BOX.hands[0][1] + dh, BOX.hands[0][2]], [BOX.hands[1][0], BOX.hands[1][1] + dh, BOX.hands[1][2]]],
    legs: dl === 0 ? BOX.legs : [[BOX.legs[0][0] - dl, BOX.legs[0][1], BOX.legs[0][2] - dz], [BOX.legs[1][0] + dl, BOX.legs[1][1], BOX.legs[1][2] + dz]],
  });
}
function shapeOn(kind, p, K) {
  const LB = limbBoxes(K);
  switch (kind) {
    case 'head': return { sdf: head, box: BOX.head, cell: 0.0035, bones: 'head' };
    case 'hands': return { sdf: K.hands, box: LB.hands, cell: 0.0022, bones: 'hands' };
    case 'legs': return { sdf: K.bothLegs, box: LB.legs, cell: 0.004, bones: 'legs' };
    case 'top': case 'topZone': {
      const f = makeTop(p.g, K), zones = zonesFor(p.g, K);
      let sdf = f;
      if (kind === 'topZone') { const m = zones[p.zone]; sdf = (x, y, z) => smax(f(x, y, z), m(x, y, z), 0.002); }
      else if (zones.length) sdf = (x, y, z) => smax(f(x, y, z), -Math.min(...zones.map((m) => m(x, y, z))), 0.002);
      return { sdf, box: BOX.top, cell: 0.0045, bones: 'top' };
    }
    case 'zip': {
      const f = makeTop(p.g, K), cw = K.B.chest.r[0] / 0.105; // the pit zips sit out at the side of the ribs
      let det = strip(f, (x, y, z) => Math.max(Math.abs(x) - 0.0035, -z));
      if (p.g.pitZips) det = unite(det, strip(f, (x, y, z) => Math.max(Math.abs(Math.abs(x) / cw - 0.06 - (0.62 - y) * 0.05) - 0.003, Math.abs(y - 0.58) - 0.06, -z)));
      return { sdf: det, box: (p.g.loose ?? 0) > 0.026 ? [[-0.12, 0.36, 0.0], [0.12, 0.83, 0.16]] : [[-0.12, 0.36, 0.0], [0.12, 0.8, 0.14]], cell: 0.003, bones: 'top' }; // (a loose top's collar stands higher)
    }
    case 'armband': { // round the upper sleeve, wherever this body's arm hangs
      const x0 = 0.125 + (K.B.arm.sh[0] - 0.13);
      return { sdf: strip(makeTop(p.g, K), (x, y) => Math.max(Math.abs(y - 0.6) - 0.02, x0 - x), 0.005), box: [[0.08, 0.5, -0.08], [0.24, 0.7, 0.08]], cell: 0.003, bones: 'top' };
    }
    case 'tee': return { sdf: makeTop({ loose: 0.016, short: true, hood: 'none', collar: false, hem: 0.37 }, K), box: BOX.top, cell: 0.0045, bones: 'top' };
    case 'inner': return { sdf: makeTop({ loose: 0.008, hood: 'none', collar: false, hem: 0.425, sleeve: 0.008 }, K), box: BOX.top, cell: 0.0045, bones: 'top' }; // what's worn under an open jacket
    case 'arms': return { sdf: (x, y, z) => Math.min(K.armBody(x, y, z, K.ARM(-1)), K.armBody(x, y, z, K.ARM(1))), box: [[-0.24, 0.36, -0.08], [0.24, 0.72, 0.08]], cell: 0.004, bones: 'top' }; // bare arms under short sleeves
    case 'shirtcollar': { // a shirt's collar: a band lying on the shoulders round the neck, open at the front
      const f = makeTop(p.g, K);
      const sdf = strip(f, (x, y, z) => Math.max(Math.hypot(x, (z + 0.008) * 1.15) - 0.1, 0.705 - y, z > 0.03 ? 0.02 - Math.abs(x) : -1), 0.0055);
      return { sdf, box: [[-0.14, 0.66, -0.12], [0.14, 0.82, 0.13]], cell: 0.003, bones: 'top' };
    }
    case 'neckrib': { // the ribbed band round a tee's neck
      const f = makeTop(p.g, K);
      return { sdf: strip(f, (x, y, z) => Math.max(Math.abs(y - 0.752) - 0.013, Math.hypot(x, z + 0.005) - 0.088), 0.0035), box: [[-0.11, 0.7, -0.1], [0.11, 0.8, 0.1]], cell: 0.003, bones: 'top' };
    }
    case 'placket': { // a short button placket down the front of the neck, with its snaps (all lying on the cloth)
      const f = makeTop(p.g, K);
      const strap = strip(f, (x, y, z) => Math.max(Math.abs(x) - 0.014, Math.abs(y - 0.695) - 0.075, -z), 0.004);
      const snaps = strip(f, (x, y, z) => Math.max(Math.min(...[0.745, 0.7, 0.655].map((sy) => Math.hypot(x, y - sy) - 0.0065)), -z), 0.0075);
      return { sdf: (x, y, z) => Math.min(strap(x, y, z), snaps(x, y, z)), box: [[-0.05, 0.58, 0.0], [0.05, 0.8, 0.15]], cell: 0.003, bones: 'top' };
    }
    case 'bottom': return { sdf: makeBottom(p.g, K), box: BOX.bottom, cell: 0.0045, bones: 'bottom' };
    case 'skirt': return { sdf: skirt(K, p.s), box: p.s && p.s.hem ? [[-0.26, p.s.hem - 0.03, -0.22], [0.26, 0.5, 0.22]] : [[-0.2, 0.26, -0.15], [0.2, 0.5, 0.15]], cell: 0.0045, bones: p.s && p.s.hem < 0.25 ? 'longskirt' : 'skirt' };
    case 'leggings': return { sdf: leggings(K), box: LB.legs, cell: 0.004, bones: 'legs' };
    case 'socks': return { sdf: socks(p.lo, p.hi, K), box: LB.legs, cell: 0.004, bones: 'legs' };
    case 'gaiters': return { sdf: gaiters(K), box: LB.legs, cell: 0.004, bones: 'legs' };
    case 'shoes': return { sdf: shoes(p.type, K), box: BOX.shoes, cell: 0.0045, bones: 'feet' };
    case 'soles': return { sdf: soles(K, p.type), box: BOX.shoes, cell: 0.004, bones: 'feet' };
    case 'glove': return { sdf: glove(p.fingerless, K), box: LB.hands, cell: 0.0025, bones: 'hands' };
    case 'pack': return { sdf: packBody(p.big), box: BOX.bag, cell: 0.005, bones: 'chest' };
    case 'straps': return { sdf: straps(p), box: BOX.bag, cell: 0.0032, bones: p.hipBelt ? 'harness' : 'chest' };
    case 'vest': return { sdf: vest, box: BOX.bag, cell: 0.004, bones: 'chest' };
    case 'sling': return { sdf: slingBag, box: [[-0.2, 0.38, -0.2], [0.24, 0.85, 0.24]], cell: 0.004, bones: 'chest' }; // reaches forward of the chest: a box that cut it showed a hole
    case 'slingStrap': return { sdf: slingStrap, box: BOX.bag, cell: 0.0035, bones: 'chest' };
    case 'rope': return { sdf: ropeSling, box: [[-0.26, 0.38, -0.18], [0.26, 0.8, 0.18]], cell: 0.003, bones: 'chest' };
    case 'ropeBelt': return { sdf: ropeBelt, box: [[-0.17, 0.3, -0.14], [0.17, 0.5, 0.14]], cell: 0.003, bones: 'hips' };
    case 'phones': return { sdf: phones(p.overHat), box: [[-0.29, 0.92, -0.1], [0.29, 1.35, 0.06]], cell: 0.0035, bones: 'skull' };
    case 'goggles': return { sdf: goggles, box: [[-0.22, 1.13, -0.22], [0.22, 1.25, 0.22]], cell: 0.003, bones: 'skull' };
    case 'hat': return { sdf: HAT_SDF[p.hat], box: BOX[p.hat] || BOX.hat, cell: 0.0042, bones: 'skull' };
    case 'hair': {
      const f = HAIR_SDF[p.hair];
      let sdf = f;
      if (p.hat && HAT_SDF[p.hat]) sdf = underHat(f, p.hat);
      else if (p.cut) sdf = (x, y, z) => smax(f(x, y, z), y - p.cut - Math.max(0, -z) * 0.05, 0.01); // (a plain cut, as before hats were fitted)
      return { sdf, box: HAIR_BOX[p.hair] || BOX.hair, cell: 0.0042, bones: 'hair' };
    }
  }
  if (kind.startsWith('fk')) return folkShape(kind, p, K, { head, makeTop }); // (what the people of the land have on: folkShapes.js)
  throw new Error('unknown part ' + kind);
}
